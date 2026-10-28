from django.conf import settings
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from .models import Profile
from .devices import session_active
from .auth_policy import password_allowed
from .account_email import quarantined


class AccountAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if not Profile.objects.filter(user=user, user__is_active=True).exists() or quarantined(user):
            raise AuthenticationFailed('This account is unavailable.')
        if validated_token.get('provider') != 'google' and not password_allowed(user):
            raise AuthenticationFailed('Please sign in with Google.')
        if settings.GOOGLE_AUTH_ONLY:
            if validated_token.get('provider') != 'google' or not hasattr(user, 'google_identity'):
                raise AuthenticationFailed('Please sign in with Google.')
        if not session_active(user.pk, validated_token.get('sid'), touch=True):
            raise AuthenticationFailed('Please sign in again.')
        return user
