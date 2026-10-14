from unittest.mock import Mock, patch
from urllib.parse import urlparse, parse_qs
from django.contrib.auth import get_user_model
from django.core import signing
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from .google_auth import COOKIE, DRIVE_SCOPE, cipher
from .models import GoogleIdentity, Profile, Workspace
from .views import session_response


@override_settings(GOOGLE_CLIENT_ID='test-client', GOOGLE_CLIENT_SECRET='test-secret', GOOGLE_AUTH_ONLY=True,
                   GOOGLE_FRONTEND_URL='http://localhost:5173', GOOGLE_REDIRECT_URI='http://localhost:5173/api/auth/google/callback/')
class GoogleAuthTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient(enforce_csrf_checks=True)
        token = self.client.get('/api/auth/csrf/').data['csrfToken']
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def begin(self, role='STUDENT'):
        response = self.client.get('/api/auth/google/start/', {'role': role})
        self.assertEqual(response.status_code, 302)
        query = parse_qs(urlparse(response.url).query)
        self.assertEqual(query['code_challenge_method'], ['S256'])
        self.assertIn(DRIVE_SCOPE, query['scope'][0])
        return signing.loads(self.client.cookies[COOKIE].value, salt=COOKIE)

    def complete(self, state, claims):
        response = Mock()
        response.json.return_value = {'id_token': 'signed-google-token', 'refresh_token': 'private-refresh-token', 'scope': f'openid email {DRIVE_SCOPE}'}
        with patch('core.google_auth.requests.post', return_value=response), patch('core.google_auth.id_token.verify_oauth2_token', return_value={**claims, 'nonce': state['nonce']}) as verifier:
            result = self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'auth-code'})
            verifier.assert_called_once()
        return result

    def test_verified_login_persists_same_account_and_encrypts_drive_credential(self):
        claims = {'sub': 'google-user-123', 'email': 'student@gmail.com', 'email_verified': True, 'name': 'Student'}
        result = self.complete(self.begin('TEACHER'), claims)
        self.assertIn('google=success', result.url)
        self.assertIn('anordesk_refresh', result.cookies)
        self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 200)
        identity = GoogleIdentity.objects.get(subject=claims['sub'])
        self.assertEqual(identity.user.profile.role, 'TEACHER')
        self.assertFalse(identity.user.has_usable_password())
        self.assertNotIn('private-refresh-token', identity.encrypted_refresh_token)
        self.assertEqual(cipher().decrypt(identity.encrypted_refresh_token.encode()).decode(), 'private-refresh-token')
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

    def test_drive_backup_is_account_scoped_and_repeated_revision_is_noop(self):
        self.complete(self.begin(), {'sub': 'drive-owner', 'email': 'owner@gmail.com', 'email_verified': True})
        owner = GoogleIdentity.objects.get().user
        self.client.force_authenticate(owner)
        self.assertTrue(self.client.get('/api/drive/status/').data['connected'])
        token = Mock(); token.json.return_value = {'access_token': 'short-lived'}
        created = Mock(); created.json.return_value = {'id': 'private-file'}
        listing = Mock(); listing.json.return_value = {'files': []}
        uploaded = Mock(); uploaded.status_code = 200
        with patch('core.google_auth.requests.post', side_effect=[token, created]), patch('core.google_auth.requests.get', return_value=listing), patch('core.google_auth.requests.patch', return_value=uploaded) as upload:
            result = self.client.post('/api/drive/backup/')
            self.assertEqual(result.status_code, 200)
            self.assertEqual(upload.call_args.kwargs['json']['data'], Workspace.objects.get(user=owner).data)
            again = self.client.post('/api/drive/backup/')
            self.assertEqual(again.status_code, 200)
            self.assertEqual(upload.call_count, 1)
        other = get_user_model().objects.create_user(username='other')
        Profile.objects.create(user=other, nickname='other', name='Other')
        self.client.force_authenticate(other)
        self.assertFalse(self.client.get('/api/drive/status/').data['connected'])
        self.assertEqual(self.client.post('/api/drive/backup/').status_code, 409)

    def test_drive_failure_keeps_server_data_and_revocation_requires_reconnect(self):
        self.complete(self.begin(), {'sub': 'drive-owner', 'email': 'owner@gmail.com', 'email_verified': True})
        owner = GoogleIdentity.objects.get().user
        self.client.force_authenticate(owner)
        before = Workspace.objects.get(user=owner).data
        revoked = Mock(); revoked.status_code = 400; revoked.json.return_value = {'error': 'invalid_grant'}
        with patch('core.google_auth.requests.post', return_value=revoked):
            self.assertEqual(self.client.post('/api/drive/backup/').status_code, 409)
        self.assertEqual(Workspace.objects.get(user=owner).data, before)
        self.assertFalse(self.client.get('/api/drive/status/').data['connected'])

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
