from django.conf import settings
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication


class AccountAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result and settings.GOOGLE_AUTH_ONLY:
            user, token = result
            if token.get('provider') != 'google' or not hasattr(user, 'google_identity'):
                raise AuthenticationFailed('Please sign in with Google.')
        return result
