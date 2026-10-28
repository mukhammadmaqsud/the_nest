"""Security boundaries for owner support and public usernames."""
from datetime import timedelta
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from urllib.parse import urlsplit
from django.contrib.admin.models import LogEntry
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import close_old_connections, connection, IntegrityError, transaction
from django.test import TestCase, TransactionTestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from .google_auth import resolve_identity
from .models import AccountDevice, GoogleIdentity, PasswordResetGrant, Profile, UsernameRule, Workspace
from .owner_access import CONSOLE_PATH
from .password_reset import COOKIE, issue_reset, token_hash
from .username_policy import UsernamePolicyError, validate_username
from .views import ProfileSerializer, session_response


def account(name, google=False):
    user = get_user_model().objects.create_user(username=name, email=f'{name}@gmail.com', password='Previous-secret!2026')
    Profile.objects.create(user=user, nickname=name, name=name)
    if google:
        GoogleIdentity.objects.create(user=user, subject=f'google-{name}')
    return user


def client_session(user, provider='password'):
    client = APIClient(enforce_csrf_checks=True)
    csrf = client.get('/api/auth/csrf/').data['csrfToken']
    client.credentials(HTTP_X_CSRFTOKEN=csrf)
    response = session_response(user, provider=provider)
    client.cookies.update(response.cookies)
    return client, response


@override_settings(GOOGLE_AUTH_ONLY=False)
class UsernamePolicyTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def test_seeded_reserved_and_prohibited_variants(self):
        for nickname in ['AnorDesk', 'anor_desk_2026', 'NORPAD-team', 'g00gle', 'g00g1e', 'g00g1e123', 'google_official', 'admin123', 'f_u_c_k', 'sh1t', 'qotoq2026']:
            with self.subTest(nickname=nickname), self.assertRaises(UsernamePolicyError):
                validate_username(nickname)
        for nickname in ['dickens', 'huygens', 'essex', 'classnotes', 'analysis', 'mukhammadmaqsud', 'student-2026']:
            self.assertEqual(validate_username(nickname), nickname)
        self.assertEqual(validate_username('  Ｓｔｕｄｅｎｔ  '), 'student')
        for nickname in ['xy', '___', 'a' * 41, 'salom.aka', 'o‘quvchi', 'салом']:
            with self.subTest(nickname=nickname), self.assertRaises(UsernamePolicyError):
                validate_username(nickname)

    def test_dynamic_rules_and_unchanged_existing_handles(self):
        user = account('anordesk')
        serializer = ProfileSerializer(user.profile, data={'nickname': 'anordesk', 'bio': 'Updated'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()
        self.assertFalse(ProfileSerializer(user.profile, data={'nickname': 'norpad'}, partial=True).is_valid())
        rule = UsernameRule.objects.create(term='reservedexample', kind='RESERVED', match='EXACT')
        with self.assertRaises(UsernamePolicyError):
            validate_username('reservedexample')
        rule.active = False; rule.save()
        self.assertEqual(validate_username('reservedexample'), 'reservedexample')

    def test_public_registration_cannot_bypass_policy(self):
        client = APIClient(enforce_csrf_checks=True)
        client.credentials(HTTP_X_CSRFTOKEN=client.get('/api/auth/csrf/').data['csrfToken'])
        for nickname, code in [('google', 'username_reserved'), ('f_u_c_k', 'username_inappropriate'), ('xy', 'username_invalid')]:
            response = client.post('/api/auth/register/', {'nickname': nickname, 'name': 'Learner', 'email': 'new@example.com', 'password': 'New-complex!2026'}, format='json')
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.data['code'], code)
        self.assertFalse(get_user_model().objects.exists())


@override_settings(GOOGLE_AUTH_ONLY=False, OWNER_CONSOLE_EMAILS=['consoleowner@gmail.com'],
    STORAGES={'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'}, 'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'}})
class OwnerConsoleTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.owner = account('consoleowner', google=True)
        self.target = account('learner')
        self.client, self.owner_session = client_session(self.owner, 'google')

    def support_url(self, operation, target=None):
        return reverse('owner_console:auth_user_support', args=[(target or self.target).pk, operation])

    def support(self, operation, **extra):
        return self.client.post(self.support_url(operation), {'reason': 'Owner identity verified through existing contact', 'verified': 'on', **extra})

    def test_console_has_no_anonymous_entry_or_redirect(self):
        outsider = APIClient(enforce_csrf_checks=True)
        for path in [CONSOLE_PATH, CONSOLE_PATH.rstrip('/'), CONSOLE_PATH + 'login/', CONSOLE_PATH + 'auth/user/']:
            response = outsider.get(path)
            self.assertEqual(response.status_code, 404)
            self.assertNotIn('Location', response)
            self.assertIn('no-store', response['Cache-Control'])
        outsider.force_login(self.owner)  # A Django session is insufficient.
        self.assertEqual(outsider.get(CONSOLE_PATH).status_code, 404)
        outsider, _ = client_session(self.target)
        self.assertEqual(outsider.get(CONSOLE_PATH).status_code, 404)
        outsider, _ = client_session(self.owner, 'password')
        self.assertEqual(outsider.get(CONSOLE_PATH).status_code, 404)

    def test_verified_google_owner_only_and_no_persistent_elevation(self):
        response = self.client.get(CONSOLE_PATH)
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'AnorDesk boshqaruvi')
        self.assertEqual(response['Referrer-Policy'], 'same-origin')
        self.assertNotContains(response, 'Workspace')
        self.assertIn('noindex', response['X-Robots-Tag'])
        self.owner.refresh_from_db()
        self.assertFalse(self.owner.is_staff)
        self.assertFalse(self.owner.is_superuser)
        with override_settings(OWNER_CONSOLE_EMAILS=[]):
            self.assertEqual(self.client.get(CONSOLE_PATH).status_code, 404)
        with override_settings(OWNER_CONSOLE_EMAILS=['console.owner+panel@googlemail.com']):
            self.assertEqual(self.client.get(CONSOLE_PATH).status_code, 200)
        AccountDevice.objects.filter(user=self.owner).update(revoked_at=timezone.now())
        self.assertEqual(self.client.get(CONSOLE_PATH).status_code, 404)

    def test_google_verification_and_server_allowlist_are_both_required(self):
        outsider = account('googleoutsider', google=True)
        client, _ = client_session(outsider, 'google')
        self.assertEqual(client.get(CONSOLE_PATH).status_code, 404)
        GoogleIdentity.objects.filter(user=self.owner).delete()
        self.assertEqual(self.client.get(CONSOLE_PATH).status_code, 404)

    def test_owner_can_manage_username_rules_with_audit_history(self):
        url = reverse('owner_console:core_usernamerule_add')
        response = self.client.post(url, {'term': 'custom-service', 'kind': 'RESERVED', 'match': 'EXACT', 'active': 'on', '_save': 'Save'})
        self.assertEqual(response.status_code, 302)
        self.assertTrue(UsernameRule.objects.filter(term='customservice').exists())
        with self.assertRaises(UsernamePolicyError):
            validate_username('custom-service')
        self.assertEqual(LogEntry.objects.count(), 1)

    def test_no_passwords_roles_or_account_creation_forms(self):
        change = reverse('owner_console:auth_user_change', args=[self.target.pk])
        response = self.client.get(change)
        self.assertEqual(response.status_code, 200)
        self.assertNotContains(response, self.target.password)
        self.assertNotContains(response, 'name="is_superuser"')
        self.assertNotContains(response, 'name="password"')
        self.assertEqual(self.client.get(reverse('owner_console:auth_user_add')).status_code, 403)
        self.assertEqual(self.client.get(reverse('owner_console:auth_user_delete', args=[self.target.pk])).status_code, 403)
        self.assertEqual(self.client.get(self.support_url('disable', self.owner)).status_code, 404)

    def test_support_requires_csrf_and_evidence_and_logs_action(self):
        self.client.credentials()
        self.assertEqual(self.support('disable').status_code, 403)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
        self.assertEqual(self.support('disable', verified='').status_code, 200)
        self.target.refresh_from_db(); self.assertTrue(self.target.is_active)
        self.assertEqual(self.support('disable').status_code, 302)
        self.target.refresh_from_db(); self.assertFalse(self.target.is_active)
        self.assertEqual(LogEntry.objects.count(), 1)
        self.assertTrue(Workspace.objects.filter(user=self.target).exists())
        self.assertEqual(self.support('enable').status_code, 302)
        self.target.refresh_from_db(); self.assertTrue(self.target.is_active)

    def test_support_can_release_lost_primary_device_and_issue_once(self):
        client_session(self.target)
        AccountDevice.objects.filter(user=self.target).update(is_primary=True)
        self.assertEqual(self.support('devices').status_code, 302)
        self.assertFalse(AccountDevice.objects.filter(user=self.target, revoked_at__isnull=True).exists())
        response = self.support('reset')
        self.assertEqual(response.status_code, 200)
        grant = PasswordResetGrant.objects.get()
        self.assertContains(response, '/auth/reset#')
        self.assertNotIn(grant.token_hash, response.content.decode())
        self.assertNotIn('/auth/reset#', LogEntry.objects.latest('id').change_message)
        self.assertNotContains(self.client.get(self.support_url('reset')), '/auth/reset#')

    def test_owner_forms_require_valid_origin_and_csrf(self):
        payload = {'reason': 'Verified owner requested this support action', 'verified': 'on'}
        self.assertEqual(self.client.post(self.support_url('disable'), payload, HTTP_ORIGIN='null').status_code, 403)
        self.assertEqual(self.client.post(self.support_url('disable'), payload, HTTP_ORIGIN='https://evil.example').status_code, 403)
        self.assertEqual(self.client.post(self.support_url('disable'), payload, HTTP_ORIGIN='http://testserver').status_code, 302)


