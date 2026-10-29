"""Google OIDC sign-in using PKCE, signed state and verified ID tokens."""
import base64
import hashlib
import secrets
from functools import wraps
from urllib.parse import urlencode

import requests
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import signing
from django.db import transaction, IntegrityError
from django.http import HttpResponseRedirect
from google.auth.transport.requests import Request
from google.auth.exceptions import GoogleAuthError
from google.oauth2 import id_token
from rest_framework.decorators import api_view, permission_classes, throttle_classes, authentication_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .devices import DeviceError
from .models import GoogleIdentity, PasswordResetGrant, Profile
from .devices import revoke_account_sessions
from django.utils import timezone
from .views import AuthBootstrapThrottle, session_response
from .auth_throttles import GoogleOAuthThrottle, GoogleOAuthBurstThrottle
from .request_limits import work_slot, consume
from .account_email import canonical_email, mailbox_accounts, mailbox_reserved, quarantined
from .auth_policy import teacher_paused, TeacherModePaused

COOKIE = 'anordesk_google_state'


def enabled():
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


class TimedRequest(Request):
    def __call__(self, *args, **kwargs):
        kwargs['timeout'] = 8
        return super().__call__(*args, **kwargs)


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([AuthBootstrapThrottle])
def config(request):
    response = Response({'enabled': enabled(), 'googleOnly': settings.GOOGLE_AUTH_ONLY,
                         'teacherRegistrationOpen': settings.TEACHER_MODE_ENABLED and settings.TEACHER_REGISTRATION_OPEN,
                         'teacherModeEnabled': settings.TEACHER_MODE_ENABLED})
    response['Cache-Control'] = 'no-store'
    return response


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([GoogleOAuthThrottle, GoogleOAuthBurstThrottle])
def start(request):
    if not enabled():
        return Response({'detail': 'Google sign-in is not configured.'}, status=503)
    role = request.query_params.get('role', 'STUDENT')
    if role not in Profile.Role.values:
        return Response({'detail': 'Invalid role.'}, status=400)
    in_app = request.query_params.get('app') == '1'
    if role == Profile.Role.TEACHER and not (settings.TEACHER_MODE_ENABLED and settings.TEACHER_REGISTRATION_OPEN):
        return finish_error('teacher_registration_closed', in_app)
    state, nonce = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
    query = urlencode({
        'client_id': settings.GOOGLE_CLIENT_ID, 'redirect_uri': settings.GOOGLE_REDIRECT_URI,
        'response_type': 'code', 'scope': 'openid email profile',
        'prompt': 'select_account',
        'state': state, 'nonce': nonce, 'code_challenge': challenge, 'code_challenge_method': 'S256',
    })
    response = HttpResponseRedirect(f'https://accounts.google.com/o/oauth2/v2/auth?{query}')
    response.set_cookie(COOKIE, signing.dumps({'state': state, 'nonce': nonce, 'verifier': verifier, 'role': role, 'app': in_app}, salt=COOKIE),
                        max_age=600, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite='Lax', path='/api/auth/google/')
    return response


def finish_error(reason, in_app=False):
    response = HttpResponseRedirect(f'{settings.GOOGLE_FRONTEND_URL}/auth?google_error={reason}{"&app=1" if in_app else ""}')
    response.delete_cookie(COOKIE, path='/api/auth/google/', samesite='Lax')
    return response


class TeacherRegistrationClosed(ValueError):
    pass


class EmailConflict(ValueError):
    pass


def resolve_identity(claims, role):
    # The database index arbitrates password/OAuth and parallel OAuth creates.
    # Retry after a losing insert rolls back, then resolve the winning identity.
    for attempt in range(2):
        try:
            return _resolve_identity(claims, role)
        except IntegrityError:
            if attempt:
                raise


