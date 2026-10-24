from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from .devices import change_device, device_list
from .views import require_csrf


class DeviceThrottle(UserRateThrottle):
    scope = 'account_devices'
    rate = '30/min'


@api_view(['GET'])
@throttle_classes([DeviceThrottle])
def devices(request):
    return Response(device_list(request.user, request.auth.get('sid') if request.auth else None), headers={'Cache-Control': 'private, no-store'})


@api_view(['DELETE'])
@throttle_classes([DeviceThrottle])
@require_csrf
def remove(request, device_id):
    return Response(change_device(request.user, request.auth.get('sid') if request.auth else None, device_id), headers={'Cache-Control': 'private, no-store'})


@api_view(['POST'])
@throttle_classes([DeviceThrottle])
@require_csrf
def primary(request, device_id):
    return Response(change_device(request.user, request.auth.get('sid') if request.auth else None, device_id, primary=True), headers={'Cache-Control': 'private, no-store'})
