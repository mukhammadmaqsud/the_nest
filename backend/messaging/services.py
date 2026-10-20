"""Bounded database operations; socket identity is the only source of sender IDs."""
from uuid import UUID
from datetime import date

from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from core.models import Profile, Workspace
from .models import DirectConversation, Message, STICKERS

PAGE = 40
RELATED = ('member_one__profile', 'member_two__profile', 'last_message', 'pinned_message')


class ChatError(Exception):
    def __init__(self, code):
        self.code = code


def integer(value):
    if isinstance(value, bool) or not isinstance(value, (str, int)):
        raise ChatError('invalid')
    try:
        number = int(value)
    except (ValueError, TypeError):
        raise ChatError('invalid')
    if not 0 < number < 2**63:
        raise ChatError('invalid')
    return number


def profile_data(profile):
    # Do not expose email addresses, private bios, or arbitrary media URLs.
    return {'id': str(profile.user_id), 'name': profile.name, 'username': profile.nickname, 'role': profile.role}


def search_people(user, query):
    if not isinstance(query, str) or len(query) > 80:
        raise ChatError('invalid')
    term = query.strip().lstrip('@').lower()
    if len(term) > 40:
        raise ChatError('invalid')
    if not term:
        return []
    people = Profile.objects.filter(user__is_active=True, is_public=True, nickname__startswith=term).exclude(
        user=user,
    ).only('user_id', 'name', 'nickname', 'role').order_by('nickname')[:20]
    return [profile_data(person) for person in people]


def message_data(message):
    if not message:
        return None
    return {'id': str(message.pk), 'conversationId': str(message.conversation_id),
            'senderId': str(message.sender_id), 'clientId': str(message.client_id),
            'body': '' if message.deleted_at else message.body,
            'sticker': '' if message.deleted_at else message.sticker,
            'stickerData': {} if message.deleted_at else message.sticker_data,
            'revision': message.revision, 'editedAt': message.edited_at.isoformat() if message.edited_at else None,
            'createdAt': message.created_at.isoformat(), 'deleted': bool(message.deleted_at)}


def conversation_data(conversation, user_id):
    first = conversation.member_one_id == user_id
    peer = conversation.member_two if first else conversation.member_one
    read = conversation.read_one if first else conversation.read_two
    last = conversation.last_message
    return {'id': str(conversation.pk), 'peer': profile_data(peer.profile),
            'updatedAt': conversation.last_activity_at.isoformat(), 'version': conversation.version,
            'lastMessage': message_data(last), 'pinnedMessage': message_data(conversation.pinned_message),
            'readId': str(read), 'peerReadId': str(conversation.read_two if first else conversation.read_one),
            'unread': bool(last and last.sender_id != user_id and last.pk > read and not last.deleted_at)}


def accessible(user):
    user_id = getattr(user, 'pk', user)
    return DirectConversation.objects.filter(Q(member_one_id=user_id) | Q(member_two_id=user_id)).filter(
        member_one__is_active=True, member_two__is_active=True,
        member_one__profile__is_deleted=False, member_two__profile__is_deleted=False,
    )


def has_unread(user_id):
    return accessible(user_id).exclude(last_message__sender_id=user_id).filter(
        last_message__deleted_at__isnull=True,
    ).filter(Q(member_one_id=user_id, last_message_id__gt=F('read_one')) |
             Q(member_two_id=user_id, last_message_id__gt=F('read_two'))).exists()


def focus_snapshot(user, day):
    if not isinstance(day, str) or len(day) != 10:
        raise ChatError('invalid')
    try:
        if date.fromisoformat(day).isoformat() != day:
            raise ValueError()
    except ValueError:
        raise ChatError('invalid')
    saved = Workspace.objects.filter(user=user).values_list('data', flat=True).first() or {}
    total = saved.get('timer', {}).get('dailyTotals', {}).get(day, {})
    def bounded(value, maximum):
        return min(maximum, max(0, value)) if isinstance(value, int) and not isinstance(value, bool) else 0
    return {'day': day, 'focusSeconds': bounded(total.get('focusSeconds'), 86400),
            'sessions': bounded(total.get('completedSessions'), 1440)}


def get_conversation(user, value, lock=False):
    query = accessible(user)
    key = integer(value)
    if lock:
        # Acquire the conversation lock before joining mutable message snapshots.
        if not query.select_for_update(of=('self',)).filter(pk=key).first():
            raise ChatError('not_found')
    conversation = query.select_related(*RELATED).filter(pk=key).first()
    if not conversation:
        raise ChatError('not_found')
    return conversation


def history(conversation, before=None):
    query = conversation.messages.order_by('-id')
    if before:
        query = query.filter(id__lt=integer(before))
    rows = list(query[:PAGE + 1])
    return {'messages': [message_data(row) for row in reversed(rows[:PAGE])], 'hasMore': len(rows) > PAGE}


def broadcasts(conversation, message=None, kind='updated'):
    return [(member, {'type': 'conversation.updated', 'conversation': conversation_data(conversation, member),
                      'message': message_data(message), 'hasUnread': has_unread(member), 'kind': kind})
            for member in (conversation.member_one_id, conversation.member_two_id)]


