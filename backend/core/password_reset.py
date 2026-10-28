"""Owner-issued, short-lived password recovery for password accounts only."""
import hashlib
import re
import secrets
from datetime import timedelta
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.views.decorators.cache import never_cache
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.exceptions import APIException
from .auth_policy import password_allowed
from .devices import revoke_device
from .models import AccountDevice, PasswordResetGrant, Profile
from .views import AuthBootstrapThrottle, AuthThrottle, require_csrf
from .owner_access import owner_email, verified_owner

COOKIE = 'anordesk_password_reset'
PATH = '/api/auth/password-reset/'
LIFETIME = timedelta(minutes=15)


class ResetError(APIException):
    status_code = 400
    default_code = 'password_reset_invalid'

    def __init__(self):
        super().__init__({'code': self.default_code, 'detail': 'Password recovery is missing, expired or already used.'})


def token_hash(value):
    if not isinstance(value, str) or not re.fullmatch(r'[A-Za-z0-9_-]{43}', value):
        raise ResetError()
    return hashlib.sha256(f'password-reset-v1:{value}'.encode()).hexdigest()


def password_fingerprint(user):
    return hashlib.sha256(f'{user.password}\0{user.email.casefold()}'.encode()).hexdigest()


def issue_reset(owner, user, reason):
    if not verified_owner(owner):
        raise PermissionError('Owner access required')
    if not isinstance(reason, str) or not 10 <= len(reason.strip()) <= 500:
        raise ValueError('A verification reason is required.')
    with transaction.atomic():
        user = get_user_model().objects.select_for_update().get(pk=user.pk)
        if settings.GOOGLE_AUTH_ONLY or owner_email(user) or user.is_staff or user.is_superuser or not user.is_active or not Profile.objects.filter(user=user).exists() or not password_allowed(user):
            raise ValueError('This account cannot use password recovery.')
        PasswordResetGrant.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
        raw = secrets.token_urlsafe(32)
        grant = PasswordResetGrant.objects.create(user=user, issued_by=owner, reason=reason,
            token_hash=token_hash(raw), password_fingerprint=password_fingerprint(user), expires_at=timezone.now() + LIFETIME)
    # A fragment is not sent in HTTP URLs or Referrer headers. The reset page
    # immediately exchanges it for an HttpOnly scoped cookie and removes it.
    return grant, f'{settings.GOOGLE_FRONTEND_URL}/auth/reset#{raw}'


def pending_grant(raw):
    if settings.GOOGLE_AUTH_ONLY:
        raise ResetError()
    grant = PasswordResetGrant.objects.select_related('user', 'issued_by').filter(token_hash=token_hash(raw),
        used_at__isnull=True, expires_at__gt=timezone.now(), user__is_active=True,
        user__is_staff=False, user__is_superuser=False).first()
    if not grant or owner_email(grant.user) or not verified_owner(grant.issued_by) or not Profile.objects.filter(user=grant.user).exists() or not password_allowed(grant.user) or not secrets.compare_digest(grant.password_fingerprint, password_fingerprint(grant.user)):
        raise ResetError()
    return grant


@never_cache
@api_view(['GET', 'POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([AuthBootstrapThrottle])
@require_csrf
def pending(request):
    data = request.data if request.method == 'POST' and isinstance(request.data, dict) else {}
    raw = data.get('token') if request.method == 'POST' else request.COOKIES.get(COOKIE)
    grant = pending_grant(raw)
    response = Response({'nickname': grant.user.profile.nickname}, headers={'Cache-Control': 'private, no-store'})
    if request.method == 'POST':
        response.set_cookie(COOKIE, raw, max_age=max(0, int((grant.expires_at-timezone.now()).total_seconds())),
            path=PATH, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite='Lax')
    return response


@never_cache
@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
@require_csrf
def confirm(request):
    grant = pending_grant(request.COOKIES.get(COOKIE))
    data = request.data if isinstance(request.data, dict) else {}
    password = data.get('password')
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        return Response({'code': 'password_reset_password', 'detail': 'Use a valid password.'}, status=400)
    with transaction.atomic():
        user = get_user_model().objects.select_for_update().get(pk=grant.user_id)
        grant = PasswordResetGrant.objects.select_for_update().get(pk=grant.pk)
        # Recheck after locks: concurrent use, account changes and Google linking
        # must never reactivate a reset or replace another newly chosen password.
        pending_grant(request.COOKIES.get(COOKIE))
        try:
            validate_password(password, user)
        except ValidationError:
            return Response({'code': 'password_reset_password', 'detail': 'Use a stronger password.'}, status=400)
        user.set_password(password)
        user.save(update_fields=['password'])
        PasswordResetGrant.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
        for device in AccountDevice.objects.filter(user=user, revoked_at__isnull=True):
            revoke_device(device)
        LogEntry.objects.log_actions(user_id=grant.issued_by_id,
            queryset=get_user_model().objects.filter(pk=user.pk), action_flag=CHANGE,
            change_message=f'Foydalanuvchi bir martalik ruxsat #{grant.pk} orqali parolini yangiladi. Eski sessiyalar tugatildi.')
    response = Response(status=204, headers={'Cache-Control': 'private, no-store'})
    response.delete_cookie(COOKIE, path=PATH, samesite='Lax')
    return response
