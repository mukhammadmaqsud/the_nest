from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
import os
import logging
from types import SimpleNamespace
from pathlib import Path
import subprocess
import sys
from unittest.mock import Mock, patch
from uuid import uuid4

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import caches
from django.core.cache.backends.redis import RedisCache
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from . import request_limits as limits
from .models import Profile
from .log_filters import ExpectedTrafficRejection


class AtomicBudgetTests(SimpleTestCase):
    def setUp(self):
        self.cache = caches['default']
        self.cache.clear()
        self.addCleanup(self.cache.clear)
        limits._offline_until.clear()
        limits._fallback.clear()

    def test_parallel_requests_do_not_exceed_one_atomic_budget(self):
        with ThreadPoolExecutor(max_workers=20) as pool:
            waits = list(pool.map(lambda _: limits.consume([('parallel', 7, 60)]), range(40)))
        self.assertEqual(waits.count(0), 7)
        self.assertTrue(all(wait >= 1 for wait in waits if wait))

    def test_expected_rejections_do_not_hide_real_server_errors(self):
        filter = ExpectedTrafficRejection()
        record = logging.LogRecord('django.request', logging.ERROR, __file__, 0, 'request', (), None)
        for status in (429, 413, 414):
            record.status_code = status
            self.assertFalse(filter.filter(record))
        record.status_code = 503
        self.assertTrue(filter.filter(record), 'real service failures must still be logged')
        record.request = SimpleNamespace(_rate_busy=True)
        self.assertFalse(filter.filter(record))
        record.status_code = 500
        self.assertTrue(filter.filter(record))

    def test_refusal_does_not_consume_another_budget_and_expires_at_next_window(self):
        with patch('core.request_limits.time.time', return_value=1200.5):
            self.assertEqual(limits.consume([('a', 1, 10), ('b', 2, 10)]), 0)
            self.assertGreater(limits.consume([('a', 1, 10), ('b', 2, 10)]), 0)
            self.assertEqual(limits.consume([('b', 2, 10)]), 0)
        with patch('core.request_limits.time.time', return_value=1210.5):
            self.assertEqual(limits.consume([('a', 1, 10)]), 0)

    @override_settings(REQUEST_LIMIT_TRUSTED_PROXY_HOPS=1)
    def test_only_known_proxy_suffix_is_used_and_ipv6_rotation_shares_a_network(self):
        for injected in ['198.51.100.5', '192.0.2.1, 203.0.113.2']:
            self.assertEqual(limits.client_ip({'REMOTE_ADDR': '10.1.0.2', 'HTTP_X_FORWARDED_FOR': injected+', 203.0.113.90'}), '203.0.113.90')
        self.assertEqual(limits.client_ip({'HTTP_X_FORWARDED_FOR': '2001:db8:1::1'}),
                         limits.client_ip({'HTTP_X_FORWARDED_FOR': '2001:db8:1::ffff'}))
        with override_settings(REQUEST_LIMIT_TRUSTED_PROXY_HOPS=0):
            self.assertEqual(limits.client_ip({'REMOTE_ADDR': '192.0.2.7', 'HTTP_X_FORWARDED_FOR': '203.0.113.2'}), '192.0.2.7')

    @override_settings(REQUEST_LIMITS_ENABLED=True, PASSWORD_MAX_CONCURRENT=2)
    def test_password_slots_are_released_after_success_and_failure(self):
        with ExitStack() as stack:
            self.assertTrue(stack.enter_context(limits.password_slot()))
            self.assertTrue(stack.enter_context(limits.password_slot()))
            self.assertFalse(stack.enter_context(limits.password_slot()))
        try:
            with limits.password_slot() as acquired:
                self.assertTrue(acquired)
                raise ValueError('synthetic failure')
        except ValueError:
            pass
        with limits.password_slot() as acquired:
            self.assertTrue(acquired)


