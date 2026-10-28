"""The owner console has no anonymous login page or application navigation."""
from django.http import HttpResponseNotFound
from django.conf import settings
from django.utils import translation
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from .authentication import AccountAuthentication
from .models import GoogleIdentity, Profile

CONSOLE_PATH = '/api/auth/owner-console/'


def owner_email(user):
    return bool(user and user.email.strip().casefold() in settings.OWNER_CONSOLE_EMAILS)


def verified_owner(user):
    return bool(owner_email(user) and user.is_active and Profile.objects.filter(user=user).exists()
                and GoogleIdentity.objects.filter(user=user).exists())


class OwnerConsoleMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path != CONSOLE_PATH.rstrip('/') and not request.path.startswith(CONSOLE_PATH):
            return self.get_response(request)
        try:
            raw = request.COOKIES.get('anordesk_refresh', '')
            if not raw or len(raw) > 4096:
                raise TokenError('Unavailable')
            token = RefreshToken(raw)
            if token.get('provider') != 'google':
                raise TokenError('Google verification required')
            user = AccountAuthentication().get_user(token)
            if not verified_owner(user):
                raise TokenError('Unavailable')
            # Admin permissions exist only on this verified console request.
            # Removing the environment allowlist revokes access without leaving
            # permanent superuser privileges on the learner's account.
            user.is_staff = user.is_superuser = True
            request.user = user
        except (AuthenticationFailed, InvalidToken, TokenError):
            response = HttpResponseNotFound('Not Found')
        else:
            with translation.override('uz'):
                response = self.get_response(request)
        response['Cache-Control'] = 'private, no-store'
        response['X-Robots-Tag'] = 'noindex, nofollow, nosnippet'
        response['Referrer-Policy'] = 'no-referrer'
        return response
