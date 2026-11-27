"""The owner console can load and remove the showcase catalogue without a server shell."""

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from classroom.models import StudyGroup
from core.models import GoogleIdentity, Profile
from core.views import session_response


CONSOLE = '/api/auth/owner-console/showcase/'
TEACHER_EMAIL = 'consoleowner@gmail.com'


class OwnerConsoleShowcaseTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_user(
            username='console-teacher', email=TEACHER_EMAIL, password='Strong-test-password!2026')
        Profile.objects.create(user=self.owner, nickname='console-teacher', role='TEACHER')
        GoogleIdentity.objects.create(user=self.owner, subject='console-owner-subject')
        self.learner = get_user_model().objects.create_user(username='console-learner', email='learner@example.invalid')
        Profile.objects.create(user=self.learner, nickname='console-learner', role='STUDENT')
        self.client = APIClient(enforce_csrf_checks=True)

    @override_settings(OWNER_CONSOLE_EMAILS=[TEACHER_EMAIL])
    def session(self):
        self.client.cookies.update(session_response(self.owner, provider='google').cookies)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get('/api/auth/csrf/').data['csrfToken'])

    def test_page_is_hidden_without_an_owner_session(self):
        self.assertEqual(self.client.get(CONSOLE).status_code, 404)
        self.client.cookies.update(session_response(self.learner, provider='password').cookies)
        self.assertEqual(self.client.get(CONSOLE).status_code, 404)

    @override_settings(OWNER_CONSOLE_EMAILS=[TEACHER_EMAIL])
    def test_seed_and_clean_run_through_the_console(self):
        self.session()
        page = self.client.get(CONSOLE)
        self.assertEqual(page.status_code, 200)
        self.assertContains(page, 'Namunaviy kurs va sinflar')

        from courses.models import Course
        self.client.post(CONSOLE, {'action': 'seed', 'teacher': 'console-teacher', 'student': 'console-learner'})
        self.assertEqual(Course.objects.filter(slug__startswith='anordesk-showcase-').count(), 4)
        self.assertEqual(StudyGroup.objects.filter(teacher=self.owner).count(), 3)

        self.client.post(CONSOLE, {'action': 'seed', 'teacher': 'console-teacher', 'student': 'console-learner'})
        self.assertEqual(Course.objects.filter(slug__startswith='anordesk-showcase-').count(), 4)
        self.assertEqual(StudyGroup.objects.filter(teacher=self.owner).count(), 3)

        self.client.post(CONSOLE, {'action': 'clean', 'teacher': 'console-teacher', 'confirm': 'on'})
        self.assertEqual(Course.objects.filter(slug__startswith='anordesk-showcase-').count(), 0)
        self.assertEqual(StudyGroup.objects.filter(teacher=self.owner).count(), 0)

    @override_settings(OWNER_CONSOLE_EMAILS=[TEACHER_EMAIL])
    def test_unknown_nickname_is_reported_instead_of_creating_rows(self):
        self.session()
        response = self.client.post(CONSOLE, {'action': 'seed', 'teacher': 'nobody', 'student': 'console-learner'}, follow=True)
        self.assertContains(response, 'No profile with nickname: nobody')
        self.assertEqual(StudyGroup.objects.count(), 0)

    @override_settings(OWNER_CONSOLE_EMAILS=[TEACHER_EMAIL])
    def test_learner_role_cannot_own_the_showcase(self):
        self.session()
        response = self.client.post(CONSOLE, {'action': 'seed', 'teacher': 'console-learner'}, follow=True)
        self.assertContains(response, 'this command needs TEACHER')
        self.assertEqual(StudyGroup.objects.count(), 0)

    @override_settings(OWNER_CONSOLE_EMAILS=[TEACHER_EMAIL])
    def test_clean_requires_an_explicit_confirmation(self):
        self.session()
        from courses.models import Course
        self.client.post(CONSOLE, {'action': 'seed', 'teacher': 'console-teacher', 'student': ''})
        created = Course.objects.filter(slug__startswith='anordesk-showcase-').count()
        self.assertGreater(created, 0)
        response = self.client.post(CONSOLE, {'action': 'clean', 'teacher': 'console-teacher'}, follow=True)
        self.assertContains(response, 'Amal tasdiqlanmadi.')
        self.assertEqual(Course.objects.filter(slug__startswith='anordesk-showcase-').count(), created)
