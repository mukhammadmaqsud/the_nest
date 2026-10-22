"""Owner-scoped address book and blocking. Saving a contact grants no access."""
import logging
import asyncio
from io import BytesIO

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models import Q
from rest_framework import serializers
from rest_framework.decorators import api_view, parser_classes, throttle_classes
from rest_framework.exceptions import NotFound, ParseError, PermissionDenied, ValidationError
from rest_framework.parsers import JSONParser
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from core.models import Profile
from .models import DirectConversation, SavedContact, UserBlock
from .services import broadcasts, get_conversation, profile_data

logger = logging.getLogger(__name__)
PAGE = 40


def publish_profile_change(user_id):
    # One invalidation per affected account, without loading message history or
    # issuing a separate permission query for every old conversation.
    pairs = DirectConversation.objects.filter(Q(member_one_id=user_id) | Q(member_two_id=user_id)).values_list('member_one_id', 'member_two_id')
    recipients = {user_id}
    for first, second in pairs.iterator(chunk_size=200):
        recipients.update((first, second))
    layer = get_channel_layer()
    if not layer:
        return

    async def notify():
        ids = list(recipients)
        for start in range(0, len(ids), 40):
            await asyncio.gather(*(layer.group_send(f'messenger.user.{identifier}',
                {'type': 'chat.event', 'payload': {'type': 'permissions.changed'}}) for identifier in ids[start:start + 40]))
    try:
        async_to_sync(notify)()
    except Exception as error:
        logger.warning('Messenger settings notification deferred (%s)', type(error).__name__)


class AddressBookThrottle(UserRateThrottle):
    scope = 'address_book'
    rate = '60/min'


class ContactJSONParser(JSONParser):
    def parse(self, stream, media_type=None, parser_context=None):
        payload = stream.read(4097)
        if len(payload) > 4096:
            raise ParseError('Contact request is too large.')
        try:
            return super().parse(BytesIO(payload), media_type, parser_context)
        except RecursionError:
            raise ParseError('Invalid contact request.') from None


def target(user, value):
    value = serializers.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(value)
    profile = Profile.objects.select_related('user').filter(user_id=value, user__is_active=True).first()
    if not profile or profile.user_id == user.pk:
        raise NotFound()
    return profile


def data_for(contact, blocked=False):
    return {'user': profile_data(contact.person.profile), 'label': contact.label,
            'favorite': contact.favorite, 'blocked': blocked}


def no_store(data=None, status=200):
    response = Response(data, status=status)
    response['Cache-Control'] = 'private, no-store'
    return response


def active_contacts(user):
    return SavedContact.objects.filter(owner=user, person__is_active=True,
                                      person__profile__is_deleted=False).select_related('person__profile')


def lock_pair(user, person_id):
    one, two = sorted((user.pk, person_id))
    return DirectConversation.objects.select_for_update().filter(member_one_id=one, member_two_id=two).first()


def notify_pair(user, conversation):
    if conversation:
        conversation.version += 1
        conversation.save(update_fields=['version', 'updated_at'])
        events = broadcasts(get_conversation(user, conversation.pk))
        transaction.on_commit(lambda: publish(events))


class ContactInput(serializers.Serializer):
    userId = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False)
    label = serializers.CharField(max_length=100, allow_blank=True, required=False)
    favorite = serializers.BooleanField(required=False)

    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - set(self.fields):
            raise ValidationError({'non_field_errors': ['Invalid contact fields.']})
        return super().to_internal_value(data)


