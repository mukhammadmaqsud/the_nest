"""Google OIDC login and private Drive app-data backups."""
import base64
import hashlib
import secrets
from urllib.parse import urlencode

import requests
from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import signing
from django.db import transaction, IntegrityError
from django.http import HttpResponseRedirect
from django.utils import timezone
from google.auth.transport.requests import Request
from google.auth.exceptions import GoogleAuthError
from google.oauth2 import id_token
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import GoogleIdentity, Profile, Workspace
from .views import AuthThrottle, require_csrf, session_response

DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
COOKIE = 'anordesk_google_state'


def enabled():
    return bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def cipher():
    key = hashlib.sha256(('anordesk-google-refresh:' + settings.SECRET_KEY).encode()).digest()
    return Fernet(base64.urlsafe_b64encode(key))


class TimedRequest(Request):
    def __call__(self, *args, **kwargs):
        kwargs['timeout'] = 8
        return super().__call__(*args, **kwargs)


@api_view(['GET'])
@permission_classes([AllowAny])
def config(request):
    return Response({'enabled': enabled(), 'googleOnly': settings.GOOGLE_AUTH_ONLY})


@api_view(['GET'])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
def start(request):
    if not enabled():
        return Response({'detail': 'Google sign-in is not configured.'}, status=503)
    role = request.query_params.get('role', 'STUDENT')
    if role not in Profile.Role.values:
        return Response({'detail': 'Invalid role.'}, status=400)
    state, nonce = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
    query = urlencode({
        'client_id': settings.GOOGLE_CLIENT_ID, 'redirect_uri': settings.GOOGLE_REDIRECT_URI,
        'response_type': 'code', 'scope': f'openid email profile {DRIVE_SCOPE}',
        'access_type': 'offline', 'prompt': 'consent select_account',
        'state': state, 'nonce': nonce, 'code_challenge': challenge, 'code_challenge_method': 'S256',
    })
    response = HttpResponseRedirect(f'https://accounts.google.com/o/oauth2/v2/auth?{query}')
    response.set_cookie(COOKIE, signing.dumps({'state': state, 'nonce': nonce, 'verifier': verifier, 'role': role}, salt=COOKIE),
                        max_age=600, httponly=True, secure=settings.SESSION_COOKIE_SECURE, samesite='Lax', path='/api/auth/google/')
    return response


def finish_error(reason):
    response = HttpResponseRedirect(f'{settings.GOOGLE_FRONTEND_URL}/auth?google_error={reason}')
    response.delete_cookie(COOKIE, path='/api/auth/google/', samesite='Lax')
    return response


def resolve_identity(claims, role):
    subject = claims.get('sub')
    email = str(claims.get('email', '')).strip().lower()
    if not subject or not email or claims.get('email_verified') is not True:
        raise ValueError('unverified')
    with transaction.atomic():
        identity = GoogleIdentity.objects.select_for_update().filter(subject=subject).first()
        if identity:
            if not identity.user.is_active or not Profile.objects.filter(user=identity.user).exists():
                raise ValueError('inactive')
            return identity
        user = get_user_model().objects.filter(email__iexact=email).first()
        if user:
            # Google is authoritative for Gmail and verified Workspace domains.
            # A verified third-party email alone must not claim an existing account.
            authoritative = email.endswith(('@gmail.com', '@googlemail.com')) or bool(claims.get('hd'))
            if not authoritative or GoogleIdentity.objects.filter(user=user).exists() or not user.is_active or not Profile.objects.filter(user=user).exists():
                raise ValueError('account_link')
        else:
            user = get_user_model().objects.create_user(username=f'google:{subject}', email=email)
            user.set_unusable_password()
            user.save(update_fields=['password'])
            Profile.objects.create(user=user, name=str(claims.get('name') or email.split('@')[0])[:100], nickname=f'anor-{secrets.token_hex(8)}', role=role)
        return GoogleIdentity.objects.create(user=user, subject=subject)


