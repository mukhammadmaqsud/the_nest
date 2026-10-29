from django.conf import settings
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.authentication import BaseAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication
from .models import Profile
from .devices import session_active
from .auth_policy import password_allowed, TeacherModePaused
from .account_email import quarantined


class PublicEntryAuthentication(BaseAuthentication):
    """Ignore unrelated bearer headers on sign-in; retain API 401 semantics."""
    def authenticate(self, request):
        return None

    def authenticate_header(self, request):
        return 'Bearer realm="api"'


class AccountAuthentication(JWTAuthentication):
    allow_paused_owner = False

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        role = Profile.objects.filter(user=user, user__is_active=True).values_list('role', flat=True).first()
        if not role or quarantined(user):
            raise AuthenticationFailed('This account is unavailable.')
        if role == 'TEACHER' and not settings.TEACHER_MODE_ENABLED:
            from .owner_access import verified_owner
            if not (self.allow_paused_owner and validated_token.get('provider') == 'google' and verified_owner(user)):
                raise TeacherModePaused()
        if validated_token.get('provider') != 'google' and not password_allowed(user):
            raise AuthenticationFailed('Please sign in with Google.')
        if settings.GOOGLE_AUTH_ONLY:
            if validated_token.get('provider') != 'google' or not hasattr(user, 'google_identity'):
                raise AuthenticationFailed('Please sign in with Google.')
        if not session_active(user.pk, validated_token.get('sid'), touch=True):
            raise AuthenticationFailed('Please sign in again.')
        return user
