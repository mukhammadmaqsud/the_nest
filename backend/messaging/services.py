"""Bounded database operations; socket identity is the only source of sender IDs."""
from uuid import UUID
from datetime import date, timedelta

from django.db import transaction
from django.db.models import BooleanField, Case, Exists, F, OuterRef, Q, When
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from core.models import Profile, Workspace
from .models import DirectConversation, Message, SavedContact, STICKERS, UserBlock

PAGE = 40
RELATED = ('member_one__profile', 'member_two__profile', 'last_message', 'last_one', 'last_two', 'pinned_message')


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
    # Private accounts expose no photograph, name, role, or biography.
    result = {'id': str(profile.user_id), 'name': profile.name if profile.is_public else '',
            'username': profile.nickname, 'role': profile.role if profile.is_public else None, 'isPublic': profile.is_public}
    if profile.is_public and profile.avatar:
        result['avatar'] = profile.avatar.url
    return result


def search_people(user, query):
    if not isinstance(query, str) or len(query) > 80:
        raise ChatError('invalid')
    term = query.strip().lstrip('@').lower()
    if len(term) > 40:
        raise ChatError('invalid')
    if not term:
        return []
    people = Profile.objects.filter(user__is_active=True, nickname__startswith=term).exclude(
        user=user,
    ).exclude(user_id__in=UserBlock.objects.filter(owner=user).values('person_id')).exclude(
        user_id__in=UserBlock.objects.filter(person=user).values('owner_id'),
    ).only('user_id', 'name', 'nickname', 'role', 'is_public', 'avatar').order_by('nickname')[:20]
    return [profile_data(person) for person in people]


def side(conversation, user_id):
    return 'one' if conversation.member_one_id == user_id else 'two'


def hidden_for(message, conversation, user_id):
    suffix = side(conversation, user_id)
    return bool(message and (getattr(message, f'hidden_{suffix}') or message.pk <= getattr(conversation, f'cleared_{suffix}')))


def visible_messages(conversation, user_id):
    suffix = side(conversation, user_id)
    return conversation.messages.filter(**{f'hidden_{suffix}': False, 'id__gt': getattr(conversation, f'cleared_{suffix}')})


def message_data(message, conversation=None, user_id=None):
    if not message:
        return None
    hidden = bool(conversation and hidden_for(message, conversation, user_id))
    deleted = bool(message.deleted_at or hidden)
    return {'id': str(message.pk), 'conversationId': str(message.conversation_id),
            'senderId': str(message.sender_id), 'clientId': str(message.client_id),
            'body': '' if deleted else message.body,
            'sticker': '' if deleted else message.sticker,
            'stickerData': {} if deleted else message.sticker_data,
            'revision': message.revision, 'editedAt': message.edited_at.isoformat() if message.edited_at else None,
            'createdAt': message.created_at.isoformat(), 'deleted': deleted, 'hidden': hidden}


def conversation_data(conversation, user_id):
    first = conversation.member_one_id == user_id
    peer = conversation.member_two if first else conversation.member_one
    read = conversation.read_one if first else conversation.read_two
    last = conversation.last_one if first else conversation.last_two
    pinned = conversation.pinned_message
    if hidden_for(pinned, conversation, user_id):
        pinned = None
    suffix = side(conversation, user_id)
    permissions = conversation_permissions(conversation, user_id)
    return {'id': str(conversation.pk), 'peer': profile_data(peer.profile),
            'updatedAt': conversation.last_activity_at.isoformat(),
            'lastMessage': message_data(last, conversation, user_id), 'pinnedMessage': message_data(pinned, conversation, user_id),
            'listed': bool(last or getattr(conversation, f'kept_{suffix}')), 'clearedThrough': str(conversation.cleared_one if first else conversation.cleared_two),
            'alias': getattr(conversation, f'alias_{suffix}'), 'pinned': getattr(conversation, f'pinned_{suffix}'),
            **permissions,
            'readId': str(read), 'peerReadId': str(conversation.read_two if first else conversation.read_one),
            'unread': permissions['requestStatus'] == 'incoming' or bool(last and last.sender_id != user_id and last.pk > read and not last.deleted_at)}


