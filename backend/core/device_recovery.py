"""Explicit owner recovery after verified Google login, without a third slot.

The short-lived HttpOnly proof is bound to the exact two immutable device IDs.
Under the same user-row lock as enrollment, replacing those IDs consumes it:
replay and concurrent confirmation cannot revoke the newly enrolled device.
"""
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import signing
from django.db import transaction
from django.http import HttpResponseRedirect
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .devices import DeviceError, revoke_device
from .models import AccountDevice, GoogleIdentity, Profile
from .views import AuthBootstrapThrottle, AuthThrottle, require_csrf, session_response
from .workspace_schema import LEGACY_REFRESH_COOKIE
from .account_email import quarantined

COOKIE = 'anordesk_device_recovery'
PATH = '/api/auth/devices/recovery/'
LIFETIME = 600
HEADERS = {'Cache-Control': 'private, no-store'}


def _ids(rows):
    return sorted(str(row.pk) for row in rows)


def begin(identity, in_app=False):
    # Only called after OIDC signature, nonce, state and identity verification.
    with transaction.atomic():
        get_user_model().objects.select_for_update().get(pk=identity.user_id)
        rows = list(AccountDevice.objects.filter(user_id=identity.user_id, revoked_at__isnull=True))
        if len(rows) != 2:
            raise DeviceError('device_recovery_changed', 409)
        proof = signing.dumps({'identity': identity.pk, 'devices': _ids(rows)}, salt=COOKIE)
    response = HttpResponseRedirect(f'{settings.GOOGLE_FRONTEND_URL}/auth?google=recovery{"&app=1" if in_app else ""}')
    response.set_cookie(COOKIE, proof, max_age=LIFETIME, httponly=True, secure=settings.SESSION_COOKIE_SECURE,
                        samesite='Lax', path=PATH)
    # A previous account's cookie must not restore it over this explicit sign-in.
    for name in ('anordesk_refresh', LEGACY_REFRESH_COOKIE):
        response.delete_cookie(name, path='/api/auth/', samesite=settings.SESSION_COOKIE_SAMESITE)
    response['Cache-Control'] = 'private, no-store'
    return response


def _pending(request):
    try:
        proof = signing.loads(request.COOKIES.get(COOKIE, ''), salt=COOKIE, max_age=LIFETIME)
        if not isinstance(proof, dict) or not isinstance(proof.get('devices'), list) or len(proof['devices']) != 2:
            raise ValueError('Invalid recovery proof')
        identity = GoogleIdentity.objects.select_related('user').get(pk=proof['identity'], user__is_active=True)
        if not Profile.objects.filter(user_id=identity.user_id).exists() or quarantined(identity.user):
            raise ValueError('Unavailable account')
        return identity, proof['devices']
    except (signing.BadSignature, KeyError, TypeError, ValueError, GoogleIdentity.DoesNotExist):
        raise DeviceError('device_recovery_expired', 401) from None


def _rows(user_id, expected):
    rows = list(AccountDevice.objects.filter(user_id=user_id, revoked_at__isnull=True))
    if _ids(rows) != expected:
        raise DeviceError('device_recovery_changed', 409)
    return rows


def _clear(response):
    response.delete_cookie(COOKIE, path=PATH, samesite='Lax')
    response['Cache-Control'] = 'private, no-store'
    return response


@api_view(['GET', 'DELETE'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([AuthBootstrapThrottle])
@require_csrf
def pending(request):
    if request.method == 'DELETE':
        return _clear(Response(status=204))
    identity, expected = _pending(request)
    rows = _rows(identity.user_id, expected)
    return Response({'email': identity.user.email, 'devices': [
        {'name': row.name, 'isPrimary': row.is_primary} for row in rows]}, headers=HEADERS)


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
@require_csrf
def confirm(request):
    identity, _ = _pending(request)
    if not isinstance(request.data, dict) or request.data.get('confirm') is not True:
        return Response({'detail': 'Explicit confirmation is required.'}, status=400, headers=HEADERS)
    with transaction.atomic():
        user = get_user_model().objects.select_for_update().get(pk=identity.user_id)
        # Recheck after acquiring the enrollment lock. A simultaneous confirm,
        # logout, removal, or account deactivation must invalidate this proof.
        current, current_ids = _pending(request)
        if current.user_id != user.pk:
            raise DeviceError('device_recovery_expired', 401)
        rows = _rows(user.pk, current_ids)
        for device in rows:
            revoke_device(device)
        response = session_response(user, provider='google', request=request)
    return _clear(response)
