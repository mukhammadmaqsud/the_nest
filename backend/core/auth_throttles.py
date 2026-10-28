"""Separate OAuth traffic from password guessing; shared NATs are expected."""
import hashlib
from django.conf import settings
from rest_framework.throttling import SimpleRateThrottle
from .account_email import canonical_email


class IpThrottle(SimpleRateThrottle):
    def get_cache_key(self, request, view):
        return self.cache_format % {'scope': self.scope, 'ident': self.get_ident(request)}


class GoogleOAuthThrottle(IpThrottle):
    scope = 'google_oauth'

    def get_rate(self):
        return settings.GOOGLE_OAUTH_RATE


class GoogleOAuthBurstThrottle(IpThrottle):
    scope = 'google_oauth_burst'

    def get_rate(self):
        return settings.GOOGLE_OAUTH_BURST_RATE


class PasswordIpThrottle(IpThrottle):
    scope = 'password_ip'
    rate = '300/hour'


class PasswordBurstThrottle(IpThrottle):
    scope = 'password_burst'
    rate = '120/min'


class PasswordAccountThrottle(SimpleRateThrottle):
    scope = 'auth'

    def get_cache_key(self, request, view):
        data = request.data if isinstance(request.data, dict) else {}
        email = canonical_email(str(data.get('email', ''))[:254])
        # Do not retain raw email addresses in cache keys, and do not let a
        # pre-existing Authorization header switch anonymous guessing quotas.
        ident = hashlib.sha256(f'{self.get_ident(request)}:{email}'.encode()).hexdigest()
        return self.cache_format % {'scope': self.scope, 'ident': ident}
