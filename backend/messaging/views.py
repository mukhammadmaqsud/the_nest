from django.conf import settings
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import STICKERS


@api_view(['GET'])
def config(request):
    # Bootstrap only: chat data and all actions travel over WebSocket.
    if not settings.REDIS_URL:
        return Response({'code': 'messenger_unavailable'}, status=503)
    response = Response({'websocketUrl': settings.MESSENGER_WEBSOCKET_URL, 'stickers': STICKERS})
    response['Cache-Control'] = 'no-store'
    return response
