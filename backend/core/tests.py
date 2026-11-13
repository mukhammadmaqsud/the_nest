import json
from importlib import import_module
from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.conf import settings
from datetime import timedelta
from rest_framework.test import APIClient
from .models import Workspace, WorkspaceArchive
from .workspace_schema import canonical_workspace, legacy_workspace
from .workspace_validation import validate_workspace

class AccountTests(TestCase):
    def setUp(self):
        self.client.defaults['HTTP_X_WORKSPACE_SCHEMA'] = 'norpad-v1'

    def test_new_user_receives_structured_documentation(self):
        user = get_user_model().objects.create_user(username='onboarding@example.com', email='onboarding@example.com', password='Strong-pass!2381')
        workspace = Workspace.objects.get(user=user)
        validate_workspace(workspace.data)
        pad = workspace.data['norpad']
        self.assertEqual(pad['onboardingVersion'], 1)
        self.assertEqual([folder['title'] for folder in pad['notebooks']], ['Platforma bilan tanishuv'])
        self.assertEqual([note['title'] for note in pad['notes']], ['Xush kelibsiz! 👋', 'Mobil qurilmalarda foydalanish 📱', 'Kompyuterda foydalanish 💻', "AnorDesk oilasiga qo'shiling 🤝"])
        self.assertEqual([note['notebookId'] for note in pad['notes']].count(pad['notebooks'][0]['id']), 3)
        self.assertIsNone(pad['notes'][3]['notebookId'])
        welcome = json.loads(pad['notes'][0]['content'])
        self.assertEqual(welcome['type'], 'doc')
        self.assertEqual(welcome['content'][0]['content'][0]['marks'], [{'type': 'bold'}])
        self.assertIn('AnorDesk platformasiga xush kelibsiz.', welcome['content'][0]['content'][0]['text'])
        self.assertEqual(pad['activeNoteId'], pad['notes'][0]['id'])
        community = json.loads(pad['notes'][3]['content'])
        links = [item['content'][0]['content'][-1]['marks'][0]['attrs']['href'] for item in community['content'][2]['content']]
        self.assertEqual(links, ['https://t.me/mukhammadmaqsud'])

    def test_onboarding_reset_archives_existing_notes_for_all_users(self):
        user = get_user_model().objects.create_user(username='existing@example.com', email='existing@example.com', password='Strong-pass!2381')
        workspace = Workspace.objects.get(user=user)
        workspace.data = {
            'norpad': {
                'notebooks': [{'id': 'old-book', 'title': 'Old notebook', 'createdAt': 1}],
                'notes': [{'id': 'old-note', 'title': 'Old note', 'content': 'Do not lose me', 'notebookId': 'old-book', 'createdAt': 1, 'updatedAt': 1}],
            },
            'timer': {'dailyGoalMinutes': 180},
        }
        workspace.data = legacy_workspace(workspace.data)
        workspace.revision = 7
        workspace.save()

        migration = import_module('core.migrations.0004_reset_nestpad_onboarding')
        migration.reset_norpad_onboarding(django_apps, None)

        workspace.refresh_from_db()
        self.assertEqual(workspace.revision, 8)
        self.assertEqual(workspace.data['timer'], {'dailyGoalMinutes': 180})
        self.assertEqual(len(canonical_workspace(workspace.data)['norpad']['notebooks']), 1)
        self.assertIsNone(canonical_workspace(workspace.data)['norpad']['notes'][3]['notebookId'])
        self.assertEqual(WorkspaceArchive.objects.get(workspace=workspace, object_id='old-note').payload['content'], 'Do not lose me')

    def test_soft_delete_manager_hides_and_restores_workspace(self):
        client = self.register('soft@example.com', 'soft')
        workspace = Workspace.objects.get(user__email='soft@example.com')
        response = client.delete('/api/workspace/')
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Workspace.objects.filter(pk=workspace.pk).exists())
        deleted = Workspace.objects.all_with_deleted().get(pk=workspace.pk)
        self.assertTrue(deleted.is_deleted)
        self.assertIsNotNone(deleted.deleted_at)
        self.assertEqual(client.get('/api/workspace/').status_code, 404)
        deleted.restore()
        self.assertTrue(Workspace.objects.filter(pk=workspace.pk).exists())
        count, _ = Workspace.objects.filter(pk=workspace.pk).delete()
        self.assertEqual(count, 1)
        self.assertFalse(Workspace.objects.filter(pk=workspace.pk).exists())

    def test_removed_workspace_items_are_archived(self):
        client = self.register('archive@example.com', 'archive')
        initial = {
            'norpad': {'notes': [{'id': 'note-1', 'title': 'Keep me', 'content': 'Important'}], 'notebooks': [{'id': 'book-1', 'title': 'Book'}]},
            'timer': {'task': 'Study algebra', 'history': [{'id': 'session-1', 'task': 'Study algebra', 'focusSeconds': 900}], 'dailyTotals': {'2026-10-08': {'focusSeconds': 900, 'completedSessions': 1}}},
        }
        self.assertEqual(client.put('/api/workspace/', {'revision': 0, 'data': initial}, format='json').status_code, 200)
        emptied = {'norpad': {'notes': [], 'notebooks': []}, 'timer': {'task': '', 'history': [], 'dailyTotals': {}}}
        self.assertEqual(client.put('/api/workspace/', {'revision': 1, 'data': emptied}, format='json').status_code, 200)
        archived = WorkspaceArchive.objects.filter(workspace__user__email='archive@example.com')
        self.assertEqual(set(archived.values_list('kind', flat=True)), {'NOTE', 'NOTEBOOK', 'TIMER_SESSION', 'TIMER_TASK', 'DAILY_TOTAL'})
        self.assertEqual(archived.get(kind='NOTE', object_id='note-1').payload['content'], 'Important')

    def test_auth_session_persists_for_thirty_days(self):
        client = APIClient(enforce_csrf_checks=True, HTTP_X_WORKSPACE_SCHEMA='norpad-v1')
        csrf = client.get('/api/auth/csrf/').data['csrfToken']
        response = client.post('/api/auth/register/', {'email': 'persistent@example.com', 'nickname': 'persistent', 'name': 'Persistent Member', 'password': 'Strong-pass!2381', 'role': 'STUDENT'}, format='json', HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'], timedelta(minutes=15))
        self.assertEqual(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'], timedelta(days=30))
        self.assertEqual(settings.SESSION_COOKIE_AGE, 2_592_000)
        self.assertFalse(settings.SESSION_EXPIRE_AT_BROWSER_CLOSE)
        self.assertEqual(int(response.cookies['anordesk_refresh']['max-age']), 2_592_000)

    def test_invalid_workspace_does_not_replace_saved_data(self):
        client = self.register('validation@example.com', 'validation')
        valid = {'norpad': {'notes': [], 'notebooks': []}, 'timer': {'dailyGoalMinutes': 180}}
        self.assertEqual(client.put('/api/workspace/', {'revision': 0, 'data': valid}, format='json').status_code, 200)
        for invalid in [
            {'timer': {'mode': 'invalid'}},
            {'timer': {'start': None}},
            {'timer': {'dailyGoalMinutes': 0}},
            {'timer': {'settings': {'pomodoro': -1}}},
            {'timer': {'isRunning': True, 'deadline': None}},
            {'timer': {'dailyTotals': {'2026-10-02': {'focusSeconds': 'bad', 'completedSessions': 1}}}},
            {'timer': {'history': [{'focusSeconds': True}]}},
            {'norpad': {'notes': [{'id': 'a', 'title': {'bad': 'value'}}]}},
            {'norpad': {'notes': [{'id': 'a'}, {'id': 'a'}]}},
        ]:
            with self.subTest(invalid=invalid):
                self.assertEqual(client.put('/api/workspace/', {'revision': 1, 'data': invalid}, format='json').status_code, 400)
                self.assertEqual(client.get('/api/workspace/').data, {'revision': 1, 'data': valid, 'timerSessionDay': True})

    def test_register_rejects_non_text_password(self):
        client = APIClient(enforce_csrf_checks=True, HTTP_X_WORKSPACE_SCHEMA='norpad-v1')
        csrf = client.get('/api/auth/csrf/').data['csrfToken']
        for password in [[], {}, None]:
            response = client.post('/api/auth/register/', {'email': 'bad@example.com', 'nickname': 'bad', 'name': 'Bad', 'password': password}, format='json', HTTP_X_CSRFTOKEN=csrf)
            self.assertEqual(response.status_code, 400)
        self.assertEqual(client.post('/api/auth/register/', [], format='json', HTTP_X_CSRFTOKEN=csrf).status_code, 400)
        self.assertEqual(client.post('/api/auth/login/', {'password': []}, format='json', HTTP_X_CSRFTOKEN=csrf).status_code, 400)

    def register(self, email, nickname, role='STUDENT'):
        client = APIClient(enforce_csrf_checks=True, HTTP_X_WORKSPACE_SCHEMA='norpad-v1')
        csrf = client.get('/api/auth/csrf/').data['csrfToken']
        response = client.post('/api/auth/register/', {'email': email, 'nickname': nickname, 'name': 'Test Member', 'password': 'Strong-pass!2381', 'role': role}, format='json', HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['user']['role'], role)
        client.credentials(HTTP_AUTHORIZATION='Bearer ' + response.data['accessToken'], HTTP_X_CSRFTOKEN=csrf)
        return client

    @override_settings(TEACHER_REGISTRATION_OPEN=True, TEACHER_MODE_ENABLED=True)
    def test_role_is_persisted_and_not_changed_by_profile_or_login(self):
        teacher = self.register('teacher@example.com', 'teacher', 'TEACHER')
        self.assertEqual(teacher.get('/api/me/').data['role'], 'TEACHER')
        self.assertEqual(teacher.patch('/api/me/', {'role': 'STUDENT'}, format='json').data['role'], 'TEACHER')
        login = teacher.post('/api/auth/login/', {'email': 'teacher@example.com', 'password': 'Strong-pass!2381', 'role': 'STUDENT'}, format='json')
        self.assertEqual(login.data['user']['role'], 'TEACHER')
        self.assertEqual(teacher.post('/api/auth/refresh/').data['user']['role'], 'TEACHER')
        invalid = teacher.post('/api/auth/register/', {'email': 'invalid@example.com', 'nickname': 'invalid', 'name': 'Invalid', 'password': 'Strong-pass!2381', 'role': 'ADMIN'}, format='json')
        self.assertEqual(invalid.status_code, 400)

    def test_accounts_are_isolated_and_persistent(self):
        alice = self.register('alice@example.com', 'alice')
        bob = self.register('bob@example.com', 'bob')
        data = {'norpad': {'notes': [{'id': 'a', 'title': 'Private note'}], 'notebooks': []}, 'timer': {'history': [{'id': 's', 'focusSeconds': 900}]}}
        saved = alice.put('/api/workspace/', {'revision': 0, 'data': data}, format='json')
        self.assertEqual(saved.status_code, 200)
        bob_data = bob.get('/api/workspace/').data['data']
        self.assertEqual(len(bob_data['norpad']['notebooks']), 1)
        self.assertEqual(len(bob_data['norpad']['notes']), 4)
        self.assertNotIn('Private note', [note['title'] for note in bob_data['norpad']['notes']])
        self.assertEqual(alice.get('/api/workspace/').data['data'], data)
        self.assertEqual(alice.put('/api/workspace/', {'revision': 0, 'data': {}}, format='json').status_code, 409)
        self.assertTrue(alice.get('/api/me/').data['profile']['isPublic'])
        alice.patch('/api/me/', {'isPublic': False}, format='json')
        self.assertEqual(bob.get('/api/profiles/alice/').data, {'id': alice.get('/api/me/').data['id'], 'nickname': 'alice', 'isPublic': False})
        self.assertEqual(alice.patch('/api/me/', {'isPublic': True, 'bio': 'Learning'}, format='json').status_code, 200)
        self.assertEqual(bob.get('/api/profiles/alice/').data['focusSeconds'], 900)
        self.assertEqual(Workspace.objects.count(), 2)
        multipart = alice.patch('/api/me/', {'interests': '["Programming"]', 'socials': '{"github":"https://github.com/example"}', 'onboardingComplete': 'true'}, format='multipart')
        self.assertEqual(multipart.status_code, 200, multipart.data)
        self.assertEqual(multipart.data['profile']['interests'], ['Programming'])

    def test_password_login_logout_and_csrf(self):
        client = self.register('member@example.com', 'member')
        anonymous = APIClient(enforce_csrf_checks=True, HTTP_X_WORKSPACE_SCHEMA='norpad-v1')
        self.assertEqual(anonymous.get('/api/workspace/').status_code, 401)
        self.assertEqual(anonymous.post('/api/auth/login/', {'email': 'member@example.com', 'password': 'Strong-pass!2381'}, format='json').status_code, 403)
        csrf = anonymous.get('/api/auth/csrf/').data['csrfToken']
        bad = anonymous.post('/api/auth/login/', {'email': 'member@example.com', 'password': 'wrong'}, format='json', HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(bad.status_code, 401)
        good = anonymous.post('/api/auth/login/', {'email': 'member@example.com', 'password': 'Strong-pass!2381'}, format='json', HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(good.status_code, 200)
        token = anonymous.cookies['anordesk_refresh'].value
        self.assertEqual(anonymous.post('/api/auth/refresh/', HTTP_X_CSRFTOKEN=csrf).status_code, 200)
        anonymous.cookies['anordesk_refresh'] = token
        self.assertEqual(anonymous.post('/api/auth/refresh/', HTTP_X_CSRFTOKEN=csrf).status_code, 401)
        self.assertEqual(client.post('/api/auth/logout/').status_code, 204)
        self.assertEqual(client.post('/api/auth/refresh/').status_code, 401)
