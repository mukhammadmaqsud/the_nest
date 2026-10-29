from unittest.mock import patch

from django.test import SimpleTestCase, override_settings
from django.core.cache import caches
from .request_limits import consume


@override_settings(REQUEST_LIMITS_ENABLED=True, DEBUG=False, SECURE_SSL_REDIRECT=True)
class HealthCheckTests(SimpleTestCase):
    # SimpleTestCase forbids database queries, including accidental auth lookups.
    def test_liveness_ignores_credentials_and_does_not_touch_rate_limit_storage(self):
        self.client.cookies['sessionid'] = 'invalid-session'
        self.client.cookies['anordesk_refresh'] = 'invalid-refresh'
        with patch('core.request_limits.consume', side_effect=ConnectionError('cache unavailable')) as ingress, \
             patch('core.views.consume', side_effect=ConnectionError('cache unavailable')) as bootstrap, \
             patch('core.authentication.AccountAuthentication.authenticate', side_effect=AssertionError('auth must not run')):
            response = self.client.get('/healthz/', secure=True, HTTP_AUTHORIZATION='Bearer invalid')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'status': 'ok'})
        self.assertEqual(response['Cache-Control'], 'no-store')
        self.assertFalse(response.cookies)
        ingress.assert_not_called()
        bootstrap.assert_not_called()

    def test_exhausted_api_quota_does_not_make_health_probe_fail(self):
        with patch('core.request_limits.consume', return_value=60):
            response = self.client.get('/api/auth/csrf/', secure=True)
            self.assertEqual(response.status_code, 429)
            self.assertEqual(response['Retry-After'], '60')
            for method in (self.client.get, self.client.head):
                self.assertEqual(method('/healthz/', secure=True).status_code, 200)

    def test_health_endpoint_accepts_only_safe_methods(self):
        self.assertEqual(self.client.post('/healthz/', secure=True).status_code, 405)

    @override_settings(REQUEST_LIMIT_TRUSTED_PROXY_HOPS=0, CACHES={
        'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'real-health-quota'},
    })
    def test_actual_atomic_counters_can_block_legacy_probe_but_not_healthz(self):
        caches['default'].clear()
        self.addCleanup(caches['default'].clear)
        with patch('core.request_limits.time.time', return_value=1700000000):
            for _ in range(600):
                consume([('csrf:127.0.0.1', 600, 60)])
            response = self.client.get('/api/auth/csrf/', secure=True)
            self.assertEqual(response.status_code, 429)
            self.assertGreater(int(response['Retry-After']), 0)
            self.assertEqual(self.client.get('/healthz/', secure=True).status_code, 200)
            for _ in range(600):
                consume([('ingress-burst:127.0.0.1', 600, 10)])
            self.assertEqual(self.client.get('/api/auth/csrf/', secure=True).status_code, 429)
            self.assertEqual(self.client.head('/healthz/', secure=True).status_code, 200)
