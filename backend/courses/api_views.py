import re
from uuid import uuid4

from django.db import transaction
from django.db.models import Count, Exists, F, OuterRef, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.text import slugify
from rest_framework.decorators import api_view, parser_classes, permission_classes, throttle_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from core.request_limits import SharedUserThrottle

from .access import available_enrollments, check_id, learning_course, learning_lesson, owned_course, require_role
from .models import Course, CourseApplication, CourseSection, Enrollment, Lesson, LessonProgress, LessonQuestion
from .presentation import course_data, course_outline, question_data, saved_progress
from .serializers import CourseEditorSerializer, LessonEditorSerializer, ProgressSerializer, PublicationSerializer, QuestionSerializer, SectionEditorSerializer


class LearningWriteThrottle(SharedUserThrottle):
    rate = '240/hour'
    scope = 'learning_write'


class ProgressThrottle(SharedUserThrottle):
    rate = '1200/hour'
    scope = 'learning_progress'


class CatalogThrottle(SharedUserThrottle):
    scope = 'catalog'
    rate = '60/min'


def private(data, status=200):
    return Response(data, status=status, headers={'Cache-Control': 'private, no-store'})


def page_number(request):
    try:
        page = int(request.query_params.get('page', '1'))
        if not 1 <= page <= 1000:
            raise ValueError
        return page
    except ValueError:
        raise ValidationError('Invalid page.')


def course_page(request, rows, prepend=None):
    page = page_number(request)
    items = list(rows[(page - 1) * 12:page * 12 + 1])
    has_more = len(items) > 12
    items = items[:12]
    if prepend and page == 1 and all(row.pk != prepend.pk for row in items):
        items.insert(0, prepend)
    return private({'items': [course_data(item) for item in items], 'nextPage': page + 1 if has_more else None})


def catalog_rows():
    return Course.objects.published().filter(
        teacher__is_active=True, teacher__profile__is_deleted=False, visibility='PUBLIC',
    ).select_related('teacher__profile').annotate(
        lesson_count=Count('sections__lessons', filter=Q(sections__lessons__status='PUBLISHED')),
    ).order_by('-published_at', '-pk')


def code_match(query, user):
    """An exact access code surfaces its course in search, mirroring the join-code rule."""
    if not re.fullmatch(r'[A-Za-z0-9]{4,16}', query):
        return None
    match = Course.objects.published().filter(
        teacher__is_active=True, teacher__profile__is_deleted=False, access_code=query.upper(),
    ).select_related('teacher__profile').annotate(
        lesson_count=Count('sections__lessons', filter=Q(sections__lessons__status='PUBLISHED')),
    ).first()
    if match is not None:
        match.enrolled = user.is_authenticated and available_enrollments(user).filter(course=match).exists()
    return match


@api_view(['GET'])
@permission_classes([AllowAny])
@throttle_classes([CatalogThrottle])
def catalog(request):
    rows = catalog_rows()
    query = request.query_params.get('q', '').strip()
    if len(query) > 100:
        raise ValidationError('Search is limited to 100 characters.')
    if query:
        rows = rows.filter(Q(title__icontains=query) | Q(summary__icontains=query))
    if request.user.is_authenticated:
        rows = rows.annotate(enrolled=Exists(available_enrollments(request.user).filter(course_id=OuterRef('pk'))))
    return course_page(request, rows, code_match(query, request.user) if query else None)


@api_view(['GET'])
@permission_classes([AllowAny])
@throttle_classes([CatalogThrottle])
def catalog_detail(request, course_id):
    check_id(course_id)
    course = get_object_or_404(catalog_rows(), pk=course_id)
    result = course_outline(course)
    result['enrolled'] = request.user.is_authenticated and available_enrollments(request.user).filter(course=course).exists()
    return private(result)