def _resolve_identity(claims, role):
    subject = claims.get('sub')
    email = canonical_email(str(claims.get('email', '')))
    if not subject or not email or claims.get('email_verified') is not True:
        raise ValueError('unverified')
    with transaction.atomic():
        identity = GoogleIdentity.objects.select_for_update().filter(subject=subject).first()
        if identity:
            if not identity.user.is_active or not Profile.objects.filter(user=identity.user).exists() or quarantined(identity.user):
                raise ValueError('inactive')
            # Subject is the credential. An email change must not silently bind
            # another account or leave a second account for the current mailbox.
            if canonical_email(identity.user.email) != email:
                raise EmailConflict()
            check_teacher_access(identity.user)
            return identity
        matches = list(mailbox_accounts(email)[:2])
        if len(matches) > 1:
            raise ValueError('account_link')
        user = matches[0] if matches else None
        if user:
            user = get_user_model().objects.select_for_update().get(pk=user.pk)
            check_teacher_access(user)
            linked = GoogleIdentity.objects.filter(user=user).first()
            if linked and linked.subject == subject and user.is_active and Profile.objects.filter(user=user).exists() and not quarantined(user):
                return linked
            # Google is authoritative for Gmail and verified Workspace domains.
            # A verified third-party email alone must not claim an existing account.
            authoritative = email.endswith(('@gmail.com', '@googlemail.com')) or bool(claims.get('hd'))
            if not authoritative or GoogleIdentity.objects.filter(user=user).exists() or not user.is_active or not Profile.objects.filter(user=user).exists():
                raise ValueError('account_link')
            user.set_unusable_password()
            user.save(update_fields=['password'])
            revoke_account_sessions(user)
            PasswordResetGrant.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
        else:
            if mailbox_reserved(email):
                raise EmailConflict()
            # Re-check at callback time: a flow may have started before the freeze.
            if role == Profile.Role.TEACHER and not (settings.TEACHER_MODE_ENABLED and settings.TEACHER_REGISTRATION_OPEN):
                raise TeacherRegistrationClosed()
            user = get_user_model().objects.create_user(username=f'google:{subject}', email=email)
            user.set_unusable_password()
            user.save(update_fields=['password'])
            Profile.objects.create(user=user, name=str(claims.get('name') or email.split('@')[0])[:100], nickname=f'anor-{secrets.token_hex(8)}', role=role)
        return GoogleIdentity.objects.create(user=user, subject=subject)


def check_teacher_access(user):
    from .owner_access import verified_owner
    if teacher_paused(user) and not verified_owner(user):
        raise TeacherModePaused()


def limit_google_work(view):
    @wraps(view)
    def guarded(request):
        with work_slot('google-workers', settings.GOOGLE_MAX_CONCURRENT) as acquired:
            if not acquired:
                try:
                    in_app = signing.loads(request.COOKIES.get(COOKIE, ''), salt=COOKIE, max_age=600).get('app') is True
                except (ValueError, signing.BadSignature):
                    in_app = False
                response = finish_error('busy', in_app)
                response['Cache-Control'] = 'no-store'
                return response
            return view(request)
    return guarded


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([GoogleOAuthThrottle, GoogleOAuthBurstThrottle])
@limit_google_work
def callback(request):
    in_app = False
    if not enabled():
        return finish_error('configuration')
    try:
        state = signing.loads(request.COOKIES.get(COOKIE, ''), salt=COOKIE, max_age=600)
        if not secrets.compare_digest(str(state['state']), request.query_params.get('state', '')):
            raise ValueError('state')
        in_app = state.get('app') is True
        if request.query_params.get('error') or not request.query_params.get('code'):
            return finish_error('cancelled', in_app)
        if settings.REQUEST_LIMITS_ENABLED and consume([(f'google-state:{state["state"]}', 1, 600)]):
            raise ValueError('state_reused')
        tokens_response = requests.post('https://oauth2.googleapis.com/token', data={
            'code': request.query_params['code'], 'client_id': settings.GOOGLE_CLIENT_ID,
            'client_secret': settings.GOOGLE_CLIENT_SECRET, 'redirect_uri': settings.GOOGLE_REDIRECT_URI,
            'grant_type': 'authorization_code', 'code_verifier': state['verifier'],
        }, timeout=8)
        tokens_response.raise_for_status()
        tokens = tokens_response.json()
        claims = id_token.verify_oauth2_token(tokens['id_token'], TimedRequest(), settings.GOOGLE_CLIENT_ID, clock_skew_in_seconds=30)
        if not secrets.compare_digest(str(claims.get('nonce', '')), str(state['nonce'])):
            raise ValueError('nonce')
        identity = resolve_identity(claims, state['role'])
        try:
            session = session_response(identity.user, provider='google', request=request)
        except DeviceError as error:
            if error.status_code != 409 or error.detail.get('code') != 'device_limit':
                raise
            from .device_recovery import begin
            response = begin(identity, in_app)
            response.delete_cookie(COOKIE, path='/api/auth/google/', samesite='Lax')
            return response
        response = HttpResponseRedirect(f'{settings.GOOGLE_FRONTEND_URL}/auth?google=success{"&app=1" if in_app else ""}')
        response.cookies.update(session.cookies)
        response.delete_cookie(COOKIE, path='/api/auth/google/', samesite='Lax')
        return response
    except EmailConflict:
        return finish_error('email_conflict', in_app)
    except TeacherRegistrationClosed:
        return finish_error('teacher_registration_closed', in_app)
    except TeacherModePaused:
        return finish_error('teacher_mode_paused', in_app)
    except DeviceError as error:
        return finish_error('device_limit' if error.status_code == 409 else 'verification', in_app)
    except (ValueError, KeyError, signing.BadSignature, requests.RequestException, GoogleAuthError, IntegrityError):
        return finish_error('verification', in_app)
