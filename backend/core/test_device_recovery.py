from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
import time
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlparse

from django.contrib.auth import get_user_model
from django.core import signing
from django.core.cache import cache
from django.db import close_old_connections
from django.test import RequestFactory, TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from .device_recovery import COOKIE, PATH, begin
from .google_auth import COOKIE as OAUTH_COOKIE
from .models import AccountDevice, GoogleIdentity, Profile, Workspace
from .views import AuthThrottle, session_response

CONFIRM = PATH + 'confirm/'
SETTINGS = dict(GOOGLE_CLIENT_ID='recovery-client', GOOGLE_CLIENT_SECRET='recovery-secret', GOOGLE_AUTH_ONLY=True,
                GOOGLE_FRONTEND_URL='http://localhost:5173', CHANNEL_LAYERS={},
                CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'},
                        'messenger': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})


class RecoveryFixture:
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user(username='recovery-owner', email='recovery@example.invalid')
        Profile.objects.create(user=self.user, nickname='recovery-owner', name='Recovery owner')
        self.identity = GoogleIdentity.objects.create(user=self.user, subject='verified-recovery-subject')
        self.sessions = [session_response(self.user, provider='google', request=RequestFactory().post('/api/auth/google/callback/')) for _ in range(2)]
        self.ids = [AccessToken(session.data['accessToken'])['sid'] for session in self.sessions]
        AccountDevice.objects.filter(pk=self.ids[0]).update(is_primary=True)
        self.client = self.fresh()

    def fresh(self):
        client = APIClient(enforce_csrf_checks=True)
        csrf = client.get('/api/auth/csrf/').data['csrfToken']
        client.credentials(HTTP_X_CSRFTOKEN=csrf)
        return client

    def google(self, valid=True, in_app=False):
        start = self.client.get('/api/auth/google/start/', {'app': '1' if in_app else '0'})
        state = signing.loads(self.client.cookies[OAUTH_COOKIE].value, salt=OAUTH_COOKIE)
        self.assertEqual(parse_qs(urlparse(start.url).query)['state'], [state['state']])
        claims = dict(sub=self.identity.subject, email=self.user.email, email_verified=True, nonce=state['nonce'])
        exchange = Mock(); exchange.json.return_value = {'id_token': 'test-token'}
        with patch('core.google_auth.requests.post', return_value=exchange), patch('core.google_auth.id_token.verify_oauth2_token', return_value=claims, side_effect=None if valid else ValueError('signature')):
            return self.client.get('/api/auth/google/callback/', {'state': state['state'], 'code': 'test-code'})