@override_settings(REQUEST_LIMITS_ENABLED=True)
class SigninCapacityFallbackTests(SimpleTestCase):
    def setUp(self):
        self.cache = RedisCache('redis://127.0.0.1:1/0', {'KEY_PREFIX': 'isolated-capacity-test'})
        limits._leases.clear()
        limits._offline_until.clear()
        self.addCleanup(limits._leases.clear)
        self.addCleanup(limits._offline_until.clear)

    def test_google_outage_fallback_is_bounded_and_released_even_after_errors(self):
        with patch('core.request_limits.caches', {'default': self.cache}), \
             patch.object(self.cache._cache, 'get_client', side_effect=ConnectionError('private Redis error')) as connect:
            with self.assertLogs('core.request_limits', level='WARNING') as logged, ExitStack() as stack:
                self.assertTrue(stack.enter_context(limits.work_slot('google-workers', 8, local_fallback=2)))
                self.assertTrue(stack.enter_context(limits.work_slot('google-workers', 8, local_fallback=2)))
                self.assertFalse(stack.enter_context(limits.work_slot('google-workers', 8, local_fallback=2)))
                with limits.password_slot() as acquired:
                    self.assertFalse(acquired, 'password hashing keeps its fail-closed policy')
            connect.assert_called_once()
            self.assertNotIn('private Redis error', ''.join(logged.output))
            with self.assertRaisesRegex(ValueError, 'provider failed'):
                with limits.work_slot('google-workers', 8, local_fallback=2) as acquired:
                    self.assertTrue(acquired)
                    raise ValueError('provider failed')
            self.assertEqual(limits._leases, {})
            with limits.work_slot('google-workers', 1, local_fallback=2) as first:
                self.assertTrue(first)
                with limits.work_slot('google-workers', 1, local_fallback=2) as second:
                    self.assertFalse(second, 'fallback also respects a lower configured capacity')

    def test_full_shared_pool_never_uses_the_outage_fallback(self):
        client = Mock()
        client.eval.return_value = 0
        with patch('core.request_limits.caches', {'default': self.cache}), \
             patch.object(self.cache._cache, 'get_client', return_value=client):
            with limits.work_slot('google-workers', 8, local_fallback=2) as acquired:
                self.assertFalse(acquired)
            self.assertEqual(limits._leases, {})
            client.zrem.assert_not_called()


class RedisBudgetTests(SimpleTestCase):
    def setUp(self):
        if not settings.REDIS_URL:
            self.skipTest('Redis not configured')
        self.prefix = 'request-limit-test-'+uuid4().hex
        self.redis_config = {'BACKEND': 'django.core.cache.backends.redis.RedisCache', 'LOCATION': settings.REDIS_URL,
                             'KEY_PREFIX': self.prefix, 'OPTIONS': {'socket_connect_timeout': 1, 'socket_timeout': 1}}
        self.override = override_settings(CACHES={**settings.CACHES, 'limits_test': self.redis_config})
        self.override.enable()
        self.addCleanup(self.override.disable)
        self.cache = caches['limits_test']
        self.client = self.cache._cache.get_client(write=True)
        def clean():
            keys = list(self.client.scan_iter(match=self.prefix+':*'))
            if keys:
                self.client.delete(*keys)
        self.addCleanup(clean)
        limits._offline_until.clear()
        limits._fallback.clear()

    def test_parallel_redis_requests_are_atomic_and_keys_do_not_contain_personal_data(self):
        with ThreadPoolExecutor(max_workers=20) as pool:
            waits = list(pool.map(lambda _: limits.consume([('user@example.invalid:203.0.113.8', 9, 60)], cache=self.cache), range(50)))
        self.assertEqual(waits.count(0), 9)
        keys = list(self.client.scan_iter(match=self.prefix+':*'))
        self.assertEqual(len(keys), 1)
        self.assertNotIn(b'example', keys[0]); self.assertNotIn(b'203.0.113', keys[0])
        self.assertGreater(self.client.ttl(keys[0]), 0)

    def test_another_process_cannot_reset_the_shared_budget(self):
        self.assertEqual(limits.consume([('cross-process', 1, 3600)], cache=self.cache), 0)
        script = '''
import os,django
os.environ['DJANGO_SETTINGS_MODULE']='config.settings';django.setup()
from django.conf import settings
from django.test import override_settings
from django.core.cache import caches
from core.request_limits import consume
with override_settings(CACHES={'default':{'BACKEND':'django.core.cache.backends.redis.RedisCache','LOCATION':settings.REDIS_URL,'KEY_PREFIX':os.environ['LIMIT_TEST_PREFIX']}}):
 assert consume([('cross-process',1,3600)],cache=caches['default'])>0
'''
        result = subprocess.run([sys.executable, '-c', script], cwd=Path(__file__).resolve().parents[1],
                                env={**os.environ, 'LIMIT_TEST_PREFIX': self.prefix}, capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr[-1000:])

    @override_settings(REQUEST_LIMITS_ENABLED=True, PASSWORD_MAX_CONCURRENT=2)
    def test_redis_password_leases_are_bounded_and_fail_closed_when_redis_is_unavailable(self):
        with patch('core.request_limits.caches', {'default': self.cache}):
            with ExitStack() as stack:
                self.assertTrue(stack.enter_context(limits.password_slot()))
                self.assertTrue(stack.enter_context(limits.password_slot()))
                self.assertFalse(stack.enter_context(limits.password_slot()))
            with limits.password_slot() as acquired:
                self.assertTrue(acquired)
            with patch.object(self.cache._cache, 'get_client', return_value=self.client), patch.object(self.client, 'eval', side_effect=ConnectionError('private provider error')):
                with limits.password_slot() as acquired:
                    self.assertFalse(acquired)

    def test_redis_outage_uses_bounded_local_read_fallback_without_logging_provider_data(self):
        with patch.object(self.cache._cache, 'get_client', return_value=self.client), patch.object(self.client, 'eval', side_effect=ConnectionError('secret-response')):
            with self.assertLogs('core.request_limits', level='WARNING') as captured:
                self.assertEqual(limits.consume([('fallback', 2, 60)], cache=self.cache), 0)
            self.assertNotIn('secret-response', ''.join(captured.output))
            self.assertEqual(limits.consume([('fallback', 2, 60)], cache=self.cache), 0)
            self.assertGreater(limits.consume([('fallback', 2, 60)], cache=self.cache), 0)