def conversation_permissions(conversation, user_id):
    request_status = conversation.contact_state
    if request_status == 'pending':
        request_status = 'outgoing' if conversation.requester_id == user_id else 'incoming'
    return {'version': conversation.version, 'canSend': bool(can_send(conversation, user_id)),
            'requestStatus': request_status, 'canRequest': bool(can_request(conversation, user_id)),
            'blocked': is_blocked(conversation),
            'blockedByMe': block_flags(conversation)[0 if conversation.member_one_id == user_id else 1]}


def profile_relationship(user, peer_id):
    peer_id = integer(peer_id)
    if peer_id == user.pk:
        raise ChatError('not_found')
    peer = Profile.objects.select_related('user').filter(user_id=peer_id, user__is_active=True).first()
    if not peer:
        raise ChatError('not_found')
    first, second = sorted((user.pk, peer_id))
    conversation = accessible(user).filter(member_one_id=first, member_two_id=second).select_related(
        'member_one__profile', 'member_two__profile',
    ).first()
    if not conversation:
        # Reading a profile must never create a thread, send a request, or mark messages read.
        conversation = DirectConversation(member_one=user if first == user.pk else peer.user,
                                          member_two=peer.user if second == peer_id else user)
        conversation.block_one, conversation.block_two = block_flags(conversation)
    return conversation_permissions(conversation, user.pk)


def can_send(conversation, user_id):
    peer = conversation.member_two if conversation.member_one_id == user_id else conversation.member_one
    if is_blocked(conversation):
        return False
    if conversation.contact_state == 'pending' or (not peer.profile.is_public and conversation.contact_state != 'accepted'):
        return False
    attribute = 'contact_two' if peer.pk == conversation.member_two_id else 'contact_one'
    contact = getattr(conversation, attribute, None)
    if contact is None:
        contact = SavedContact.objects.filter(owner=peer, person_id=user_id).exists()
    if peer.profile.message_policy == 'contacts':
        return bool(contact)
    # Public visibility is not permission to write. Only the recipient saving
    # the sender, or an accepted conversation, permits direct messages.
    return conversation.contact_state == 'accepted' or (peer.profile.is_public and bool(contact))


def block_flags(conversation):
    if hasattr(conversation, 'block_one'):
        return bool(conversation.block_one), bool(conversation.block_two)
    return (UserBlock.objects.filter(owner_id=conversation.member_one_id, person_id=conversation.member_two_id).exists(),
            UserBlock.objects.filter(owner_id=conversation.member_two_id, person_id=conversation.member_one_id).exists())


def is_blocked(conversation):
    return any(block_flags(conversation))


def can_request(conversation, user_id):
    peer = conversation.member_two if conversation.member_one_id == user_id else conversation.member_one
    attribute = 'contact_two' if peer.pk == conversation.member_two_id else 'contact_one'
    contact = getattr(conversation, attribute, None)
    if contact is None and peer.profile.message_policy == 'contacts':
        contact = SavedContact.objects.filter(owner=peer, person_id=user_id).exists()
    return not is_blocked(conversation) and (peer.profile.message_policy != 'contacts' or contact)


def accessible(user):
    user_id = getattr(user, 'pk', user)
    return DirectConversation.objects.filter(Q(member_one_id=user_id) | Q(member_two_id=user_id)).filter(
        member_one__is_active=True, member_two__is_active=True,
        member_one__profile__is_deleted=False, member_two__profile__is_deleted=False,
    ).annotate(
        block_one=Exists(UserBlock.objects.filter(owner_id=OuterRef('member_one_id'), person_id=OuterRef('member_two_id'))),
        block_two=Exists(UserBlock.objects.filter(owner_id=OuterRef('member_two_id'), person_id=OuterRef('member_one_id'))),
        contact_one=Exists(SavedContact.objects.filter(owner_id=OuterRef('member_one_id'), person_id=OuterRef('member_two_id'))),
        contact_two=Exists(SavedContact.objects.filter(owner_id=OuterRef('member_two_id'), person_id=OuterRef('member_one_id'))),
    )


