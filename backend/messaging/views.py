import json
import logging
import asyncio
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.core.cache import caches
from django.core.handlers.asgi import ASGIRequest
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from core.request_limits import SharedUserThrottle
from core.models import Profile
from .models import STICKERS
from .services import ChatError, execute, profile_relationship, search_people
from .limits import action_allowed
from core.views import require_csrf
from .sticker_compat import sticker_payload, supports_everyday

logger = logging.getLogger(__name__)

class PeopleSearchThrottle(SharedUserThrottle):
    scope = 'directory'
    rate = '60/min'


class RelationshipThrottle(SharedUserThrottle):
    scope = 'messenger_relationship'
    rate = '120/min'


class MessengerReadThrottle(SharedUserThrottle):
    scope = 'messenger_read'
    rate = '60/min'


async def publish_events(events):
    layer = get_channel_layer()
    if layer:
        for user_id, event in events:
            await layer.group_send(f'messenger.user.{user_id}', {'type': 'chat.event', 'payload': event})


async def bounded_publish(events):
    # The database is the delivery authority. A broken broker must not turn a
    # committed message into a failed send or hold the HTTP request indefinitely.
    try:
        await asyncio.wait_for(publish_events(events), timeout=.75)
    except Exception as error:
        logger.warning('Messenger live broadcast deferred (%s)', type(error).__name__)


@api_view(['POST'])
@throttle_classes([])  # Same per-account action budgets as the socket, below.
@require_csrf
def action(request):
    data = request.data
    allowed = ('open', 'send', 'edit', 'deleteMessage', 'deleteConversation', 'clearHistory',
               'chatPreferences', 'contactRequest', 'contactRespond', 'pin', 'read')
    if not isinstance(data, dict) or data.get('action') not in allowed:
        return Response({'code': 'invalid'}, status=400, headers={'Cache-Control': 'private, no-store'})
    name = data['action']
    if not action_allowed(request.user.pk, name):
        return Response({'code': 'messenger_rate_limited'}, status=429, headers={'Retry-After': '60', 'Cache-Control': 'private, no-store'})
    try:
        result, events = execute(request.user, name, data)
    except ChatError as error:
        return Response({'code': error.code}, status=404 if error.code == 'not_found' else 403 if error.code in ('unauthorized', 'forbidden') else 409 if error.code == 'conflict' else 400,
                        headers={'Cache-Control': 'private, no-store'})
    # execute() owns its transaction; publication happens after its commit.
    if events and settings.REDIS_URL:
        async_to_sync(bounded_publish)(events)
    return Response(sticker_payload(result, supports_everyday(request)), headers={'Cache-Control': 'private, no-store'})


def read_snapshot(user, action, data, everyday=False):
    # Reuse the socket's membership, visibility, cursor and profile checks.
    # Only inbox/history are exposed here; there are no writes or broadcasts.
    try:
        result, _ = execute(user, action, data)
        response = Response(sticker_payload(result, everyday))
    except ChatError as error:
        response = Response({'code': error.code}, status=404 if error.code == 'not_found' else 403 if error.code == 'unauthorized' else 400)
    response['Cache-Control'] = 'private, no-store'
    return response


@api_view(['GET'])
@throttle_classes([MessengerReadThrottle])
def inbox(request):
    data = {}
    if 'before' in request.query_params:
        try:
            data['before'] = json.loads(request.query_params['before'])
            if not isinstance(data['before'], dict) or not data['before']:
                raise ValueError()
        except (ValueError, TypeError, RecursionError):
            return Response({'code': 'invalid'}, status=400, headers={'Cache-Control': 'private, no-store'})
    return read_snapshot(request.user, 'inbox', data, supports_everyday(request))


@api_view(['GET'])
@throttle_classes([MessengerReadThrottle])
def conversation_history(request, conversation_id):
    return read_snapshot(request.user, 'history', {'conversationId': conversation_id, 'before': request.query_params.get('before')}, supports_everyday(request))


@api_view(['GET'])
@throttle_classes([PeopleSearchThrottle])
def people(request):
    # Public-profile discovery remains available when the chat broker is down.
    # Mutating chat actions still require the authenticated live socket.
    if not Profile.objects.filter(user=request.user, user__is_active=True).exists():
        response = Response({'code': 'unauthorized'}, status=403)
    else:
        try:
            response = Response({'users': search_people(request.user, request.query_params.get('q', ''))})
        except ChatError as error:
            response = Response({'code': error.code}, status=400)
    response['Cache-Control'] = 'no-store'
    return response


@api_view(['GET'])
@throttle_classes([RelationshipThrottle])
def relationship(request, user_id):
    if not Profile.objects.filter(user=request.user, user__is_active=True).exists():
        response = Response({'code': 'unauthorized'}, status=403)
    else:
        try:
            response = Response(sticker_payload(profile_relationship(request.user, user_id), supports_everyday(request)))
        except ChatError as error:
            response = Response({'code': error.code}, status=404 if error.code == 'not_found' else 400)
    response['Cache-Control'] = 'private, no-store'
    return response


@api_view(['GET'])
def config(request):
    # Live transport bootstrap. Read-only snapshots can work without the broker.
    missing = []
    if not settings.REDIS_URL:
        missing.append('redis')
    if not isinstance(request._request, ASGIRequest):
        missing.append('asgi')
    if missing:
        response = Response({'code': 'messenger_setup_required', 'missing': missing}, status=503)
    else:
        try:
            # A URL being present does not prove that the broker is reachable.
            caches['messenger'].get('messenger:broker-epoch')
        except Exception as error:
            logger.warning('Messenger broker connectivity check failed (%s)', type(error).__name__)
            response = Response({'code': 'messenger_broker_unavailable'}, status=503)
        else:
            response = Response({'websocketUrl': settings.MESSENGER_WEBSOCKET_URL, 'stickers': STICKERS})
    response['Cache-Control'] = 'no-store'
    return response