@api_view(['POST'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def enroll(request, course_id):
    check_id(course_id)
    require_role(request.user, 'STUDENT')
    if request.data not in ({}, None):
        raise ValidationError('Enrollment accepts no price, purchase or ownership fields.')
    with transaction.atomic():
        # Serializes duplicate enroll requests and publication changes without a worker queue.
        course = get_object_or_404(Course.objects.select_for_update().published().filter(
            teacher__is_active=True, teacher__profile__is_deleted=False, visibility='PUBLIC',
        ), pk=course_id)
        if available_enrollments(request.user).filter(course=course).exists():
            return private({'courseId': str(course.pk), 'enrolled': True, 'status': 'ENROLLED'})
        if course.join_mode == Course.JoinMode.REQUEST:
            application, created = CourseApplication.objects.get_or_create(
                course=course, applicant=request.user,
                defaults={'status': CourseApplication.Status.PENDING},
            )
            if application.status != CourseApplication.Status.PENDING:
                # A finished earlier round (approved then revoked, or rejected) restarts as a fresh request.
                application.status = CourseApplication.Status.PENDING
                application.reviewer = None
                application.decided_at = None
                application.save(update_fields=['status', 'reviewer', 'decided_at', 'updated_at'])
                created = True
            return private({'courseId': str(course.pk), 'enrolled': False, 'status': application.status},
                           201 if created else 200)
        enrollment, created = Enrollment.objects.get_or_create(
            learner=request.user, course=course,
            defaults={'access_source': 'FREE', 'purchase': None},
        )
        if not Enrollment.objects.accessible_to(request.user).filter(pk=enrollment.pk).exists():
            raise PermissionDenied('This enrollment is unavailable. Contact the teacher.')
    return private({'courseId': str(course.pk), 'enrolled': True, 'status': 'ENROLLED'}, 201 if created else 200)


@api_view(['POST'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def join_by_code(request):
    require_role(request.user, 'STUDENT')
    code = (request.data.get('code', '') if isinstance(request.data, dict) else '').strip().upper()
    if not 4 <= len(code) <= 16:
        raise ValidationError('Enter the course access code shared by the teacher.')
    course = get_object_or_404(Course.objects.published().filter(
        teacher__is_active=True, teacher__profile__is_deleted=False,
    ), access_code=code)
    with transaction.atomic():
        enrollment, created = Enrollment.objects.get_or_create(
            learner=request.user, course=course,
            defaults={'access_source': Enrollment.AccessSource.CODE, 'purchase': None},
        )
        if not Enrollment.objects.accessible_to(request.user).filter(pk=enrollment.pk).exists():
            raise PermissionDenied('This enrollment is unavailable. Contact the teacher.')
        pending = CourseApplication.objects.filter(
            course=course, applicant=request.user, status=CourseApplication.Status.PENDING,
        ).first()
        if pending:
            pending.status = CourseApplication.Status.APPROVED
            pending.decided_at = timezone.now()
            pending.save(update_fields=['status', 'decided_at', 'updated_at'])
    return private({'courseId': str(course.pk), 'title': course.title, 'enrolled': True, 'status': 'ENROLLED'},
                   201 if created else 200)


def application_payload(application):
    profile = application.applicant.profile
    return {
        'id': str(application.pk), 'status': application.status, 'note': application.note,
        'createdAt': application.created_at.isoformat(),
        'course': {'id': str(application.course_id), 'title': application.course.title},
        'applicant': {'id': str(application.applicant_id), 'name': profile.name, 'nickname': profile.nickname},
    }


@api_view(['GET'])
@throttle_classes([LearningWriteThrottle])
def teacher_applications(request):
    require_role(request.user, 'TEACHER')
    status_value = request.query_params.get('status', CourseApplication.Status.PENDING)
    if status_value not in CourseApplication.Status.values:
        raise ValidationError('status must be PENDING, APPROVED or REJECTED.')
    rows = CourseApplication.objects.filter(
        course__teacher=request.user, status=status_value,
    ).select_related('applicant__profile', 'course').order_by('-id')[:200]
    return private({'items': [application_payload(row) for row in rows]})


@api_view(['POST'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def teacher_application_decision(request, application_id):
    require_role(request.user, 'TEACHER')
    check_id(application_id)
    decision = request.data.get('decision') if isinstance(request.data, dict) else None
    if decision not in (CourseApplication.Status.APPROVED, CourseApplication.Status.REJECTED):
        raise ValidationError('decision must be APPROVED or REJECTED.')
    with transaction.atomic():
        application = get_object_or_404(
            CourseApplication.objects.select_for_update().filter(course__teacher=request.user),
            pk=application_id,
        )
        if application.status == CourseApplication.Status.PENDING:
            application.status = decision
            application.reviewer = request.user
            application.decided_at = timezone.now()
            application.save(update_fields=['status', 'reviewer', 'decided_at', 'updated_at'])
            if decision == CourseApplication.Status.APPROVED:
                enrollment, created = Enrollment.objects.get_or_create(
                    learner=application.applicant, course=application.course,
                    defaults={'access_source': Enrollment.AccessSource.APPROVAL, 'purchase': None},
                )
                if not created and enrollment.status != Enrollment.Status.ACTIVE:
                    enrollment.status = Enrollment.Status.ACTIVE
                    enrollment.access_source = Enrollment.AccessSource.APPROVAL
                    enrollment.purchase = None
                    enrollment.save(update_fields=['status', 'access_source', 'purchase', 'updated_at'])
    return private({'application': application_payload(application)})


@api_view(['GET'])
def my_courses(request):
    rows = Course.objects.filter(pk__in=available_enrollments(request.user).values('course_id')).select_related('teacher__profile').annotate(
        lesson_count=Count('sections__lessons', filter=Q(sections__lessons__status='PUBLISHED'), distinct=True),
        completed_lessons=Count('sections__lessons__progress', filter=Q(
            sections__lessons__status='PUBLISHED', sections__lessons__progress__completed_at__isnull=False,
            sections__lessons__progress__enrollment__learner=request.user,
            sections__lessons__progress__enrollment__course=F('pk'),
        ), distinct=True),
    ).order_by('-pk')
    return course_page(request, rows)


@api_view(['GET'])
def course_viewer(request, course_id):
    course, enrollment = learning_course(request.user, course_id)
    return private(course_outline(course, enrollment, editor=enrollment is None))


@api_view(['GET', 'POST'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def teacher_courses(request):
    require_role(request.user, 'TEACHER')
    if request.method == 'GET':
        rows = Course.objects.filter(teacher=request.user).select_related('teacher__profile').annotate(
            lesson_count=Count('sections__lessons', filter=Q(sections__lessons__status='PUBLISHED')),
        ).order_by('-updated_at', '-pk')
        return course_page(request, rows)
    serializer = CourseEditorSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    # Price, teacher, organization, publication and slug are always server-owned.
    course = serializer.save(teacher=request.user, price=0, slug=f'{slugify(serializer.validated_data["title"])[:110] or "course"}-{uuid4().hex}')
    return private(course_outline(course, editor=True), 201)


@api_view(['GET', 'PATCH'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def teacher_course(request, course_id):
    if request.method == 'GET':
        return private(course_outline(owned_course(request.user, course_id), editor=True))
    with transaction.atomic():
        course = owned_course(request.user, course_id, lock=True)
        serializer = CourseEditorSerializer(course, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save(price=0)
    return private(course_outline(course, editor=True))


@api_view(['POST'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def publication(request, course_id):
    serializer = PublicationSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    with transaction.atomic():
        course = owned_course(request.user, course_id, lock=True)
        if serializer.validated_data['published']:
            if not Lesson.objects.filter(section__course=course, status='PUBLISHED').exclude(video_url='').exists():
                return private({'code': 'publish_empty'}, 400)
            course.status = 'PUBLISHED'
            course.published_at = timezone.now()
        else:
            # Existing learners retain access when the catalog listing is withdrawn.
            course.status = 'ARCHIVED' if course.published_at else 'DRAFT'
        course.save(update_fields=['status', 'published_at', 'updated_at'])
    return private(course_outline(course, editor=True))


@api_view(['POST', 'PATCH'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def teacher_section(request, course_id, section_id=None):
    if (request.method == 'POST') != (section_id is None):
        raise Http404
    if section_id is not None:
        check_id(section_id)
    with transaction.atomic():
        course = owned_course(request.user, course_id, lock=True)
        section = get_object_or_404(CourseSection, pk=section_id, course=course) if section_id else None
        serializer = SectionEditorSerializer(section, data=request.data, partial=section is not None)
        serializer.is_valid(raise_exception=True)
        if section:
            serializer.save()
        else:
            if course.sections.count() >= 50:
                raise ValidationError('A course supports up to 50 sections.')
            last = course.sections.order_by('-position').first()
            serializer.save(course=course, position=last.position + 1 if last else 1)
    return private(course_outline(course, editor=True), 200 if section else 201)


@api_view(['POST', 'PATCH'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def teacher_lesson(request, course_id, section_id, lesson_id=None):
    if (request.method == 'POST') != (lesson_id is None):
        raise Http404
    check_id(section_id)
    if lesson_id is not None:
        check_id(lesson_id)
    with transaction.atomic():
        course = owned_course(request.user, course_id, lock=True)
        section = get_object_or_404(CourseSection, course=course, pk=section_id)
        lesson = get_object_or_404(Lesson, section=section, pk=lesson_id) if lesson_id else None
        serializer = LessonEditorSerializer(lesson, data=request.data, partial=lesson is not None)
        serializer.is_valid(raise_exception=True)
        if (course.status == 'PUBLISHED' and lesson and lesson.status == 'PUBLISHED'
                and serializer.validated_data.get('status', lesson.status) != 'PUBLISHED'
                and not Lesson.objects.filter(section__course=course, status='PUBLISHED').exclude(pk=lesson.pk).exists()):
            return private({'code': 'last_published_lesson'}, 400)
        if lesson:
            serializer.save()
        else:
            if Lesson.objects.filter(section__course=course).count() >= 300:
                raise ValidationError('A course supports up to 300 lessons.')
            last = section.lessons.order_by('-position').first()
            serializer.save(section=section, position=last.position + 1 if last else 1)
    return private(course_outline(course, editor=True), 200 if lesson else 201)


@api_view(['PUT'])
@parser_classes([JSONParser])
@throttle_classes([ProgressThrottle])
def progress(request, course_id, lesson_id):
    serializer = ProgressSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    _, enrollment, lesson = learning_lesson(request.user, course_id, lesson_id)
    if enrollment is None:
        raise PermissionDenied('Teacher preview does not record student progress.')
    data = serializer.validated_data
    duration = lesson.duration_seconds or data['durationSeconds']
    if duration and data['positionSeconds'] > duration:
        raise ValidationError('Position exceeds the lesson duration.')
    with transaction.atomic():
        # Lock the enrollment so the first progress row is also safe to create concurrently.
        get_object_or_404(available_enrollments(request.user).select_for_update(of=('self',)), pk=enrollment.pk)
        row, _ = LessonProgress.objects.get_or_create(enrollment=enrollment, lesson=lesson)
        if row.revision != data['revision']:
            return private({'code': 'progress_conflict', 'progress': saved_progress(row)}, 409)
        row.last_position_seconds = data['positionSeconds']
        row.observed_duration_seconds = duration
        if data['completed'] and not row.completed_at:
            row.completed_at = timezone.now()
        row.revision += 1
        row.save()
    return private(saved_progress(row))


def question_rows(lesson):
    return LessonQuestion.objects.filter(
        lesson=lesson, is_hidden=False, author__profile__is_deleted=False,
    ).select_related('author__profile')


def question_page(request, rows, teacher_id, descending=False):
    try:
        after = int(request.query_params.get('after', '0'))
        if not 0 <= after < 2**63:
            raise ValueError
    except ValueError:
        raise ValidationError('Invalid cursor.')
    if after:
        rows = rows.filter(pk__lt=after) if descending else rows.filter(pk__gt=after)
    items = list(rows.order_by('-pk' if descending else 'pk')[:21])
    return private({
        'items': [question_data(item, teacher_id) for item in items[:20]],
        'nextCursor': str(items[19].pk) if len(items) > 20 else None,
    })


@api_view(['GET', 'POST'])
@parser_classes([JSONParser])
@throttle_classes([LearningWriteThrottle])
def questions(request, course_id, lesson_id):
    course, _, lesson = learning_lesson(request.user, course_id, lesson_id)
    rows = question_rows(lesson)
    if request.method == 'GET':
        return question_page(request, rows.filter(parent__isnull=True).annotate(
            reply_count=Count('replies', filter=Q(replies__is_hidden=False, replies__author__profile__is_deleted=False)),
        ), course.teacher_id, descending=True)
    serializer = QuestionSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    parent_id = serializer.validated_data.get('parentId')
    parent = get_object_or_404(rows, pk=parent_id, parent__isnull=True) if parent_id else None
    question = LessonQuestion(lesson=lesson, author=request.user, body=serializer.validated_data['body'], parent=parent)
    question.full_clean()
    question.save()
    return private(question_data(question, course.teacher_id), 201)


@api_view(['GET'])
def replies(request, course_id, lesson_id, question_id):
    check_id(question_id)
    course, _, lesson = learning_lesson(request.user, course_id, lesson_id)
    rows = question_rows(lesson)
    parent = get_object_or_404(rows, pk=question_id, parent__isnull=True)
    return question_page(request, rows.filter(parent=parent), course.teacher_id)