@override_settings(GOOGLE_AUTH_ONLY=False, OWNER_CONSOLE_EMAILS=['resetowner@gmail.com'])
class PasswordRecoveryTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.owner = account('resetowner', google=True)
        self.target = account('resetlearner')
        self.client, self.previous = client_session(self.target)

    def issue(self):
        grant, url = issue_reset(self.owner, self.target, 'Identity confirmed with existing verified contact')
        return grant, urlsplit(url).fragment

    def exchange(self, raw):
        return self.client.post('/api/auth/password-reset/', {'token': raw}, format='json')

    def confirm(self, password='A-new-distinct-passphrase!2027'):
        return self.client.post('/api/auth/password-reset/confirm/', {'password': password}, format='json')

    def test_reset_is_hashed_short_lived_scoped_single_use_and_revokes_sessions(self):
        grant, raw = self.issue()
        self.assertEqual(grant.token_hash, token_hash(raw))
        self.assertNotIn(raw, grant.token_hash + grant.password_fingerprint)
        self.assertLessEqual(grant.expires_at - timezone.now(), timedelta(minutes=15))
        response = self.exchange(raw)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.cookies[COOKIE]['httponly'])
        self.assertEqual(response.cookies[COOKIE]['path'], '/api/auth/password-reset/')
        self.assertEqual(self.client.get('/api/auth/password-reset/').status_code, 200)
        self.assertEqual(self.confirm('password').status_code, 400)
        self.assertEqual(self.confirm().status_code, 204)
        self.target.refresh_from_db()
        self.assertTrue(self.target.check_password('A-new-distinct-passphrase!2027'))
        self.assertFalse(AccountDevice.objects.filter(user=self.target, revoked_at__isnull=True).exists())
        self.assertEqual(self.exchange(raw).status_code, 400)
        self.assertEqual(self.confirm().status_code, 400)
        self.client.cookies['anordesk_refresh'] = self.previous.cookies['anordesk_refresh'].value
        self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {self.previous.data['accessToken']}")
        self.assertEqual(self.client.get('/api/workspace/').status_code, 401)
        self.assertTrue(Workspace.objects.filter(user=self.target).exists())
        self.assertEqual(LogEntry.objects.count(), 1)
        self.assertNotIn(raw, LogEntry.objects.get().change_message)

    def test_csrf_and_no_implicit_login(self):
        _, raw = self.issue()
        self.client.credentials()
        self.assertEqual(self.exchange(raw).status_code, 403)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
        self.exchange(raw)
        self.client.credentials()
        self.assertEqual(self.confirm().status_code, 403)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
        response = self.confirm()
        self.assertEqual(response.status_code, 204)
        self.assertNotIn('anordesk_refresh', response.cookies)
        self.assertIn('no-store', response['Cache-Control'])

    def test_expiry_reissue_changed_credentials_and_withdrawn_owner_reject(self):
        grant, raw = self.issue()
        PasswordResetGrant.objects.filter(pk=grant.pk).update(expires_at=timezone.now()-timedelta(seconds=1))
        self.assertEqual(self.exchange(raw).status_code, 400)
        _, old = self.issue()
        _, fresh = self.issue()
        self.assertEqual(self.exchange(old).status_code, 400)
        self.assertEqual(self.exchange(fresh).status_code, 200)
        with override_settings(OWNER_CONSOLE_EMAILS=[]):
            self.assertEqual(self.confirm().status_code, 400)
        self.target.set_password('Changed-elsewhere!2026'); self.target.save()
        self.assertEqual(self.confirm().status_code, 400)
        _, raw = self.issue()
        self.target.email = 'changed@gmail.com'; self.target.save()
        self.assertEqual(self.exchange(raw).status_code, 400)

    def test_google_link_deleted_profile_blocked_accounts_and_protected_targets(self):
        _, raw = self.issue()
        GoogleIdentity.objects.create(user=self.target, subject='later-linked')
        self.assertEqual(self.exchange(raw).status_code, 400)
        for user in [self.owner, self.target]:
            with self.assertRaises(ValueError):
                issue_reset(self.owner, user, 'Identity verified with existing contact')
        with self.assertRaises(PermissionError):
            issue_reset(self.target, self.owner, 'Forged ownership proof')
        with self.assertRaises(ValueError):
            issue_reset(self.owner, self.target, '')
        GoogleIdentity.objects.filter(user=self.target).delete()
        _, raw = self.issue()
        self.target.is_active = False; self.target.save()
        self.assertEqual(self.exchange(raw).status_code, 400)
        self.target.is_active = True; self.target.save()
        self.target.profile.delete()
        self.assertEqual(self.exchange(raw).status_code, 400)

    def test_global_password_policy_and_removed_issuer_profile_invalidate_recovery(self):
        _, raw = self.issue()
        with override_settings(GOOGLE_AUTH_ONLY=True):
            self.assertEqual(self.exchange(raw).status_code, 400)
            with self.assertRaises(ValueError):
                self.issue()
        self.owner.profile.delete()
        self.assertEqual(self.exchange(raw).status_code, 400)


