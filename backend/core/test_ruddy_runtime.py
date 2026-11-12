from unittest.mock import Mock, patch
import requests
from django.test import SimpleTestCase, override_settings
from .ruddy_runtime import runtime_check


@override_settings(RUBY_AI_ENABLED=True, GEMINI_API_KEY='synthetic-secret', GEMINI_MODEL='gemini-test', RUBY_AI_DAILY_LIMIT=10, RUBY_AI_GLOBAL_DAILY_LIMIT=200)
class RuntimeTests(SimpleTestCase):
    @patch('core.ruddy_runtime.requests.get')
    def test_fixed_codes_never_expose_provider_body_or_generate(self, get):
        for status, code in [(200, 'ok'), (401, 'ai_credentials'), (403, 'ai_credentials'), (404, 'ai_model'), (429, 'ai_quota'), (503, 'ai_provider')]:
            response = Mock(status_code=status, content=b'private response', json=Mock(return_value={'supportedGenerationMethods': ['generateContent']}))
            get.return_value.__enter__.return_value = response
            result = runtime_check()
            self.assertEqual(result['code'], code)
            self.assertNotIn('synthetic-secret', str(result))
            self.assertNotIn('private response', str(result))
            self.assertNotIn('generateContent', get.call_args.args[0])
            self.assertFalse(get.call_args.kwargs['allow_redirects'])

    @patch('core.ruddy_runtime.requests.get')
    def test_network_timeout_and_disabled_configuration(self, get):
        for exception, code in [(requests.Timeout('private'), 'ai_timeout'), (requests.ConnectionError('private'), 'ai_network')]:
            get.side_effect = exception
            self.assertEqual(runtime_check()['code'], code)
        get.reset_mock()
        with override_settings(GEMINI_API_KEY=''):
            self.assertEqual(runtime_check()['code'], 'ai_not_configured')
            get.assert_not_called()
