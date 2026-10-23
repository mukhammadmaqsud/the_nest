from copy import deepcopy
from importlib import import_module
from django.apps import apps
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Workspace, WorkspaceArchive
from .workspace_schema import legacy_workspace, LEGACY_PAD_KEY, LEGACY_GUIDE_ID


class BrandMigrationTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='brand-test')
        self.workspace = Workspace.objects.get(user=self.user)
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_new_and_existing_clients_share_one_workspace_without_data_loss(self):
        data = {'norpad': {'notes': [{'id': 'a', 'title': 'Private', 'content': 'Phone text', 'notebookId': None}], 'notebooks': []}, 'timer': {'dailyGoalMinutes': 180}}
        response = self.client.put('/api/workspace/', {'data': data, 'revision': self.workspace.revision}, format='json', HTTP_X_WORKSPACE_SCHEMA='norpad-v1')
        self.assertEqual(response.status_code, 200)
        self.assertIn('norpad', response.data['data'])
        old = self.client.get('/api/workspace/').data
        self.assertEqual(old['data'][LEGACY_PAD_KEY]['notes'][0]['content'], 'Phone text')
        old['data'][LEGACY_PAD_KEY]['notes'][0]['content'] = 'Desktop text'
        result = self.client.put('/api/workspace/', old, format='json')
        self.assertEqual(result.status_code, 200)
        current = self.client.get('/api/workspace/', HTTP_X_WORKSPACE_SCHEMA='norpad-v1').data
        self.assertEqual(current['data']['norpad']['notes'][0]['content'], 'Desktop text')
        self.workspace.refresh_from_db()
        self.assertNotIn(LEGACY_PAD_KEY, self.workspace.data)
        self.assertEqual(WorkspaceArchive.objects.filter(workspace=self.workspace, object_id='a').count(), 0)

    def test_database_migration_preserves_drafts_and_is_repeatable(self):
        note = {'id': 'a', 'title': 'My own title', 'content': 'Do not change personal writing', 'notebookId': LEGACY_GUIDE_ID}
        self.workspace.data = legacy_workspace({'norpad': {'notes': [note], 'notebooks': [{'id': LEGACY_GUIDE_ID, 'title': 'Guide'}], 'activeNoteId': 'a', 'activeNotebookId': LEGACY_GUIDE_ID}, 'timer': {'dailyGoalMinutes': 180}})
        self.workspace.save()
        migration = import_module('core.migrations.0007_norpad_brand')
        migration.rebrand_workspace(apps, None)
        self.workspace.refresh_from_db()
        pad = self.workspace.data['norpad']
        self.assertEqual(pad['notes'][0]['content'], note['content'])
        self.assertEqual(pad['notes'][0]['title'], note['title'])
        self.assertEqual(pad['notes'][0]['notebookId'], 'norpad-guide-v1')
        self.assertEqual(pad['activeNoteId'], 'a')
        self.assertEqual(pad['activeNotebookId'], 'norpad-guide-v1')
        self.assertEqual(self.workspace.data['timer']['dailyGoalMinutes'], 180)
        saved, revision = deepcopy(self.workspace.data), self.workspace.revision
        migration.rebrand_workspace(apps, None)
        self.workspace.refresh_from_db()
        self.assertEqual(self.workspace.data, saved)
        self.assertEqual(self.workspace.revision, revision)

    def test_notebook_colors_round_trip_and_reset_with_old_and_current_clients(self):
        book = {'id': 'colored', 'title': 'Lessons', 'createdAt': 1, 'color': '#22d3ee'}
        data = {'norpad': {'notebooks': [book], 'notes': []}}
        saved = self.client.put('/api/workspace/', {'data': data, 'revision': self.workspace.revision}, format='json', HTTP_X_WORKSPACE_SCHEMA='norpad-v1')
        self.assertEqual(saved.status_code, 200)
        old = self.client.get('/api/workspace/').data
        self.assertEqual(old['data'][LEGACY_PAD_KEY]['notebooks'][0]['color'], '#22d3ee')
        old['data'][LEGACY_PAD_KEY]['notebooks'][0]['title'] = 'Renamed on another device'
        self.assertEqual(self.client.put('/api/workspace/', old, format='json').status_code, 200)
        current = self.client.get('/api/workspace/', HTTP_X_WORKSPACE_SCHEMA='norpad-v1').data
        self.assertEqual(current['data']['norpad']['notebooks'][0]['color'], '#22d3ee')
        del current['data']['norpad']['notebooks'][0]['color']
        self.assertEqual(self.client.put('/api/workspace/', current, format='json', HTTP_X_WORKSPACE_SCHEMA='norpad-v1').status_code, 200)
        self.workspace.refresh_from_db()
        self.assertNotIn('color', self.workspace.data['norpad']['notebooks'][0])

    def test_invalid_notebook_colors_do_not_replace_saved_content(self):
        initial = deepcopy(self.workspace.data)
        for color in ['#fff', 'red', None, 123, {}, '#12345678', 'url(https://example.invalid)', '#123456\n']:
            with self.subTest(color=color):
                data = {'norpad': {'notebooks': [{'id': 'bad', 'title': 'Invalid', 'color': color}], 'notes': []}}
                result = self.client.put('/api/workspace/', {'data': data, 'revision': self.workspace.revision}, format='json', HTTP_X_WORKSPACE_SCHEMA='norpad-v1')
                self.assertEqual(result.status_code, 400)
                self.workspace.refresh_from_db()
                self.assertEqual(self.workspace.data, initial)
