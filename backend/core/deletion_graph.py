"""Versioned deletion graph. Keep v1 compatible with historical migration models."""
from django.conf import settings
from django.contrib.sessions.backends.db import SessionStore
from django.db.models import F, Q, QuerySet


def plan_v1(registry, using, user_id):
    def rows(app, model):
        return QuerySet(model=registry.get_model(app, model), using=using)

    courses = rows('courses', 'Course').filter(teacher_id=user_id)
    lessons = rows('courses', 'Lesson').filter(section__course__in=courses)
    purchases = rows('courses', 'CoursePurchase').filter(Q(buyer_id=user_id) | Q(course__in=courses))
    enrollments = rows('courses', 'Enrollment').filter(Q(learner_id=user_id) | Q(course__in=courses) | Q(purchase__in=purchases))
    questions = rows('courses', 'LessonQuestion')
    question_ids = set(questions.filter(Q(author_id=user_id) | Q(lesson__in=lessons)).values_list('pk', flat=True))
    frontier = question_ids
    while frontier:
        frontier = set(questions.filter(parent_id__in=frontier).values_list('pk', flat=True)) - question_ids
        question_ids.update(frontier)
    conversations = rows('messaging', 'DirectConversation').filter(Q(member_one_id=user_id) | Q(member_two_id=user_id))
    workspace = rows('core', 'Workspace').filter(user_id=user_id)
    ai = rows('core', 'RubyConversation').filter(user_id=user_id)
    session_ids = [key for key, value in rows('sessions', 'Session').values_list('session_key', 'session_data').iterator()
        if str(SessionStore().decode(value).get('_auth_user_id', '')) == str(user_id)]
    # The order resolves PROTECT relationships explicitly and includes soft trash.
    ordered = {
        'messages': rows('messaging', 'Message').filter(Q(conversation__in=conversations) | Q(sender_id=user_id)),
        'chats': conversations,
        'contacts': rows('messaging', 'SavedContact').filter(Q(owner_id=user_id) | Q(person_id=user_id)),
        'blocks': rows('messaging', 'UserBlock').filter(Q(owner_id=user_id) | Q(person_id=user_id)),
        'lesson_questions': questions.filter(pk__in=question_ids),
        'lesson_progress': rows('courses', 'LessonProgress').filter(Q(enrollment__in=enrollments) | Q(lesson__in=lessons)),
        'enrollments': enrollments,
        'purchases': purchases,
        'courses': courses,
        'ai_turns': rows('core', 'RubyStudyTurn').filter(conversation__in=ai),
        'ai_chats': ai,
        'workspace_archives': rows('core', 'WorkspaceArchive').filter(workspace__in=workspace),
        'workspaces': workspace,
        'email_records': rows('core', 'EmailQuarantine').filter(user_id=user_id),
        'reset_grants': rows('core', 'PasswordResetGrant').filter(Q(user_id=user_id) | Q(issued_by_id=user_id)),
        'tokens': rows('token_blacklist', 'OutstandingToken').filter(user_id=user_id),
        'devices': rows('core', 'AccountDevice').filter(user_id=user_id),
        'google_identities': rows('core', 'GoogleIdentity').filter(user_id=user_id),
        'sessions': rows('sessions', 'Session').filter(session_key__in=session_ids),
        'profiles': rows('core', 'Profile').filter(user_id=user_id),
    }
    peers = set()
    for first, second in conversations.values_list('member_one_id', 'member_two_id'):
        peers.update((first, second))
    peers.discard(user_id)
    return ordered, peers


def purge_v1(registry, using, user_id, plan=None):
    ordered, peers = plan or plan_v1(registry, using, user_id)
    # Legacy inconsistent requester links must not force deletion of strangers' chats.
    QuerySet(model=registry.get_model('messaging', 'DirectConversation'), using=using).filter(
        requester_id=user_id).exclude(pk__in=ordered['chats']).update(requester_id=None, contact_state='none', requested_at=None, version=F('version') + 1)
    ordered['lesson_questions'].update(parent_id=None)
    for queryset in ordered.values():
        queryset.delete()
    app_label, model_name = settings.AUTH_USER_MODEL.split('.')
    content_type = registry.get_model('contenttypes', 'ContentType').objects.using(using).filter(app_label=app_label, model=model_name.lower()).first()
    logs = QuerySet(model=registry.get_model('admin', 'LogEntry'), using=using)
    log_scope = Q(user_id=user_id)
    if content_type:
        log_scope |= Q(content_type=content_type, object_id=str(user_id))
    logs.filter(log_scope).delete()
    QuerySet(model=registry.get_model(app_label, model_name), using=using).filter(pk=user_id).delete()
    return peers