@transaction.atomic
def execute(user, action, data):
    if not Profile.objects.filter(user_id=user.pk, user__is_active=True).exists():
        raise ChatError('unauthorized')
    if action == 'search':
        return {'users': search_people(user, data.get('query', ''))}, []
    if action == 'inbox':
        query = accessible(user).select_related(*RELATED).order_by('-last_activity_at', '-id')
        cursor = data.get('before')
        if cursor:
            if not isinstance(cursor, dict) or not isinstance(cursor.get('at'), str):
                raise ChatError('invalid')
            try:
                timestamp = parse_datetime(cursor['at'])
            except ValueError:
                raise ChatError('invalid')
            if not timestamp or timezone.is_naive(timestamp):
                raise ChatError('invalid')
            cursor_id = integer(cursor.get('id'))
            query = query.filter(Q(last_activity_at__lt=timestamp) | Q(last_activity_at=timestamp, id__lt=cursor_id))
        rows = list(query[:PAGE + 1])
        page = rows[:PAGE]
        return {'conversations': [conversation_data(row, user.pk) for row in page],
                'hasUnread': has_unread(user.pk),
                'next': {'at': page[-1].last_activity_at.isoformat(), 'id': str(page[-1].pk)} if len(rows) > PAGE else None}, []
    if action == 'open':
        peer_id = integer(data.get('userId'))
        if peer_id == user.pk or not Profile.objects.filter(user_id=peer_id, user__is_active=True, is_public=True).exists():
            raise ChatError('not_found')
        one, two = sorted((user.pk, peer_id))
        conversation, _ = DirectConversation.objects.get_or_create(member_one_id=one, member_two_id=two)
        conversation = get_conversation(user, conversation.pk)
        return {'conversation': conversation_data(conversation, user.pk), **history(conversation)}, broadcasts(conversation)
    conversation = get_conversation(user, data.get('conversationId'), lock=action in ('send', 'edit', 'delete', 'pin', 'read'))
    if action == 'history':
        return {'conversation': conversation_data(conversation, user.pk), **history(conversation, data.get('before'))}, []
    if action == 'send':
        body, sticker = data.get('body', ''), data.get('sticker', '')
        if not isinstance(body, str) or not isinstance(sticker, str) or len(body) > 4000:
            raise ChatError('invalid')
        body = body.strip()
        if bool(body) == bool(sticker) or (sticker and sticker not in STICKERS):
            raise ChatError('invalid')
        sticker_data = focus_snapshot(user, data.get('day')) if sticker == 'focus-score' else {}
        try:
            client_id = UUID(str(data.get('clientId')))
        except (ValueError, TypeError, AttributeError):
            raise ChatError('invalid')
        message, created = Message.objects.get_or_create(conversation=conversation, sender=user, client_id=client_id,
                                                       defaults={'body': body, 'sticker': sticker, 'sticker_data': sticker_data})
        if not created and not message.deleted_at and (message.body != body or message.sticker != sticker):
            raise ChatError('conflict')
        if created:
            conversation.last_message = message
            conversation.last_activity_at = message.created_at
            conversation.version += 1
            conversation.save(update_fields=['last_message', 'last_activity_at', 'version', 'updated_at'])
        return {'message': message_data(message), 'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation, message, 'sent' if created else 'synced')
    if action == 'read':
        value = integer(data.get('messageId'))
        if not conversation.messages.filter(pk=value).exists():
            raise ChatError('not_found')
        field = 'read_one' if conversation.member_one_id == user.pk else 'read_two'
        if value > getattr(conversation, field):
            setattr(conversation, field, value)
            conversation.version += 1
            conversation.save(update_fields=[field, 'version', 'updated_at'])
            return {}, broadcasts(conversation)
        return {}, []
    if action not in ('edit', 'delete', 'pin'):
        raise ChatError('invalid')
    message_id = data.get('messageId')
    message = conversation.messages.filter(pk=integer(message_id)).first() if message_id is not None else None
    if message_id is not None and not message:
        raise ChatError('not_found')
    if action == 'edit':
        if not message or message.sender_id != user.pk:
            raise ChatError('forbidden')
        if message.deleted_at or message.sticker:
            raise ChatError('not_found')
        body, revision = data.get('body'), data.get('revision')
        if not isinstance(body, str) or not body.strip() or len(body) > 4000 or type(revision) is not int or revision < 0:
            raise ChatError('invalid')
        if body.strip() == message.body:
            return {'message': message_data(message), 'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation, message, 'synced')
        if revision != message.revision:
            raise ChatError('conflict')
        message.body = body.strip()
        message.revision += 1
        message.edited_at = timezone.now()
        message.save(update_fields=['body', 'revision', 'edited_at'])
    elif action == 'delete':
        if not message:
            raise ChatError('not_found')
        if message.deleted_at:
            return {'message': message_data(message)}, broadcasts(conversation, message)
        message.body, message.sticker, message.sticker_data, message.deleted_at = '', '', {}, timezone.now()
        message.revision += 1
        message.save(update_fields=['body', 'sticker', 'sticker_data', 'deleted_at', 'revision'])
        if conversation.pinned_message_id == message.pk:
            conversation.pinned_message = None
        if conversation.last_message_id == message.pk:
            conversation.last_message = conversation.messages.filter(deleted_at__isnull=True).order_by('-id').first()
    elif message and message.deleted_at:
        raise ChatError('not_found')
    else:
        conversation.pinned_message = message
    if message and conversation.last_message_id == message.pk:
        conversation.last_message = message
    if action == 'edit' and conversation.pinned_message_id == message.pk:
        conversation.pinned_message = message
    conversation.version += 1
    conversation.save(update_fields=['pinned_message', 'last_message', 'version', 'updated_at'])
    return {'message': message_data(message), 'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation, message if action in ('edit', 'delete') else None, 'edited' if action == 'edit' else 'deleted' if action == 'delete' else 'updated')