@override_settings(GOOGLE_AUTH_ONLY=False)
class GoogleLinkSecurityTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def test_first_authoritative_link_removes_preclaimed_password_and_sessions(self):
        user = account('preclaimed')
        client, old = client_session(user)
        workspace_id = Workspace.objects.get(user=user).pk
        identity = resolve_identity({'sub': 'real-owner', 'email': user.email, 'email_verified': True}, 'STUDENT')
        user.refresh_from_db()
        self.assertEqual(identity.user_id, user.pk)
        self.assertFalse(user.has_usable_password())
        self.assertFalse(AccountDevice.objects.filter(user=user, revoked_at__isnull=True).exists())
        self.assertEqual(Workspace.objects.get(user=user).pk, workspace_id)
        self.assertEqual(client.post('/api/auth/login/', {'email': user.email, 'password': 'Previous-secret!2026'}, format='json').status_code, 401)
        client.cookies['anordesk_refresh'] = old.cookies['anordesk_refresh'].value
        self.assertEqual(client.post('/api/auth/refresh/').status_code, 401)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {old.data['accessToken']}")
        self.assertEqual(client.get('/api/workspace/').status_code, 401)
        google_client, _ = client_session(user, 'google')
        self.assertEqual(google_client.post('/api/auth/refresh/').status_code, 200)

    def test_existing_link_rejects_legacy_tokens_and_ambiguous_email_cannot_link(self):
        user = account('legacygoogle')
        client, old = client_session(user)
        GoogleIdentity.objects.create(user=user, subject='known')
        self.assertEqual(client.post('/api/auth/refresh/').status_code, 401)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {old.data['accessToken']}")
        self.assertEqual(client.get('/api/workspace/').status_code, 401)
        other = account('duplicateemail')
        with self.assertRaises(IntegrityError), transaction.atomic():
            other.email = user.email.upper(); other.save()
        with self.assertRaises(ValueError):
            resolve_identity({'sub': 'unknown', 'email': user.email, 'email_verified': True}, 'STUDENT')


@override_settings(GOOGLE_AUTH_ONLY=False, OWNER_CONSOLE_EMAILS=['raceowner@gmail.com'])
class PasswordRecoveryRaceTests(TransactionTestCase):
    def test_concurrent_confirmation_has_exactly_one_winner(self):
        if connection.vendor != 'postgresql':
            self.skipTest('Row-lock concurrency requires PostgreSQL.')
        cache.clear()
        self.addCleanup(cache.clear)
        owner = account('raceowner', google=True)
        target = account('racelearner')
        _, url = issue_reset(owner, target, 'Synthetic test identity verified through existing contact')
        raw = urlsplit(url).fragment
        barrier = Barrier(2)

        def attempt(index):
            close_old_connections()
            try:
                client = APIClient(enforce_csrf_checks=True)
                client.credentials(HTTP_X_CSRFTOKEN=client.get('/api/auth/csrf/').data['csrfToken'])
                client.cookies[COOKIE] = raw
                barrier.wait(timeout=10)
                return client.post('/api/auth/password-reset/confirm/', {'password': f'Concurrent-new-passphrase!2027-{index}'}, format='json').status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(attempt, range(2)))
        self.assertEqual(sorted(statuses), [204, 400])
        self.assertEqual(LogEntry.objects.count(), 1)
