from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from .models import Profile, GoogleIdentity


@override_settings(GOOGLE_AUTH_ONLY=False)
class EmailLoginTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient(enforce_csrf_checks=True)
        csrf = self.client.get('/api/auth/csrf/').data['csrfToken']
        self.client.credentials(HTTP_X_CSRFTOKEN=csrf)

    def account(self, username='legacy-username', email='learner@example.com', password='Legacy-password!2026'):
        user = get_user_model().objects.create_user(username=username, email=email, password=password)
        Profile.objects.create(user=user, nickname=username.replace(':', '-'), name='Learner')
        return user

    def login(self, email='learner@example.com', password='Legacy-password!2026'):
        return self.client.post('/api/auth/login/', {'email': email, 'password': password}, format='json')

    def test_email_sign_in_works_for_legacy_internal_username_and_incomplete_profile(self):
        user = self.account()
        response = self.login(' Learner@Example.COM ')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['id'], str(user.pk))
        self.assertFalse(response.data['user']['profile']['onboardingComplete'])
        self.assertIn('anordesk_refresh', response.cookies)
        self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 200)

    def test_google_linked_account_rejects_its_legacy_password(self):
        user = self.account(username='google:internal')
        GoogleIdentity.objects.create(user=user, subject='test-google-subject')
        response = self.login()
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data['code'], 'google_sign_in_required')

    def test_unusable_password_inactive_missing_profile_and_ambiguous_email_fail_closed(self):
        user = self.account()
        user.set_unusable_password(); user.save(update_fields=['password'])
        self.assertEqual(self.login().status_code, 401)
        user.set_password('Legacy-password!2026'); user.is_active = False; user.save()
        self.assertEqual(self.login().status_code, 401)
        user.is_active = True; user.save()
        other = self.account(username='second-account', email='LEARNER@example.com')
        self.assertEqual(self.login().status_code, 401)
        other.email = 'different@example.com'
        other.save(update_fields=['email'])
        user.profile.delete()
        self.assertEqual(self.login().status_code, 401)

    def test_registration_cannot_create_a_second_account_for_a_google_email(self):
        user = self.account(username='google:internal')
        GoogleIdentity.objects.create(user=user, subject='test-google-subject')
        response = self.client.post('/api/auth/register/', {'name': 'Duplicate', 'nickname': 'duplicate', 'email': 'LEARNER@example.com', 'password': 'Different-password!2026'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(get_user_model().objects.count(), 1)

    def test_wrong_password_and_forged_profile_fields_never_authenticate(self):
        self.account()
        response = self.client.post('/api/auth/login/', {'email': 'learner@example.com', 'password': 'wrong', 'role': 'TEACHER', 'onboardingComplete': True}, format='json')
        self.assertEqual(response.status_code, 401)
        self.assertNotIn('anordesk_refresh', response.cookies)
