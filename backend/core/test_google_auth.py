import json
import time
import rsa
from google.auth import crypt, jwt
from unittest.mock import Mock, patch
from urllib.parse import urlparse, parse_qs
from django.contrib.auth import get_user_model
from django.core import signing
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from .google_auth import COOKIE
from .models import GoogleIdentity, Profile, Workspace
from .views import AuthBootstrapThrottle, session_response


@override_settings(TEACHER_MODE_ENABLED=True, GOOGLE_CLIENT_ID='test-client', GOOGLE_CLIENT_SECRET='test-secret', GOOGLE_AUTH_ONLY=True,
                   GOOGLE_FRONTEND_URL='http://localhost:5173', GOOGLE_REDIRECT_URI='http://localhost:5173/api/auth/google/callback/')
class GoogleAuthTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient(enforce_csrf_checks=True)
        token = self.client.get('/api/auth/csrf/').data['csrfToken']
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def begin(self, role='STUDENT', in_app=False):
        response = self.client.get('/api/auth/google/start/', {'role': role, 'app': '1' if in_app else '0'})
        self.assertEqual(response.status_code, 302)
        query = parse_qs(urlparse(response.url).query)
        self.assertEqual(query['code_challenge_method'], ['S256'])
        self.assertEqual(query['scope'][0].split(), ['openid', 'email', 'profile'])
        self.assertNotIn('access_type', query)
        self.assertEqual(query['prompt'], ['select_account'])
        return signing.loads(self.client.cookies[COOKIE].value, salt=COOKIE)

    def complete(self, state, claims):
        response = Mock()
        response.json.return_value = {'id_token': 'signed-google-token', 'scope': 'openid email profile'}
        with patch('core.google_auth.requests.post', return_value=response), patch('core.google_auth.id_token.verify_oauth2_token', return_value={**claims, 'nonce': state['nonce']}) as verifier:
            result = self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'auth-code'})
            verifier.assert_called_once()
        return result

    @override_settings(TEACHER_REGISTRATION_OPEN=False)
    def test_teacher_registration_frozen_at_start_and_during_an_existing_flow(self):
        response = self.client.get('/api/auth/google/start/', {'role': 'TEACHER', 'app': '1'})
        self.assertEqual(response.status_code, 302)
        self.assertIn('google_error=teacher_registration_closed&app=1', response.url)
        self.assertEqual(response.cookies[COOKIE].value, '', 'a rejected role clears any old OAuth flow')
        with override_settings(TEACHER_REGISTRATION_OPEN=True):
            state = self.begin('TEACHER', in_app=True)
        result = self.complete(state, {'sub': 'new-teacher', 'email': 'new-teacher@gmail.com', 'email_verified': True})
        self.assertIn('google_error=teacher_registration_closed&app=1', result.url)
        self.assertFalse(get_user_model().objects.filter(email='new-teacher@gmail.com').exists())
        self.assertFalse(GoogleIdentity.objects.filter(subject='new-teacher').exists())

    @override_settings(TEACHER_REGISTRATION_OPEN=False)
    def test_student_google_registration_and_installed_callback_continue_to_work(self):
        state = self.begin(in_app=True)
        self.assertIs(state['app'], True)
        result = self.complete(state, {'sub': 'new-student', 'email': 'new-student@gmail.com', 'email_verified': True})
        self.assertTrue(result.url.endswith('/auth?google=success&app=1'))
        self.assertEqual(GoogleIdentity.objects.get(subject='new-student').user.profile.role, 'STUDENT')
        self.assertNotIn('accessToken', result.url)
        config = self.client.get('/api/auth/google/config/')
        self.assertIs(config.data['teacherRegistrationOpen'], False)
        self.assertEqual(config['Cache-Control'], 'no-store')

    def test_cancelled_app_login_keeps_app_mode_without_an_open_redirect(self):
        state = self.begin(in_app=True)
        result = self.client.get('/api/auth/google/callback/', {'state': state['state'], 'error': 'access_denied', 'next': 'https://evil.example/'})
        self.assertEqual(result.url, 'http://localhost:5173/auth?google_error=cancelled&app=1')

    @override_settings(TEACHER_REGISTRATION_OPEN=True)
    def test_verified_login_persists_same_account_across_devices(self):
        claims = {'sub': 'google-user-123', 'email': 'student@gmail.com', 'email_verified': True, 'name': 'Student'}
        result = self.complete(self.begin('TEACHER'), claims)
        self.assertIn('google=success', result.url)
        self.assertIn('anordesk_refresh', result.cookies)
        self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 200)
        identity = GoogleIdentity.objects.get(subject=claims['sub'])
        self.assertEqual(identity.user.profile.role, 'TEACHER')
        self.assertFalse(identity.user.has_usable_password())
        workspace = Workspace.objects.get(user=identity.user)
        self.complete(self.begin('STUDENT'), claims)
        self.assertEqual(GoogleIdentity.objects.count(), 1)
        self.assertEqual(Workspace.objects.get(user=identity.user).pk, workspace.pk)
        self.assertEqual(Profile.objects.get(user=identity.user).role, 'TEACHER')

    def test_state_nonce_unverified_email_and_invalid_token_rejected(self):
        state = self.begin()
        with patch('core.google_auth.requests.post') as exchange:
            result = self.client.get('/api/auth/google/callback/', {'state': 'forged', 'code': 'code'})
            self.assertIn('google_error', result.url)
            exchange.assert_not_called()
        self.complete(self.begin(), {'sub': 'fake', 'email': 'fake@gmail.com', 'email_verified': False})
        self.assertEqual(GoogleIdentity.objects.count(), 0)
        state = self.begin()
        response = Mock(); response.json.return_value = {'id_token': 'bad'}
        with patch('core.google_auth.requests.post', return_value=response), patch('core.google_auth.id_token.verify_oauth2_token', side_effect=ValueError('invalid signature')):
            result = self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'code'})
            self.assertIn('google_error', result.url)
        with patch('core.google_auth.requests.post', return_value=response), patch('core.google_auth.id_token.verify_oauth2_token', return_value={'sub': 'fake', 'email': 'fake@gmail.com', 'email_verified': True, 'nonce': 'wrong'}):
            state = self.begin()
            result = self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'code'})
            self.assertIn('google_error', result.url)
        self.assertEqual(GoogleIdentity.objects.count(), 0)

    def test_existing_gmail_account_keeps_workspace_and_role(self):
        user = get_user_model().objects.create_user(username='old', email='old@gmail.com', password='Legacy-pass-123')
        Profile.objects.create(user=user, name='Old', nickname='old', role='TEACHER')
        workspace = Workspace.objects.get(user=user)
        result = self.complete(self.begin(), {'sub': 'old-google-sub', 'email': 'old@gmail.com', 'email_verified': True})
        self.assertIn('google=success', result.url)
        self.assertEqual(GoogleIdentity.objects.get().user_id, user.pk)
        self.assertEqual(Workspace.objects.get(user=user).pk, workspace.pk)
        self.assertEqual(Profile.objects.get(user=user).role, 'TEACHER')

    def test_non_authoritative_google_email_cannot_claim_existing_account(self):
        user = get_user_model().objects.create_user(username='old', email='old@example.com')
        Profile.objects.create(user=user, name='Old', nickname='old')
        result = self.complete(self.begin(), {'sub': 'untrusted-link', 'email': 'old@example.com', 'email_verified': True})
        self.assertIn('google_error', result.url)
        self.assertEqual(GoogleIdentity.objects.count(), 0)

    def test_password_and_unverified_registration_blocked_in_google_only_mode(self):
        self.assertEqual(self.client.post('/api/auth/login/', {'email': 'fake@gmail.com', 'password': 'anything'}).status_code, 403)
        self.assertEqual(self.client.post('/api/auth/register/', {'email': 'fake@gmail.com', 'password': 'anything'}).status_code, 403)

    @override_settings(GOOGLE_CLIENT_ID='', GOOGLE_CLIENT_SECRET='')
    def test_missing_google_credentials_do_not_reopen_password_authentication(self):
        user = get_user_model().objects.create_user(username='local-only', email='local@gmail.com', password='Correct-local-password!82')
        Profile.objects.create(user=user, name='Local', nickname='local-only')
        legacy = session_response(user)
        self.assertEqual(self.client.get('/api/auth/google/config/').data, {'enabled': False, 'googleOnly': True, 'teacherRegistrationOpen': False, 'teacherModeEnabled': True})
        self.assertEqual(self.client.get('/api/auth/google/start/').status_code, 503)
        self.assertEqual(self.client.post('/api/auth/login/', {'email': user.email, 'password': 'Correct-local-password!82'}).status_code, 403)
        self.assertEqual(self.client.post('/api/auth/register/', {'email': 'unverified@gmail.com', 'password': 'Anything!123'}).status_code, 403)
        self.client.cookies['anordesk_refresh'] = legacy.cookies['anordesk_refresh'].value
        self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {legacy.data['accessToken']}")
        self.assertEqual(self.client.get('/api/workspace/').status_code, 401)

    def test_old_password_sessions_cannot_bypass_google_only_after_linking(self):
        user = get_user_model().objects.create_user(username='legacy', email='legacy@gmail.com', password='Old-password-123')
        Profile.objects.create(user=user, name='Legacy', nickname='legacy')
        old_session = session_response(user)
        self.complete(self.begin(), {'sub': 'real-legacy', 'email': 'legacy@gmail.com', 'email_verified': True})
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {old_session.data['accessToken']}")
        self.assertEqual(self.client.get('/api/workspace/').status_code, 401)
        self.client.credentials()
        csrf = self.client.get('/api/auth/csrf/').data['csrfToken']
        self.client.credentials(HTTP_X_CSRFTOKEN=csrf)
        self.client.cookies['anordesk_refresh'] = old_session.cookies['anordesk_refresh'].value
        self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 401)

    def test_real_id_token_verifier_accepts_signature_and_rejects_tampering_audience_and_expiry(self):
        public, private = rsa.newkeys(2048)
        signer = crypt.RSASigner.from_string(private.save_pkcs1())
        certs = Mock(status=200, data=json.dumps({'test-key': public.save_pkcs1().decode()}).encode())
        transport = Mock(return_value=certs)
        now = int(time.time())
        claims = {'sub': 'verified-rsa-user', 'email': 'verified@gmail.com', 'email_verified': True,
                  'iss': 'https://accounts.google.com', 'aud': 'test-client', 'iat': now, 'exp': now + 300}
        for scenario in ['valid', 'tampered', 'wrong-audience', 'expired']:
            state = self.begin()
            payload = {**claims, 'nonce': state['nonce']}
            if scenario == 'wrong-audience':
                payload['aud'] = 'another-client'
            if scenario == 'expired':
                payload['iat'], payload['exp'] = now - 600, now - 300
            signed = jwt.encode(signer, payload, key_id='test-key').decode()
            if scenario == 'tampered':
                header, body, signature = signed.split('.')
                signature = ('A' if signature[0] != 'A' else 'B') + signature[1:]
                signed = '.'.join([header, body, signature])
            exchange = Mock()
            exchange.json.return_value = {'id_token': signed}
            with patch('core.google_auth.requests.post', return_value=exchange), patch('core.google_auth.TimedRequest', return_value=transport):
                result = self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'code'})
            if scenario == 'valid':
                self.assertIn('google=success', result.url)
                self.assertEqual(GoogleIdentity.objects.get().subject, claims['sub'])
            else:
                self.assertIn('google_error', result.url)
            self.assertEqual(GoogleIdentity.objects.count(), 1)
        transport.assert_called_with('https://www.googleapis.com/oauth2/v1/certs', method='GET')

    def test_read_only_bootstrap_requests_have_a_separate_bounded_rate(self):
        cache.clear()
        with patch.dict(AuthBootstrapThrottle.THROTTLE_RATES, {'bootstrap': '2/hour'}):
            self.assertEqual(self.client.get('/api/auth/csrf/').status_code, 200)
            self.assertEqual(self.client.get('/api/auth/google/config/').status_code, 200)
            self.assertEqual(self.client.get('/api/auth/google/config/').status_code, 429)
            self.assertEqual(self.client.get('/api/auth/google/start/').status_code, 302,
                             'bootstrap traffic cannot consume the separate login-attempt quota')

    def test_repeated_session_restore_does_not_exhaust_general_anonymous_limit(self):
        claims = {'sub': 'returning-user', 'email': 'returning@gmail.com', 'email_verified': True}
        self.complete(self.begin(), claims)
        cache.clear()
        with patch.dict(AuthBootstrapThrottle.THROTTLE_RATES, {'anon': '1/hour', 'bootstrap': '10/hour'}):
            for _ in range(3):
                self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 200,
                                 'reopening the app should use the session bootstrap budget')
            self.assertEqual(self.client.post('/api/auth/logout/').status_code, 204)
            self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 401)
