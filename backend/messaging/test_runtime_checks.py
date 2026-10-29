import io
import json
from unittest.mock import AsyncMock, patch

from django.conf import settings
from django.core.management import call_command
from django.test import SimpleTestCase, override_settings
from django.core.cache.backends.redis import RedisCache
from redis.exceptions import AuthenticationError, ConnectionError, NoPermissionError, ResponseError

from .runtime_checks import failure_code, runtime_checks


class MessengerRuntimeChecksTests(SimpleTestCase):
    def test_errors_are_classified_without_exposing_provider_text(self):
        private = 'redis://private-user:private-password@private-host'
        for error, expected in [
            (AuthenticationError(private), 'redis_auth'),
            (ConnectionError('max number of clients reached '+private), 'redis_connections'),
            (ResponseError('max daily request limit exceeded '+private), 'redis_quota'),
            (NoPermissionError(private), 'redis_command'),
            (TimeoutError(private), 'redis_timeout'),
            (ConnectionError(private), 'redis_connection'),
        ]:
            self.assertEqual(failure_code(error), expected)
            with patch('messaging.runtime_checks.broker_checks', new=AsyncMock(side_effect=error)):
                output = io.StringIO()
                call_command('check_messenger_runtime', stdout=output)
                report = json.loads(output.getvalue())
                self.assertEqual(report['checks'][0]['code'], expected)
                self.assertNotIn('private-', output.getvalue())

    @override_settings(REDIS_URL='')
    def test_missing_broker_does_not_try_network(self):
        with patch('messaging.runtime_checks.Redis.from_url') as connect:
            self.assertEqual(runtime_checks()['checks'], [{'name': 'Redis', 'code': 'redis_missing'}])
        connect.assert_not_called()

    @override_settings(REDIS_URL='redis://127.0.0.1:1/0')
    def test_malformed_broker_epoch_is_distinguished_from_a_network_failure(self):
        client = AsyncMock()
        client.get.return_value = b'not-a-valid-cache-value'
        cache = RedisCache('redis://127.0.0.1:1/0', {})
        with patch('messaging.runtime_checks.Redis.from_url', return_value=client), \
             patch('messaging.runtime_checks.caches', {'messenger': cache}), \
             patch('messaging.runtime_checks.RedisChannelLayer') as layer:
            report = runtime_checks()
        self.assertEqual(report['checks'][-1]['code'], 'redis_cache_format')
        layer.assert_not_called()
        client.aclose.assert_awaited_once()

    @override_settings(IS_RENDER=True, MESSENGER_WEBSOCKET_URL='/ws/messenger/')
    def test_relative_endpoint_is_flagged_on_render(self):
        with patch('messaging.runtime_checks.broker_checks', new=AsyncMock(return_value=[])):
            self.assertFalse(runtime_checks()['websocket_valid'])
            with override_settings(MESSENGER_WEBSOCKET_URL='wss://api.example.invalid/ws/messenger/'):
                self.assertTrue(runtime_checks()['websocket_valid'])
            for endpoint in ('wss://user:password@api.example.invalid/ws/messenger/', 'wss://api.example.invalid/ws/messenger/?token=secret', 'wss://['):
                with override_settings(MESSENGER_WEBSOCKET_URL=endpoint):
                    self.assertFalse(runtime_checks()['websocket_valid'])

    def test_real_broker_round_trip_uses_an_isolated_namespace(self):
        if not settings.REDIS_URL:
            self.skipTest('Redis not configured')
        report = runtime_checks()
        self.assertEqual([row['code'] for row in report['checks']], ['ok', 'ok', 'ok', 'ok'])