@api_view(['GET'])
@permission_classes([AllowAny])
@throttle_classes([AuthThrottle])
def callback(request):
    if not enabled():
        return finish_error('configuration')
    try:
        state = signing.loads(request.COOKIES.get(COOKIE, ''), salt=COOKIE, max_age=600)
        if not secrets.compare_digest(str(state['state']), request.query_params.get('state', '')):
            raise ValueError('state')
        if request.query_params.get('error') or not request.query_params.get('code'):
            return finish_error('cancelled')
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
        if DRIVE_SCOPE in tokens.get('scope', '').split() and tokens.get('refresh_token'):
            identity.encrypted_refresh_token = cipher().encrypt(tokens['refresh_token'].encode()).decode()
            identity.save(update_fields=['encrypted_refresh_token'])
        session = session_response(identity.user, provider='google')
        response = HttpResponseRedirect(f'{settings.GOOGLE_FRONTEND_URL}/auth?google=success')
        response.cookies.update(session.cookies)
        response.delete_cookie(COOKIE, path='/api/auth/google/', samesite='Lax')
        return response
    except (ValueError, KeyError, signing.BadSignature, requests.RequestException, GoogleAuthError, IntegrityError):
        return finish_error('verification')


@api_view(['GET'])
def drive_status(request):
    identity = GoogleIdentity.objects.filter(user=request.user).first()
    return Response({
        'enabled': enabled(),
        'connected': bool(identity and identity.encrypted_refresh_token),
        'revision': identity.drive_revision if identity else None,
        'backedUpAt': identity.drive_backed_up_at.isoformat() if identity and identity.drive_backed_up_at else None,
    })


@api_view(['POST'])
@require_csrf
def drive_backup(request):
    # Serialize backups for one account so an older snapshot cannot replace a newer one.
    with transaction.atomic():
        identity = GoogleIdentity.objects.select_for_update().filter(user=request.user).first()
        if not identity or not identity.encrypted_refresh_token:
            return Response({'detail': 'Connect Google Drive first.'}, status=409)
        workspace = Workspace.objects.get(user=request.user)
        if identity.drive_revision == workspace.revision:
            return Response({'revision': identity.drive_revision, 'backedUpAt': identity.drive_backed_up_at.isoformat()})
        try:
            refresh_token = cipher().decrypt(identity.encrypted_refresh_token.encode()).decode()
            token_response = requests.post('https://oauth2.googleapis.com/token', data={
                'client_id': settings.GOOGLE_CLIENT_ID, 'client_secret': settings.GOOGLE_CLIENT_SECRET,
                'grant_type': 'refresh_token', 'refresh_token': refresh_token,
            }, timeout=5)
            if token_response.status_code == 400 and token_response.json().get('error') == 'invalid_grant':
                identity.encrypted_refresh_token = ''
                identity.save(update_fields=['encrypted_refresh_token'])
                return Response({'detail': 'Reconnect Google Drive.'}, status=409)
            token_response.raise_for_status()
            headers = {'Authorization': f"Bearer {token_response.json()['access_token']}"}
            if not identity.drive_file_id:
                listing = requests.get('https://www.googleapis.com/drive/v3/files', headers=headers, params={
                    'spaces': 'appDataFolder', 'q': "name = 'anordesk-workspace.json' and trashed = false", 'fields': 'files(id)', 'pageSize': 1,
                }, timeout=5)
                listing.raise_for_status()
                files = listing.json().get('files', [])
                if files:
                    identity.drive_file_id = files[0]['id']
                else:
                    created = requests.post('https://www.googleapis.com/drive/v3/files', headers=headers,
                                            json={'name': 'anordesk-workspace.json', 'parents': ['appDataFolder']}, timeout=5)
                    created.raise_for_status()
                    identity.drive_file_id = created.json()['id']
            upload = requests.patch(f'https://www.googleapis.com/upload/drive/v3/files/{identity.drive_file_id}',
                                    params={'uploadType': 'media'}, headers={**headers, 'Content-Type': 'application/json'},
                                    json={'format': 'anordesk-workspace-v1', 'revision': workspace.revision, 'data': workspace.data}, timeout=5)
            if upload.status_code == 404:
                identity.drive_file_id = ''
                identity.drive_revision = None
                identity.save(update_fields=['drive_file_id', 'drive_revision'])
                return Response({'detail': 'Backup file was removed. Retry backup.'}, status=503)
            upload.raise_for_status()
            identity.drive_revision = workspace.revision
            identity.drive_backed_up_at = timezone.now()
            identity.save(update_fields=['drive_file_id', 'drive_revision', 'drive_backed_up_at'])
            return Response({'revision': identity.drive_revision, 'backedUpAt': identity.drive_backed_up_at.isoformat()})
        except (requests.RequestException, InvalidToken, KeyError, ValueError):
            return Response({'detail': 'Google Drive backup is unavailable. Your server data is safe.'}, status=503)
