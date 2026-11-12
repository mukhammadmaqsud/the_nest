"""Account-scoped conversations and learner-submitted NorPad reference snapshots."""
import json
from datetime import timedelta
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.pagination import CursorPagination
from rest_framework.response import Response
from core.request_limits import SharedUserThrottle
from .models import RubyConversation, RubyStudyTurn
from .ruby_ai import RubyError, enabled, generate, reserve_request, StrictSerializer, prompt_with_note
from .views import require_csrf
from .ruddy_prompts import normalize_mode

MAX_TURNS = 100
PENDING_TTL = timedelta(seconds=90)


class HistoryThrottle(SharedUserThrottle):
    scope = 'ruby_history'
    rate = '120/min'


class HistoryPagination(CursorPagination):
    page_size = 30
    ordering = ('-updated_at', '-pk')


class ConversationUpdate(StrictSerializer):
    title = serializers.CharField(max_length=120, required=False)
    pinned = serializers.BooleanField(required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError('Provide a title or pinned state.')
        return attrs


def private(data, status=200):
    response = Response(data, status=status)
    response['Cache-Control'] = 'private, no-store'
    return response


def expire_pending(conversation):
    conversation.turns.filter(status='PENDING', updated_at__lt=timezone.now() - PENDING_TTL).update(status='FAILED', error_code='ruby_request_expired')


def summary(conversation, count=None):
    return {'id': str(conversation.pk), 'title': conversation.title, 'updatedAt': conversation.updated_at.isoformat(),
            'pinnedAt': conversation.pinned_at.isoformat() if conversation.pinned_at else None,
            'turnCount': count if count is not None else conversation.turns.filter(status='COMPLETE').count()}


def detail(conversation):
    complete = list(conversation.turns.filter(status='COMPLETE'))
    pending = conversation.turns.exclude(status='COMPLETE').order_by('-created_at', '-pk').first()
    if pending and complete and pending.created_at < complete[-1].created_at:
        pending = None
    return {**summary(conversation, len(complete)),
            'turns': [{'id': str(turn.pk), 'mode': normalize_mode(turn.mode), 'prompt': turn.prompt, 'reply': turn.reply,
                       **({'noteContext': turn.note_context} if turn.note_context else {})} for turn in complete],
            'pending': {'id': str(pending.pk), 'mode': normalize_mode(pending.mode), 'prompt': pending.prompt, 'status': pending.status, 'errorCode': pending.error_code,
                        **({'noteContext': pending.note_context} if pending.note_context else {})} if pending else None}


def conversation_context(conversation, mode='general'):
    """Latest turns across all modes, plus a bounded opening-topic anchor."""
    turns = list(conversation.turns.filter(status='COMPLETE'))
    history, size = [], 0
    selected = set()
    # A five-question quiz needs its attempts and feedback, not just three turns.
    # Carry other modes too so a quiz can use material from a Mentor lesson.
    window = 10 if normalize_mode(mode) == 'practice' else 3
    for turn in reversed(turns[-window:]):
        text = json.dumps(turn.reply, ensure_ascii=False)
        # A long attachment must not crowd out the newest answer or exceed the
        # existing history budget. Label clipped reference text as incomplete.
        prompt = prompt_with_note(turn.prompt, turn.note_context)
        if turn.note_context and size + len(text) + len(prompt) > 18000:
            available = max(0, 18000 - size - len(text) - len(turn.prompt) - 1500)
            prompt = prompt_with_note(turn.prompt, turn.note_context, available)
        length = len(text) + len(prompt)
        if len(text) > 7000 or size + length > 18000:
            break
        history[0:0] = [{'role': 'user', 'text': prompt}, {'role': 'model', 'text': text}]
        size += length
        selected.add(turn.pk)
    if turns and turns[0].pk not in selected:
        first = turns[0]
        # This is an excerpt of the actual first answer, not another generated summary.
        excerpt = first.reply['title'] + '\n' + '\n'.join(section['heading'] + ': ' + section['body'] for section in first.reply['sections'])
        excerpt = excerpt[:1200]
        opening = prompt_with_note(first.prompt, first.note_context, 1000)
        if size + len(opening) + len(excerpt) <= 18000:
            history[0:0] = [{'role': 'user', 'text': opening}, {'role': 'model', 'text': excerpt}]
    return history


@api_view(['GET'])
@throttle_classes([HistoryThrottle])
def conversations(request):
    rows = RubyConversation.objects.filter(user=request.user).annotate(completed=Count('turns', filter=Q(turns__status='COMPLETE')))
    pager = HistoryPagination()
    page = pager.paginate_queryset(rows, request)
    link = pager.get_next_link()
    # Keep the existing chronological page for older clients. Return pinned
    # summaries separately so an old pinned conversation is always discoverable.
    pinned = rows.filter(pinned_at__isnull=False).order_by('-pinned_at', '-pk')
    return private({'items': [summary(row, row.completed) for row in page],
                    'pinned': [summary(row, row.completed) for row in pinned], 'next': parse_qs(urlparse(link).query)['cursor'][0] if link else None})


@api_view(['GET', 'PATCH', 'DELETE'])
@throttle_classes([HistoryThrottle])
@require_csrf
def conversation(request, conversation_id):
    with transaction.atomic():
        row = RubyConversation.objects.select_for_update().filter(user=request.user, pk=conversation_id).first()
        if not row:
            return private({'code': 'ruby_history_missing'}, 404)
        if request.method == 'DELETE':
            row.delete()
            return private(None, 204)
        if request.method == 'PATCH':
            value = ConversationUpdate(data=request.data)
            value.is_valid(raise_exception=True)
            fields = []
            if 'title' in value.validated_data:
                row.title = value.validated_data['title']
                fields += ['title', 'updated_at']
            if 'pinned' in value.validated_data:
                row.pinned_at = (row.pinned_at or timezone.now()) if value.validated_data['pinned'] else None
                fields.append('pinned_at')
            row.save(update_fields=fields)
        expire_pending(row)
        return private(detail(row))


def persistent_study(user, data):
    with transaction.atomic():
        conversation = RubyConversation.objects.select_for_update().filter(user=user, pk=data['conversationId']).first()
        if not conversation:
            if RubyConversation.objects.all_with_deleted().filter(pk=data['conversationId']).exists():
                raise RubyError('ruby_history_missing', 404)
            if not enabled():
                raise RubyError('ruby_not_configured')
            try:
                with transaction.atomic():
                    conversation = RubyConversation.objects.create(id=data['conversationId'], user=user, title=' '.join(data['prompt'].split())[:120])
            except IntegrityError:
                raise RubyError('ruby_in_progress', 409) from None
        expire_pending(conversation)
        turn = RubyStudyTurn.objects.filter(pk=data['requestId']).first()
        if turn and (turn.conversation_id != conversation.pk or (turn.prompt, normalize_mode(turn.mode), turn.language, turn.note_context) != (data['prompt'], data['mode'], data['language'], data.get('noteContext'))):
            raise RubyError('ruby_request_changed', 409)
        if turn and turn.status == 'COMPLETE':
            return private({'reply': turn.reply, 'conversation': detail(conversation)})
        if conversation.turns.filter(status='PENDING').exists():
            raise RubyError('ruby_in_progress', 409)
        if conversation.turns.filter(status='COMPLETE').count() >= MAX_TURNS:
            raise RubyError('ruby_conversation_full', 409)
        if not enabled():
            raise RubyError('ruby_not_configured')
        reserve_request(user.pk)
        if turn:
            turn.status, turn.error_code, turn.attempt = 'PENDING', '', uuid4()
            turn.save(update_fields=['status', 'error_code', 'attempt', 'updated_at'])
        else:
            try:
                with transaction.atomic():
                    turn = RubyStudyTurn.objects.create(id=data['requestId'], conversation=conversation, mode=data['mode'], language=data['language'], prompt=data['prompt'], note_context=data.get('noteContext'))
            except IntegrityError:
                raise RubyError('ruby_request_changed', 409) from None
        conversation.save(update_fields=['updated_at'])
        context = conversation_context(conversation, data['mode'])
        attempt = turn.attempt
    try:
        reply = generate({**data, 'history': context})
    except RubyError as error:
        RubyStudyTurn.objects.filter(pk=turn.pk, attempt=attempt, status='PENDING').update(status='FAILED', error_code=error.code)
        raise
    with transaction.atomic():
        conversation = RubyConversation.objects.select_for_update().filter(user=user, pk=conversation.pk).first()
        if not conversation:
            raise RubyError('ruby_history_missing', 404)
        updated = RubyStudyTurn.objects.filter(pk=turn.pk, attempt=attempt, status='PENDING').update(status='COMPLETE', reply=reply, error_code='')
        if not updated:
            raise RubyError('ruby_request_changed', 409)
        conversation.save(update_fields=['updated_at'])
        return private({'reply': reply, 'conversation': detail(conversation)})
