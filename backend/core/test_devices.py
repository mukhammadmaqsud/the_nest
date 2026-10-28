from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

from django.contrib.auth import get_user_model
from django.core.cache import caches
from django.db import IntegrityError, close_old_connections, transaction
from django.test import TestCase, TransactionTestCase, override_settings, RequestFactory
from django.utils import timezone
from django.utils.crypto import salted_hmac
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken
from .devices import DeviceError, browser_key
from .models import AccountDevice, Profile
from .views import session_response

SETTINGS = dict(GOOGLE_AUTH_ONLY=False, PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'], CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}, 'messenger': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}})
PASSWORD = 'Local-device-check!2026'


@override_settings(**SETTINGS)
class DeviceTests(TestCase):
    def setUp(self):
        caches['default'].clear()
        self.user = get_user_model().objects.create_user(username='device-owner', email='device-owner@example.invalid', password=PASSWORD)
        Profile.objects.create(user=self.user, name='Device owner', nickname='device-owner')

    def fresh_client(self, agent='Mozilla/5.0 Chrome/100 Android'):
        client = APIClient(enforce_csrf_checks=True)
        client.defaults['HTTP_USER_AGENT'] = agent
        client.csrf = client.get('/api/auth/csrf/').data['csrfToken']
        return client

    def login(self, client):
        client.credentials(HTTP_X_CSRFTOKEN=client.csrf)
        response = client.post('/api/auth/login/', {'email': self.user.email, 'password': PASSWORD}, format='json')
        if response.status_code == 200:
            client.access = response.data['accessToken']
            client.sid = AccessToken(client.access)['sid']
            client.credentials(HTTP_X_CSRFTOKEN=client.csrf, HTTP_AUTHORIZATION=f'Bearer {client.access}')
        return response

    def two(self):
        first, second = self.fresh_client(), self.fresh_client('Mozilla/5.0 Firefox/120 Linux')
        self.assertEqual(self.login(first).status_code, 200)
        self.assertEqual(self.login(second).status_code, 200)
        return first, second

    def primary(self, client, target=None):
        return client.post(f'/api/account/devices/{target or client.sid}/primary/', {}, format='json')

    def remove(self, client, target):
        return client.delete(f'/api/account/devices/{target}/')

    def test_two_slots_repeated_login_and_refresh_keep_the_same_registration(self):
        first, second = self.two()
        original = first.sid
        created = AccountDevice.objects.get(pk=original).connected_at
        self.assertEqual(self.login(first).status_code, 200)
        self.assertEqual(first.sid, original)
        first.credentials(HTTP_X_CSRFTOKEN=first.csrf)
        refresh = first.post('/api/auth/refresh/')
        self.assertEqual(refresh.status_code, 200)
        self.assertEqual(AccessToken(refresh.data['accessToken'])['sid'], original)
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)
        self.assertEqual(AccountDevice.objects.get(pk=original).connected_at, created)

    def test_browser_identifier_survives_signing_key_rotation(self):
        first, second = self.two()
        original = first.sid
        cookie = first.cookies['anordesk_browser'].value
        with override_settings(SECRET_KEY='rotated-test-signing-key'):
            self.assertEqual(browser_key(cookie), AccountDevice.objects.get(pk=original).browser_key)
            self.assertEqual(self.login(first).status_code, 200)
            self.assertEqual(first.sid, original)
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)

    def test_legacy_cookie_hash_upgrades_without_using_another_slot(self):
        first, second = self.two()
        original = first.sid
        cookie = first.cookies['anordesk_browser'].value
        legacy = salted_hmac('account-browser-v1', cookie, algorithm='sha256').hexdigest()
        AccountDevice.objects.filter(pk=original).update(browser_key=legacy)
        self.assertEqual(self.login(first).status_code, 200)
        self.assertEqual(first.sid, original)
        self.assertEqual(AccountDevice.objects.get(pk=original).browser_key, browser_key(cookie))

    def test_configured_previous_key_can_recognise_legacy_browser_cookie(self):
        first, second = self.two()
        original = first.sid
        cookie = first.cookies['anordesk_browser'].value
        old_key = 'previous-test-key'
        legacy = salted_hmac('account-browser-v1', cookie, secret=old_key, algorithm='sha256').hexdigest()
        AccountDevice.objects.filter(pk=original).update(browser_key=legacy)
        with override_settings(SECRET_KEY='rotated-test-key', SECRET_KEY_FALLBACKS=[old_key]):
            self.assertEqual(self.login(first).status_code, 200)
            self.assertEqual(first.sid, original)
            self.assertEqual(AccountDevice.objects.get(pk=original).browser_key, browser_key(cookie))

    def test_authenticated_requests_cannot_bypass_login_rate_limits(self):
        client = self.fresh_client(); self.login(client)
        statuses = [client.post('/api/auth/login/', {'email': 'absent@example.invalid', 'password': 'incorrect'}, format='json').status_code for _ in range(21)]
        self.assertEqual(statuses[-1], 429)

    def test_registration_creates_the_first_managing_device_atomically(self):
        client = self.fresh_client()
        client.credentials(HTTP_X_CSRFTOKEN=client.csrf)
        response = client.post('/api/auth/register/', {'email': 'signup-device@example.invalid', 'name': 'New member', 'nickname': 'signup-device', 'password': 'New-local-device!2026', 'role': 'STUDENT'}, format='json')
        self.assertEqual(response.status_code, 200)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {response.data['accessToken']}")
        listing = client.get('/api/account/devices/').data
        self.assertTrue(listing['canManage'])
        self.assertEqual(len(listing['items']), 1)
        self.assertTrue(listing['items'][0]['isCurrent'])

    def test_third_browser_is_blocked_without_tokens_or_secret_metadata(self):
        first, second = self.two()
        response = self.login(self.fresh_client())
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data['code'], 'device_limit')
        self.assertNotIn('accessToken', response.data)
        self.assertNotIn('anordesk_refresh', response.cookies)
        listing = first.get('/api/account/devices/')
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(len(listing.data['items']), 2)
        self.assertNotIn('browser_key', str(listing.data))
        self.assertNotIn(first.cookies['anordesk_browser'].value, str(listing.data))
        self.assertTrue(listing.data['canManage'])
        self.assertFalse(second.get('/api/account/devices/').data['canManage'])

    def test_primary_cannot_be_removed_or_replaced_after_inactivity(self):
        first, second = self.two()
        self.assertEqual(self.primary(first).status_code, 200)
        AccountDevice.objects.filter(pk=first.sid).update(connected_at=timezone.now() - timedelta(days=100), last_seen_at=timezone.now() - timedelta(days=90))
        AccountDevice.objects.filter(pk=second.sid).update(connected_at=timezone.now() - timedelta(days=60))
        self.assertEqual(self.remove(second, first.sid).data['code'], 'device_primary_protected')
        self.assertEqual(self.primary(second).data['code'], 'device_management_locked')
        self.assertIsNone(AccountDevice.objects.get(pk=first.sid).revoked_at)
        self.assertTrue(AccountDevice.objects.get(pk=first.sid).is_primary)

    def test_only_primary_can_explicitly_transfer_its_role(self):
        first, second = self.two()
        self.primary(first)
        self.assertEqual(self.primary(first, second.sid).status_code, 200)
        self.assertEqual(self.remove(first, second.sid).status_code, 403)
        self.assertEqual(self.remove(second, first.sid).status_code, 200)
        self.assertEqual(AccountDevice.objects.filter(is_primary=True, revoked_at__isnull=True).get().id, AccountDevice.objects.get(pk=second.sid).id)

    def test_30_day_rule_uses_server_age_and_inactivity_without_a_primary(self):
        first, second = self.two()
        now = timezone.now()
        AccountDevice.objects.filter(pk=first.sid).update(connected_at=now - timedelta(days=100), last_seen_at=now - timedelta(days=31))
        AccountDevice.objects.filter(pk=second.sid).update(connected_at=now - timedelta(days=29))
        self.assertEqual(self.remove(second, first.sid).status_code, 403)
        AccountDevice.objects.filter(pk=second.sid).update(connected_at=now - timedelta(days=30, seconds=1))
        AccountDevice.objects.filter(pk=first.sid).update(last_seen_at=now - timedelta(days=29))
        self.assertEqual(self.remove(second, first.sid).status_code, 403)
        AccountDevice.objects.filter(pk=first.sid).update(last_seen_at=now - timedelta(days=31))
        self.assertEqual(self.remove(second, first.sid).status_code, 200)

    def test_batched_activity_never_allows_takeover_before_thirty_full_days(self):
        first, second = self.two()
        now = timezone.now()
        AccountDevice.objects.filter(pk=first.sid).update(connected_at=now - timedelta(days=100), last_seen_at=now - timedelta(days=30, minutes=1))
        AccountDevice.objects.filter(pk=second.sid).update(connected_at=now - timedelta(days=31))
        self.assertEqual(self.remove(second, first.sid).status_code, 403)
        AccountDevice.objects.filter(pk=first.sid).update(last_seen_at=now - timedelta(days=30, minutes=6))
        self.assertEqual(self.remove(second, first.sid).status_code, 200)

    def test_revoked_access_refresh_and_course_access_fail_and_slot_can_be_reused(self):
        first, second = self.two()
        old_sid = second.sid
        self.assertEqual(self.remove(first, second.sid).status_code, 200)
        self.assertEqual(second.get('/api/me/').status_code, 401)
        self.assertEqual(second.get('/api/learning/courses/1/').status_code, 401)
        second.credentials(HTTP_X_CSRFTOKEN=second.csrf)
        self.assertEqual(second.post('/api/auth/refresh/').status_code, 401)
        self.assertEqual(self.login(second).status_code, 200)
        self.assertNotEqual(second.sid, old_sid)
        self.assertEqual(AccountDevice.objects.filter(revoked_at__isnull=True).count(), 2)

    def test_logout_revokes_existing_access_and_never_reactivates_its_uuid(self):
        first = self.fresh_client(); self.login(first)
        old_sid, old_access = first.sid, first.access
        self.primary(first)
        self.assertEqual(first.post('/api/auth/logout/').status_code, 204)
        self.assertEqual(first.get('/api/me/').status_code, 401)
        self.assertEqual(self.login(first).status_code, 200)
        self.assertNotEqual(first.sid, old_sid)
        first.credentials(HTTP_AUTHORIZATION=f'Bearer {old_access}')
        self.assertEqual(first.get('/api/me/').status_code, 401)

    def test_sharing_a_page_or_query_string_does_not_authenticate_another_browser(self):
        first = self.fresh_client(); self.login(first)
        stranger = APIClient()
        for path in ['/api/me/', '/api/workspace/', '/api/account/devices/', '/api/learning/courses/1/']:
            self.assertEqual(stranger.get(path, {'token': first.access, 'sid': first.sid}).status_code, 401)

    def test_csrf_and_account_scoping_protect_device_changes(self):
        first, second = self.two()
        first.credentials(HTTP_AUTHORIZATION=f'Bearer {first.access}')
        self.assertEqual(self.primary(first).status_code, 403)
        self.assertEqual(self.remove(first, second.sid).status_code, 403)
        first.credentials(HTTP_AUTHORIZATION=f'Bearer {first.access}', HTTP_X_CSRFTOKEN=first.csrf)
        other = get_user_model().objects.create_user(username='device-other')
        device = AccountDevice.objects.create(user=other, slot=1, browser_key='f' * 64, name='Other browser')
        self.assertEqual(self.remove(first, device.id).status_code, 404)
        self.assertEqual(self.primary(first, device.id).status_code, 404)
        swapped = AccessToken.for_user(self.user)
        swapped['sid'] = str(device.id)
        first.credentials(HTTP_AUTHORIZATION=f'Bearer {swapped}')
        self.assertEqual(first.get('/api/me/').status_code, 401, 'a signed token cannot borrow a different account device')

    def test_legacy_refresh_upgrades_but_unbound_access_is_rejected(self):
        legacy = RefreshToken.for_user(self.user)
        client = self.fresh_client()
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {legacy.access_token}')
        self.assertEqual(client.get('/api/me/').status_code, 401)
        client.credentials(HTTP_X_CSRFTOKEN=client.csrf)
        client.cookies['anordesk_refresh'] = str(legacy)
        response = client.post('/api/auth/refresh/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('sid', AccessToken(response.data['accessToken']))

    def test_device_cookie_is_http_only_and_cannot_grant_access_by_itself(self):
        first = self.fresh_client(); response = self.login(first)
        self.assertTrue(response.cookies['anordesk_browser']['httponly'])
        self.assertTrue(response.cookies['anordesk_refresh']['httponly'])
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        stranger = APIClient(); stranger.cookies['anordesk_browser'] = first.cookies['anordesk_browser'].value
        self.assertEqual(stranger.get('/api/me/').status_code, 401)

    def test_logout_guard_does_not_disconnect_another_tabs_account(self):
        first = self.fresh_client(); self.login(first)
        first.credentials(HTTP_X_CSRFTOKEN=first.csrf, HTTP_X_ACCOUNT_ID='another-account')
        response = first.post('/api/auth/logout/')
        self.assertEqual(response.status_code, 204)
        self.assertNotIn('anordesk_refresh', response.cookies)
        self.assertIsNone(AccountDevice.objects.get(pk=first.sid).revoked_at)

    def test_database_prevents_a_third_slot_and_duplicate_primary(self):
        first, second = self.two()
        self.primary(first)
        with self.assertRaises(IntegrityError), transaction.atomic():
            AccountDevice.objects.create(user=self.user, slot=3, browser_key='c' * 64, name='Bypass')
        with self.assertRaises(IntegrityError), transaction.atomic():
            AccountDevice.objects.filter(pk=second.sid).update(is_primary=True)


@override_settings(**SETTINGS)
class DeviceConcurrencyTests(TransactionTestCase):
    def test_parallel_logins_cannot_exceed_two_slots(self):
        user = get_user_model().objects.create_user(username='parallel-devices')
        Profile.objects.create(user=user, name='Parallel', nickname='parallel-devices')
        barrier = Barrier(4)
        def login(_):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                try:
                    session_response(user, request=RequestFactory().post('/api/auth/login/'))
                    return 200
                except DeviceError as error:
                    return error.status_code
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(login, range(4)))
        self.assertEqual(sorted(results), [200, 200, 409, 409])
        self.assertEqual(AccountDevice.objects.filter(user=user, revoked_at__isnull=True).count(), 2)