def has_unread(user_id):
    return accessible(user_id).filter(
        (Q(contact_state='pending') & ~Q(requester_id=user_id)) |
        (Q(member_one_id=user_id, last_one_id__gt=F('read_one'), last_one__deleted_at__isnull=True) & ~Q(last_one__sender_id=user_id)) |
        (Q(member_two_id=user_id, last_two_id__gt=F('read_two'), last_two__deleted_at__isnull=True) & ~Q(last_two__sender_id=user_id))
    ).exists()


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


def history(conversation, user_id, before=None):
    query = visible_messages(conversation, user_id).filter(deleted_at__isnull=True).order_by('-id')
    if before:
        query = query.filter(id__lt=integer(before))
    rows = list(query[:PAGE + 1])
    return {'messages': [message_data(row, conversation, user_id) for row in reversed(rows[:PAGE])], 'hasMore': len(rows) > PAGE}


def broadcasts(conversation, message=None, kind='updated'):
    return [(member, {'type': 'conversation.updated', 'conversation': conversation_data(conversation, member),
                      'message': message_data(message, conversation, member), 'hasUnread': has_unread(member), 'kind': kind})
            for member in (conversation.member_one_id, conversation.member_two_id)]


@transaction.atomic
def execute(user, action, data):
    if not Profile.objects.filter(user_id=user.pk, user__is_active=True).exists():
        raise ChatError('unauthorized')
    # A new action keeps a rolling deployment safe: the old server rejects it
    # instead of treating a local-only delete as its legacy global delete.
    if action == 'deleteMessage':
        if type(data.get('forEveryone')) is not bool:
            raise ChatError('invalid')
        action = 'delete'
    if action == 'search':
        return {'users': search_people(user, data.get('query', ''))}, []
    if action == 'inbox':
        query = accessible(user).filter(Q(member_one=user, last_one__isnull=False) | Q(member_two=user, last_two__isnull=False) |
                                        Q(member_one=user, kept_one=True) | Q(member_two=user, kept_two=True) | Q(contact_state='pending'))
        query = query.annotate(inbox_pinned=Case(When(member_one=user, then=F('pinned_one')), default=F('pinned_two'), output_field=BooleanField())).select_related(*RELATED).order_by('-inbox_pinned', '-last_activity_at', '-id')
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
            cursor_pinned = cursor.get('pinned', False)
            if type(cursor_pinned) is not bool:
                raise ChatError('invalid')
            within_group = Q(inbox_pinned=cursor_pinned) & (Q(last_activity_at__lt=timestamp) | Q(last_activity_at=timestamp, id__lt=cursor_id))
            query = query.filter(within_group | Q(inbox_pinned=False)) if cursor_pinned else query.filter(within_group)
        rows = list(query[:PAGE + 1])
        page = rows[:PAGE]
        return {'conversations': [conversation_data(row, user.pk) for row in page],
                'hasUnread': has_unread(user.pk),
                'next': {'at': page[-1].last_activity_at.isoformat(), 'id': str(page[-1].pk), 'pinned': page[-1].inbox_pinned} if len(rows) > PAGE else None}, []
    if action == 'open':
        peer_id = integer(data.get('userId'))
        if peer_id == user.pk or not Profile.objects.filter(user_id=peer_id, user__is_active=True).exists():
            raise ChatError('not_found')
        one, two = sorted((user.pk, peer_id))
        if UserBlock.objects.filter(Q(owner=user, person_id=peer_id) | Q(person=user, owner_id=peer_id)).exists():
            conversation = accessible(user).filter(member_one_id=one, member_two_id=two).first()
            if not conversation:
                raise ChatError('not_found')
        else:
            conversation, _ = DirectConversation.objects.get_or_create(member_one_id=one, member_two_id=two)
        conversation = get_conversation(user, conversation.pk)
        # Opening a profile is a draft thread. Only a first message adds an inbox entry.
        return {'conversation': conversation_data(conversation, user.pk), **history(conversation, user.pk)}, []
    conversation = get_conversation(user, data.get('conversationId'), lock=action in ('send', 'edit', 'delete', 'deleteConversation', 'clearHistory', 'chatPreferences', 'contactRequest', 'contactRespond', 'pin', 'read'))
    if action == 'history':
        return {'conversation': conversation_data(conversation, user.pk), **history(conversation, user.pk, data.get('before'))}, []
    if action == 'chatPreferences':
        suffix = side(conversation, user.pk)
        if not any(key in data for key in ('alias', 'pinned')):
            raise ChatError('invalid')
        if 'alias' in data:
            if not isinstance(data['alias'], str) or len(data['alias']) > 100:
                raise ChatError('invalid')
            setattr(conversation, f'alias_{suffix}', data['alias'].strip())
        if 'pinned' in data:
            if type(data['pinned']) is not bool:
                raise ChatError('invalid')
            setattr(conversation, f'pinned_{suffix}', data['pinned'])
        conversation.version += 1
        conversation.save(update_fields=[f'alias_{suffix}', f'pinned_{suffix}', 'version', 'updated_at'])
        return {'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation)
    if action in ('contactRequest', 'contactRespond'):
        if is_blocked(conversation):
            raise ChatError('forbidden')
        if action == 'contactRequest':
            if not can_request(conversation, user.pk):
                raise ChatError('forbidden')
            if can_send(conversation, user.pk):
                return {'conversation': conversation_data(conversation, user.pk)}, []
            if conversation.contact_state == 'pending':
                if conversation.requester_id != user.pk:
                    raise ChatError('request_pending')
                return {'conversation': conversation_data(conversation, user.pk)}, []
            if conversation.requester_id == user.pk and conversation.requested_at and conversation.requested_at > timezone.now() - timedelta(days=1):
                raise ChatError('request_cooldown')
            conversation.contact_state = 'pending'
            conversation.requester = user
            conversation.requested_at = timezone.now()
            conversation.last_activity_at = conversation.requested_at
            kind = 'requested'
        else:
            accept = data.get('accept')
            if type(accept) is not bool:
                raise ChatError('invalid')
            if not conversation.requester_id or conversation.requester_id == user.pk:
                raise ChatError('forbidden')
            if conversation.contact_state != 'pending':
                if conversation.contact_state == ('accepted' if accept else 'declined'):
                    return {'conversation': conversation_data(conversation, user.pk)}, []
                raise ChatError('invalid')
            conversation.contact_state = 'accepted' if accept else 'declined'
            if accept:
                conversation.kept_one = conversation.kept_two = True
            kind = 'accepted' if accept else 'declined'
        conversation.version += 1
        conversation.save(update_fields=['contact_state', 'requester', 'requested_at', 'kept_one', 'kept_two', 'last_activity_at', 'version', 'updated_at'])
        return {'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation, kind=kind)
    if action in ('deleteConversation', 'clearHistory'):
        if action == 'clearHistory' and not can_send(conversation, user.pk):
            raise ChatError('request_required')
        everyone = data.get('forEveryone', False)
        if type(everyone) is not bool:
            raise ChatError('invalid')
        cutoff = conversation.messages.order_by('-id').values_list('id', flat=True).first() or 0
        for suffix in ('one', 'two') if everyone else (side(conversation, user.pk),):
            setattr(conversation, f'cleared_{suffix}', max(cutoff, getattr(conversation, f'cleared_{suffix}')))
            setattr(conversation, f'read_{suffix}', max(cutoff, getattr(conversation, f'read_{suffix}')))
            setattr(conversation, f'last_{suffix}', None)
            setattr(conversation, f'kept_{suffix}', action == 'clearHistory')
            if action == 'deleteConversation':
                setattr(conversation, f'pinned_{suffix}', False)
        if everyone:
            conversation.messages.filter(deleted_at__isnull=True).update(body='', sticker='', sticker_data={}, deleted_at=timezone.now(), revision=F('revision') + 1)
            conversation.last_message = None
            conversation.pinned_message = None
        if action == 'deleteConversation' and conversation.contact_state == 'pending':
            conversation.contact_state = 'none' if conversation.requester_id == user.pk else 'declined'
        conversation.version += 1
        conversation.save(update_fields=['cleared_one', 'cleared_two', 'read_one', 'read_two', 'last_one', 'last_two', 'kept_one', 'kept_two', 'pinned_one', 'pinned_two', 'contact_state', 'last_message', 'pinned_message', 'version', 'updated_at'])
        return {'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation, kind='cleared')
    if action == 'send':
        if not can_send(conversation, user.pk):
            raise ChatError('forbidden' if is_blocked(conversation) or not can_request(conversation, user.pk) else 'request_required')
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
            conversation.contact_state = 'accepted'
            conversation.last_message = message
            conversation.last_one = message
            conversation.last_two = message
            conversation.last_activity_at = message.created_at
            conversation.version += 1
            conversation.save(update_fields=['last_message', 'last_one', 'last_two', 'last_activity_at', 'contact_state', 'version', 'updated_at'])
        return {'message': message_data(message, conversation, user.pk), 'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation, message, 'sent' if created else 'synced')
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
        if message.deleted_at or message.sticker or hidden_for(message, conversation, user.pk):
            raise ChatError('not_found')
        body, revision = data.get('body'), data.get('revision')
        if not isinstance(body, str) or not body.strip() or len(body) > 4000 or type(revision) is not int or revision < 0:
            raise ChatError('invalid')
        if body.strip() == message.body:
            return {'message': message_data(message, conversation, user.pk), 'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation, message, 'synced')
        if revision != message.revision:
            raise ChatError('conflict')
        message.body = body.strip()
        message.revision += 1
        message.edited_at = timezone.now()
        message.save(update_fields=['body', 'revision', 'edited_at'])
    elif action == 'delete':
        if not message:
            raise ChatError('not_found')
        everyone = data.get('forEveryone', True)  # Compatible with the previous client.
        if type(everyone) is not bool:
            raise ChatError('invalid')
        if everyone:
            if not message.deleted_at:
                message.body, message.sticker, message.sticker_data, message.deleted_at = '', '', {}, timezone.now()
                message.revision += 1
                message.save(update_fields=['body', 'sticker', 'sticker_data', 'deleted_at', 'revision'])
            if conversation.pinned_message_id == message.pk:
                conversation.pinned_message = None
            if conversation.last_message_id == message.pk:
                conversation.last_message = conversation.messages.filter(deleted_at__isnull=True).order_by('-id').first()
        else:
            field = f'hidden_{side(conversation, user.pk)}'
            setattr(message, field, True)
            message.save(update_fields=[field])
            if conversation.pinned_message_id == message.pk:
                conversation.pinned_message = message
        for suffix, member in (('one', conversation.member_one_id), ('two', conversation.member_two_id)):
            if getattr(conversation, f'last_{suffix}_id') == message.pk and (everyone or member == user.pk):
                setattr(conversation, f'last_{suffix}', visible_messages(conversation, member).filter(deleted_at__isnull=True).order_by('-id').first())
    elif message and (message.deleted_at or hidden_for(message, conversation, user.pk)):
        raise ChatError('not_found')
    else:
        conversation.pinned_message = message
    if message and conversation.last_message_id == message.pk:
        conversation.last_message = message
    if action == 'edit' and conversation.pinned_message_id == message.pk:
        conversation.pinned_message = message
    if action == 'edit':
        for suffix in ('one', 'two'):
            if getattr(conversation, f'last_{suffix}_id') == message.pk:
                setattr(conversation, f'last_{suffix}', message)
    conversation.version += 1
    conversation.save(update_fields=['pinned_message', 'last_message', 'last_one', 'last_two', 'version', 'updated_at'])
    return {'message': message_data(message, conversation, user.pk), 'conversation': conversation_data(conversation, user.pk)}, broadcasts(conversation, message if action in ('edit', 'delete') else None, 'edited' if action == 'edit' else 'deleted' if action == 'delete' else 'updated')