@api_view(['GET', 'POST'])
@parser_classes([ContactJSONParser])
@throttle_classes([AddressBookThrottle])
def contacts(request):
    if not Profile.objects.filter(user=request.user, user__is_active=True).exists():
        raise PermissionDenied()
    if request.method == 'POST':
        form = ContactInput(data=request.data)
        form.is_valid(raise_exception=True)
        peer = target(request.user, form.validated_data.get('userId'))
        with transaction.atomic():
            # Serialize quota checks for simultaneous requests from this owner.
            Profile.objects.select_for_update().get(user=request.user)
            conversation = lock_pair(request.user, peer.user_id)
            item = SavedContact.objects.filter(owner=request.user, person=peer.user).first()
            if not item and SavedContact.objects.filter(owner=request.user).count() >= 1000:
                raise ValidationError('Contact limit reached.')
            item, _ = SavedContact.objects.update_or_create(owner=request.user, person=peer.user,
                defaults={key: value for key, value in form.validated_data.items() if key != 'userId'})
            notify_pair(request.user, conversation)
        item = active_contacts(request.user).get(pk=item.pk)
        return no_store(data_for(item, UserBlock.objects.filter(owner=request.user, person=peer.user).exists()))
    query = request.query_params.get('q', '').strip()
    if len(query) > 80:
        raise ValidationError('Invalid search.')
    cursor = serializers.IntegerField(min_value=0, max_value=1000).run_validation(request.query_params.get('cursor', 0))
    rows = active_contacts(request.user)
    if query:
        rows = rows.filter(Q(label__icontains=query) | Q(person__profile__nickname__istartswith=query.lstrip('@')) |
                           Q(person__profile__is_public=True, person__profile__name__icontains=query))
    page = list(rows.order_by('-favorite', 'person__profile__nickname', 'id')[cursor:cursor + PAGE + 1])
    blocked = set(UserBlock.objects.filter(owner=request.user, person_id__in=[row.person_id for row in page]).values_list('person_id', flat=True))
    return no_store({'contacts': [data_for(row, row.person_id in blocked) for row in page[:PAGE]],
                     'next': cursor + PAGE if len(page) > PAGE else None})


@api_view(['GET', 'PATCH', 'DELETE'])
@parser_classes([ContactJSONParser])
@throttle_classes([AddressBookThrottle])
def contact(request, user_id):
    item = active_contacts(request.user).filter(person_id=user_id).first()
    if not item:
        raise NotFound()
    if request.method == 'GET':
        return no_store(data_for(item, UserBlock.objects.filter(owner=request.user, person_id=user_id).exists()))
    if request.method == 'DELETE':
        with transaction.atomic():
            conversation = lock_pair(request.user, user_id)
            item.delete()
            notify_pair(request.user, conversation)
        return no_store(status=204)
    form = ContactInput(data=request.data)
    form.is_valid(raise_exception=True)
    if 'userId' in form.validated_data or not form.validated_data:
        raise ValidationError('Invalid contact fields.')
    for key, value in form.validated_data.items():
        setattr(item, key, value)
    item.save(update_fields=[*form.validated_data, 'updated_at'])
    return no_store(data_for(item, UserBlock.objects.filter(owner=request.user, person_id=user_id).exists()))


def publish(events):
    layer = get_channel_layer()
    if not layer:
        return
    try:
        for user_id, event in events:
            async_to_sync(layer.group_send)(f'messenger.user.{user_id}', {'type': 'chat.event', 'payload': event})
    except Exception:
        # Blocking is already committed and enforced by every later action.
        logger.warning('Address book update saved; live notification deferred.')


@api_view(['GET'])
@throttle_classes([AddressBookThrottle])
def blocks(request):
    cursor = serializers.IntegerField(min_value=0, max_value=10000).run_validation(request.query_params.get('cursor', 0))
    rows = list(UserBlock.objects.filter(owner=request.user, person__is_active=True,
        person__profile__is_deleted=False).select_related('person__profile').order_by('id')[cursor:cursor + PAGE + 1])
    return no_store({'users': [profile_data(row.person.profile) for row in rows[:PAGE]],
                     'next': cursor + PAGE if len(rows) > PAGE else None})


@api_view(['GET', 'PUT', 'DELETE'])
@throttle_classes([AddressBookThrottle])
def block(request, user_id):
    peer = target(request.user, user_id)
    if request.method == 'GET':
        return no_store({'blocked': UserBlock.objects.filter(owner=request.user, person=peer.user).exists()})
    with transaction.atomic():
        Profile.objects.select_for_update().get(user=request.user)
        conversation = lock_pair(request.user, peer.user_id)
        if request.method == 'PUT':
            if UserBlock.objects.filter(owner=request.user).count() >= 10000 and not UserBlock.objects.filter(owner=request.user, person=peer.user).exists():
                raise ValidationError('Block limit reached.')
            UserBlock.objects.get_or_create(owner=request.user, person=peer.user)
        else:
            UserBlock.objects.filter(owner=request.user, person=peer.user).delete()
        notify_pair(request.user, conversation)
    return no_store({'blocked': request.method == 'PUT'})
