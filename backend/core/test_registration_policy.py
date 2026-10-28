from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Profile


@override_settings(GOOGLE_AUTH_ONLY=False, TEACHER_REGISTRATION_OPEN=False)
class RegistrationPolicyTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient(enforce_csrf_checks=True)
        self.csrf = self.client.get('/api/auth/csrf/').data['csrfToken']
        self.client.credentials(HTTP_X_CSRFTOKEN=self.csrf)

    def test_student_registration_works_and_cannot_promote_from_profile(self):
        response = self.client.post('/api/auth/register/', {
            'email': 'student@example.com', 'nickname': 'learner', 'name': 'Learner',
            'password': 'Strong-pass!2381',
        }, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['user']['role'], 'STUDENT')
        self.client.credentials(HTTP_X_CSRFTOKEN=self.csrf, HTTP_AUTHORIZATION='Bearer ' + response.data['accessToken'])
        edited = self.client.patch('/api/me/', {'role': 'TEACHER'}, format='json')
        self.assertEqual(edited.status_code, 200)
        self.assertEqual(edited.data['role'], 'STUDENT')

    def test_public_teacher_registration_cannot_be_enabled_by_a_request(self):
        response = self.client.post('/api/auth/register/', {
            'email': 'teacher@example.com', 'nickname': 'teacher', 'name': 'Teacher',
            'password': 'Strong-pass!2381', 'role': 'TEACHER', 'teacherRegistrationOpen': True,
        }, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data['code'], 'teacher_registration_closed')
        self.assertFalse(get_user_model().objects.filter(email='teacher@example.com').exists())

    @override_settings(TEACHER_MODE_ENABLED=True)
    def test_existing_teacher_can_sign_in_without_selecting_a_role_when_mode_is_enabled(self):
        user = get_user_model().objects.create_user(username='existing-teacher', email='teacher@example.com', password='Strong-pass!2381')
        Profile.objects.create(user=user, nickname='existing-teacher', name='Teacher', role='TEACHER')
        response = self.client.post('/api/auth/login/', {'email': user.email, 'password': 'Strong-pass!2381', 'role': 'STUDENT'}, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['user']['role'], 'TEACHER')
        self.assertEqual(self.client.post('/api/auth/refresh/').data['user']['role'], 'TEACHER')