@override_settings(REQUEST_LIMITS_ENABLED=True, REQUEST_LIMIT_TRUSTED_PROXY_HOPS=0)
class RequestProtectionTests(TestCase):
    def setUp(self):
        caches['default'].clear()
        self.addCleanup(caches['default'].clear)
        self.client = APIClient(enforce_csrf_checks=True)
        response = self.client.get('/api/auth/csrf/')
        self.client.credentials(HTTP_X_CSRFTOKEN=response.data['csrfToken'])

    def test_busy_password_path_does_no_database_or_hash_work_and_does_not_block_google(self):
        with ExitStack() as stack:
            stack.enter_context(limits.password_slot()); stack.enter_context(limits.password_slot())
            with patch('core.views.authenticate') as hashed, self.assertNumQueries(0):
                response = self.client.post('/api/auth/login/', {'email': 'person@example.invalid', 'password': 'synthetic'}, format='json')
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response['Retry-After'], '2')
            hashed.assert_not_called()
            self.assertEqual(self.client.get('/api/auth/google/config/').status_code, 200)

    def test_oversized_password_body_and_query_are_rejected_before_authentication(self):
        with self.assertNumQueries(0):
            response = self.client.post('/api/auth/login/', '{"password":"'+'x'*17_000+'"}', content_type='application/json')
        self.assertEqual(response.status_code, 413)
        with self.assertNumQueries(0):
            response = self.client.get('/api/messenger/people/', {'q': 'a'*2100})
        self.assertEqual(response.status_code, 414)

    def test_password_and_bootstrap_do_not_authenticate_an_unrelated_bearer_token(self):
        token = AccessToken(); token['user_id'] = '999999'
        self.client.credentials(HTTP_AUTHORIZATION='Bearer '+str(token))
        with self.assertNumQueries(0):
            self.assertEqual(self.client.get('/api/auth/csrf/').status_code, 200)
            self.assertEqual(self.client.get('/api/auth/google/config/').status_code, 200)

    def test_signed_account_flood_is_stopped_before_any_database_lookup_and_cannot_rotate_tokens(self):
        for _ in range(240):
            limits.consume([('account:777:legacy', 240, 60)])
        for _ in range(2):
            token = AccessToken(); token['user_id'] = '777'
            self.client.credentials(HTTP_AUTHORIZATION='Bearer '+str(token))
            with self.assertNumQueries(0):
                response = self.client.get('/api/workspace/revision/')
            self.assertEqual(response.status_code, 429)
            self.assertGreater(int(response['Retry-After']), 0)
            self.assertEqual(response['Cache-Control'], 'private, no-store')

    def test_catalog_is_limited_for_authenticated_users_too(self):
        user = get_user_model().objects.create_user(username='catalog-budget')
        Profile.objects.create(user=user, nickname='catalog-budget')
        self.client.force_authenticate(user)
        with patch('courses.api_views.CatalogThrottle.rate', '2/min'):
            for _ in range(2):
                self.assertEqual(self.client.get('/api/catalog/courses/').status_code, 200)
            with self.assertNumQueries(0):
                self.assertEqual(self.client.get('/api/catalog/courses/').status_code, 429)

    def test_directory_budget_is_shared_between_websocket_and_http(self):
        user = get_user_model().objects.create_user(username='directory-budget')
        Profile.objects.create(user=user, nickname='directory-budget')
        self.client.force_authenticate(user)
        for _ in range(2):
            self.assertEqual(limits.consume([limits.directory_budget(user.pk, 2)]), 0)
        with patch('messaging.views.PeopleSearchThrottle.rate', '2/min'), self.assertNumQueries(0):
            response = self.client.get('/api/messenger/people/', {'q': 'someone'})
        self.assertEqual(response.status_code, 429)

    def test_legacy_health_probe_is_bounded_per_minute_without_database_work(self):
        # Existing Render deployments point health checks here; moving it must
        # not be a prerequisite for maintaining a healthy deployment.
        with self.assertNumQueries(0):
            for _ in range(30):
                self.assertEqual(self.client.get('/api/auth/csrf/').status_code, 200)
