from unittest.mock import Mock, patch
from django.core import signing
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from .google_auth import COOKIE
from .request_limits import work_slot
import requests


@override_settings(GOOGLE_AUTH_ONLY=False, GOOGLE_CLIENT_ID='test-client', GOOGLE_CLIENT_SECRET='test-secret')
class AuthQuotaTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get('/api/auth/csrf/').data['csrfToken'])

    @override_settings(REQUEST_LIMITS_ENABLED=True)
    def test_one_hundred_google_flows_from_one_network_do_not_share_old_twenty_request_quota(self):
        exchange = Mock()
        exchange.json.return_value = {'id_token': 'verified-in-test'}
        with patch('core.google_auth.requests.post', return_value=exchange), patch('core.google_auth.id_token.verify_oauth2_token') as verify:
            for index in range(100):
                client = APIClient()
                self.assertEqual(client.get('/api/auth/google/start/').status_code, 302)
                state = signing.loads(client.cookies[COOKIE].value, salt=COOKIE)
                verify.return_value = {'sub': f'nat-{index}', 'email': f'nat-{index}@gmail.com', 'email_verified': True, 'nonce': state['nonce']}
                response = client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'code'})
                self.assertEqual(response.status_code, 302)
                self.assertIn('google=success', response.url)

    @override_settings(GOOGLE_OAUTH_BURST_RATE='2/min')
    def test_oauth_burst_limit_still_exists_and_is_separate_from_password_guessing(self):
        for _ in range(2):
            self.assertEqual(self.client.get('/api/auth/google/start/').status_code, 302)
        self.assertEqual(self.client.get('/api/auth/google/start/').status_code, 429)
        self.assertEqual(self.client.post('/api/auth/login/', {'email': 'user@example.com', 'password': 'wrong'}, format='json').status_code, 401)

    def test_password_guessing_remains_account_and_ip_bounded(self):
        for index in range(20):
            email = '  LEARNER@example.com  ' if index % 2 else 'learner@example.com'
            self.assertEqual(self.client.post('/api/auth/login/', {'email': email, 'password': 'wrong'}, format='json').status_code, 401)
        self.assertEqual(self.client.post('/api/auth/login/', {'email': 'learner@example.com', 'password': 'wrong'}, format='json').status_code, 429)
        self.assertEqual(self.client.post('/api/auth/login/', {'email': 'another@example.com', 'password': 'wrong'}, format='json').status_code, 401)
        self.assertEqual(self.client.get('/api/auth/google/start/').status_code, 302)

    def test_gmail_aliases_share_the_same_password_guessing_quota(self):
        for index in range(20):
            email = 'learner@gmail.com' if index % 2 else f'l.e.a.r.n.e.r+attempt{index}@googlemail.com'
            self.assertEqual(self.client.post('/api/auth/login/', {'email': email, 'password': 'wrong'}, format='json').status_code, 401)
        self.assertEqual(self.client.post('/api/auth/login/', {'email': 'learner+another@gmail.com', 'password': 'wrong'}, format='json').status_code, 429)

    @override_settings(REQUEST_LIMITS_ENABLED=True, GOOGLE_MAX_CONCURRENT=1)
    def test_busy_google_signin_does_not_call_the_provider(self):
        self.client.get('/api/auth/google/start/?app=1')
        state = signing.loads(self.client.cookies[COOKIE].value, salt=COOKIE)
        with work_slot('google-workers', 1), patch('core.google_auth.requests.post') as provider:
            result = self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'code'})
            self.assertEqual(result.status_code, 302)
            self.assertIn('google_error=busy&app=1', result.url)
            provider.assert_not_called()

    @override_settings(REQUEST_LIMITS_ENABLED=True)
    def test_repeated_google_callback_cannot_repeat_the_provider_exchange(self):
        self.client.get('/api/auth/google/start/')
        cookie = self.client.cookies[COOKIE].value
        state = signing.loads(cookie, salt=COOKIE)
        with patch('core.google_auth.requests.post', side_effect=requests.RequestException):
            self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'bad-code'})
        self.client.cookies[COOKIE] = cookie
        with patch('core.google_auth.requests.post') as provider:
            self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'bad-code'})
            provider.assert_not_called()
