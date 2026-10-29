import json
import logging
from django.conf import settings
from django.core.cache import caches
from django.core.handlers.asgi import ASGIRequest
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from core.request_limits import SharedUserThrottle
from core.models import Profile
from .models import STICKERS
from .services import ChatError, execute, profile_relationship, search_people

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


def read_snapshot(user, action, data):
    # Reuse the socket's membership, visibility, cursor and profile checks.
    # Only inbox/history are exposed here; there are no writes or broadcasts.
    try:
        result, _ = execute(user, action, data)
        response = Response(result)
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
    return read_snapshot(request.user, 'inbox', data)


@api_view(['GET'])
@throttle_classes([MessengerReadThrottle])
def conversation_history(request, conversation_id):
    return read_snapshot(request.user, 'history', {'conversationId': conversation_id, 'before': request.query_params.get('before')})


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
            response = Response(profile_relationship(request.user, user_id))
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