@override_settings(**SETTINGS)
class DeviceRecoveryTests(RecoveryFixture, TestCase):
    def test_verified_google_limit_creates_only_pending_proof_and_keeps_both_slots(self):
        response = self.google(in_app=True)
        self.assertEqual(response.url, 'http://localhost:5173/auth?google=recovery&app=1')
        self.assertNotIn('accessToken', response.url)
        self.assertEqual(response.cookies['anordesk_refresh'].value, '')
        self.assertTrue(response.cookies[COOKIE]['httponly'])
        self.assertEqual(response.cookies[COOKIE]['path'], PATH)
        self.assertEqual(response.cookies[COOKIE]['samesite'], 'Lax')
        self.assertEqual(response.cookies[COOKIE]['max-age'], 600)
        pending = self.client.get(PATH)
        self.assertEqual(pending.status_code, 200)
        self.assertEqual(pending['Cache-Control'], 'private, no-store')
        self.assertEqual(pending.data['email'], self.user.email)
        self.assertEqual(len(pending.data['devices']), 2)
        self.assertTrue(pending.data['devices'][0]['isPrimary'])
        self.assertNotIn('browser_key', str(pending.data))
        self.assertEqual(self.client.get('/api/me/').status_code, 401)
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)

    def test_confirmation_recovers_owner_without_deleting_data_and_rejects_old_sessions_and_replay(self):
        original_data = Workspace.objects.get(user=self.user).data
        self.google(); proof = self.client.cookies[COOKIE].value
        response = self.client.post(CONFIRM, {'confirm': True}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['id'], str(self.user.pk))
        self.assertEqual(response.cookies[COOKIE].value, '')
        active = AccountDevice.objects.get(user=self.user, revoked_at__isnull=True)
        self.assertNotIn(str(active.pk), self.ids)
        self.assertEqual(Workspace.objects.get(user=self.user).data, original_data)
        for old in self.sessions:
            old_client = self.fresh()
            old_client.credentials(HTTP_AUTHORIZATION=f"Bearer {old.data['accessToken']}")
            self.assertEqual(old_client.get('/api/me/').status_code, 401)
            old_client.credentials()
            old_client.credentials(HTTP_X_CSRFTOKEN=old_client.get('/api/auth/csrf/').data['csrfToken'])
            old_client.cookies['anordesk_refresh'] = old.cookies['anordesk_refresh'].value
            self.assertEqual(old_client.post('/api/auth/refresh/').status_code, 401)
        self.client.cookies[COOKIE] = proof
        replay = self.client.post(CONFIRM, {'confirm': True}, format='json')
        self.assertEqual(replay.status_code, 409)
        self.assertEqual(replay.data['code'], 'device_recovery_changed')
        self.assertIsNone(AccountDevice.objects.get(pk=active.pk).revoked_at)
        self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 200)
        # The owner's second device can now sign in normally. A third is blocked.
        session_response(self.user, provider='google')
        self.assertEqual(AccountDevice.objects.filter(user=self.user, revoked_at__isnull=True).count(), 2)

    def test_no_proof_tampered_expired_and_unverified_google_cannot_recover(self):
        self.assertEqual(self.client.get(PATH, {'email': self.user.email}).status_code, 401)
        self.assertEqual(self.client.post(CONFIRM, {'confirm': True, 'email': self.user.email}, format='json').status_code, 401)
        failed = self.google(valid=False)
        self.assertIn('google_error=verification', failed.url)
        self.assertNotIn(COOKIE, failed.cookies)
        self.google()
        self.client.cookies[COOKIE] = self.client.cookies[COOKIE].value + 'tampered'
        self.assertEqual(self.client.get(PATH).status_code, 401)
        old_time = time.time() - 601
        with patch('django.core.signing.time.time', return_value=old_time):
            expired = begin(self.identity)
        self.client.cookies[COOKIE] = expired.cookies[COOKIE].value
        self.assertEqual(self.client.post(CONFIRM, {'confirm': True}, format='json').status_code, 401)
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)

    def test_csrf_and_explicit_confirmation_required_and_cancel_does_not_revoke(self):
        self.google()
        self.assertEqual(self.client.post(CONFIRM, {}, format='json').status_code, 400)
        self.assertEqual(self.client.post(CONFIRM, {'confirm': 'true'}, format='json').status_code, 400)
        self.client.credentials()
        self.assertEqual(self.client.post(CONFIRM, {'confirm': True}, format='json').status_code, 403)
        self.assertEqual(self.client.delete(PATH).status_code, 403)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get('/api/auth/csrf/').data['csrfToken'])
        self.assertEqual(self.client.delete(PATH).status_code, 204)
        self.assertEqual(self.client.get(PATH).status_code, 401)
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)

    def test_changed_device_snapshot_cannot_disconnect_new_device(self):
        self.google()
        AccountDevice.objects.filter(pk=self.ids[1]).update(revoked_at=timezone.now())
        newer = session_response(self.user, provider='google')
        response = self.client.post(CONFIRM, {'confirm': True}, format='json')
        self.assertEqual(response.status_code, 409)
        self.assertIsNone(AccountDevice.objects.get(pk=AccessToken(newer.data['accessToken'])['sid']).revoked_at)
        self.assertIsNone(AccountDevice.objects.get(pk=self.ids[0]).revoked_at)

    def test_deleted_profile_or_google_identity_invalidates_pending_recovery(self):
        self.google()
        Profile.objects.filter(user=self.user).update(is_deleted=True)
        self.assertEqual(self.client.post(CONFIRM, {'confirm': True}, format='json').status_code, 401)
        Profile.objects.all_with_deleted().filter(user=self.user).update(is_deleted=False)
        self.identity.delete()
        self.assertEqual(self.client.post(CONFIRM, {'confirm': True}, format='json').status_code, 401)
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)

    def test_recovery_is_scoped_to_verified_account(self):
        other = get_user_model().objects.create_user(username='unrelated-recovery')
        Profile.objects.create(user=other, name='Unrelated', nickname='unrelated-recovery')
        unrelated = session_response(other, provider='google')
        self.google()
        self.client.post(CONFIRM, {'confirm': True, 'userId': other.pk}, format='json')
        self.assertIsNone(AccountDevice.objects.get(pk=AccessToken(unrelated.data['accessToken'])['sid']).revoked_at)

    def test_recovery_confirmation_is_rate_limited(self):
        response = begin(self.identity)
        self.client.cookies[COOKIE] = response.cookies[COOKIE].value
        cache.clear()
        with patch.dict(AuthThrottle.THROTTLE_RATES, {'auth': '1/hour'}):
            self.assertEqual(self.client.post(CONFIRM, {}, format='json').status_code, 400)
            self.assertEqual(self.client.post(CONFIRM, {'confirm': True}, format='json').status_code, 429)
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)

    @override_settings(SESSION_COOKIE_SECURE=True)
    def test_production_recovery_cookie_is_secure(self):
        self.assertTrue(begin(self.identity).cookies[COOKIE]['secure'])

    def test_failed_session_creation_rolls_back_revocations(self):
        self.google()
        with patch('core.device_recovery.session_response', side_effect=RuntimeError('test session failure')):
            with self.assertRaises(RuntimeError):
                self.client.post(CONFIRM, {'confirm': True}, format='json')
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)


@override_settings(**SETTINGS)
class DeviceRecoveryConcurrencyTests(RecoveryFixture, TransactionTestCase):
    def test_two_confirmations_create_only_one_session_and_cannot_revoke_the_winner(self):
        self.google(); proof = self.client.cookies[COOKIE].value
        barrier = Barrier(2)
        def submit(_):
            close_old_connections()
            try:
                client = self.fresh(); client.cookies[COOKIE] = proof
                barrier.wait(timeout=10)
                return client.post(CONFIRM, {'confirm': True}, format='json').status_code
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(submit, range(2)))
        self.assertEqual(sorted(results), [200, 409])
        self.assertEqual(AccountDevice.objects.filter(user=self.user, revoked_at__isnull=True).count(), 1)
