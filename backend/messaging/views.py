from django.conf import settings
from django.core.handlers.asgi import ASGIRequest
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import STICKERS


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
