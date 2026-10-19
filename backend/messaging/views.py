from django.conf import settings
from django.core.handlers.asgi import ASGIRequest
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from core.models import Profile
from .models import STICKERS
from .services import ChatError, search_people


class PeopleSearchThrottle(UserRateThrottle):
    scope = 'messenger_people'
    rate = '120/min'


@api_view(['GET'])
@throttle_classes([PeopleSearchThrottle])
def people(request):
    # Public-profile discovery remains available when the chat broker is down.
    # No messages, conversations or messaging actions are served over HTTP.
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
def config(request):
    # Bootstrap only: chat data and all actions travel over WebSocket.
    missing = []
    if not settings.REDIS_URL:
        missing.append('redis')
    if not isinstance(request._request, ASGIRequest):
        missing.append('asgi')
    if missing:
        response = Response({'code': 'messenger_setup_required', 'missing': missing}, status=503)
        response['Cache-Control'] = 'no-store'
        return response
    response = Response({'websocketUrl': settings.MESSENGER_WEBSOCKET_URL, 'stickers': STICKERS})
    response['Cache-Control'] = 'no-store'
    return response
