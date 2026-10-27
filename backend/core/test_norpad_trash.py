from copy import deepcopy
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from .models import Profile, Workspace, WorkspaceArchive


@override_settings(GOOGLE_AUTH_ONLY=False)
class NorPadTrashTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user(username='trash-owner')
        Profile.objects.create(user=self.user, nickname='trash-owner')
        self.workspace = Workspace.objects.get(user=self.user)
        self.book = {'id': 'book', 'title': 'My notebook', 'createdAt': 1}
        self.notes = [{'id': str(i), 'title': f'Page {i}', 'content': 'PRIVATE rich text ' + str(i), 'notebookId': 'book', 'createdAt': 1, 'updatedAt': 2} for i in range(2)]
        self.workspace.data = {'norpad': {'notebooks': [self.book], 'notes': self.notes, 'activeNoteId': '0', 'activeNotebookId': 'book'}, 'timer': {'history': []}}
        self.workspace.save()
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_authenticate(self.user)
        token = self.client.get('/api/auth/csrf/').data['csrfToken']
        self.client.credentials(HTTP_X_CSRFTOKEN=token)

    def revision(self):
        self.workspace.refresh_from_db()
        return self.workspace.revision

    def move(self, kind='NOTEBOOK', object_id='book'):
        return self.client.post('/api/norpad/trash/move/', {'kind': kind, 'objectId': object_id, 'revision': self.revision()}, format='json')

    def listing(self):
        response = self.client.get('/api/norpad/trash/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        return response.data

    def act(self, row, permanent=False, revision=None):
        method = self.client.delete if permanent else self.client.post
        return method(f'/api/norpad/trash/{row}/', {'revision': self.revision() if revision is None else revision}, format='json')

    def test_notebook_and_pages_move_and_restore_together_without_schema_changes(self):
        self.book['color'] = '#22d3ee'
        self.workspace.data['norpad']['notebooks'] = [self.book]
        self.workspace.save()
        self.assertEqual(self.move().status_code, 200)
        self.assertEqual(self.workspace.data['norpad']['notes'], self.notes)  # instance refresh is explicit
        listed = self.listing()
        self.assertEqual(listed['count'], 1)
        self.assertEqual(listed['items'][0]['kind'], 'NOTEBOOK')
        self.assertNotIn('PRIVATE', str(listed))
        self.assertEqual(self.act(listed['items'][0]['id']).status_code, 200)
        self.workspace.refresh_from_db()
        self.assertEqual(self.workspace.data['norpad']['notebooks'], [self.book])
        self.assertEqual(self.workspace.data['norpad']['notes'], self.notes)
        self.assertEqual(self.listing()['count'], 0)
        self.assertEqual(WorkspaceArchive.objects.filter(workspace=self.workspace).count(), 0)

    def test_independently_deleted_page_is_not_swallowed_by_later_notebook_deletion(self):
        self.assertEqual(self.move('NOTE', '0').status_code, 200)
        self.assertEqual(self.move().status_code, 200)
        listed = self.listing()['items']
        self.assertEqual(len(listed), 2)
        page = next(item for item in listed if item['kind'] == 'NOTE')
        book = next(item for item in listed if item['kind'] == 'NOTEBOOK')
        self.assertEqual(self.act(page['id']).status_code, 200)
        self.workspace.refresh_from_db()
        self.assertIsNone(self.workspace.data['norpad']['notes'][0]['notebookId'])
        self.assertEqual(self.act(book['id']).status_code, 200)
        self.workspace.refresh_from_db()
        restored = {note['id']: note for note in self.workspace.data['norpad']['notes']}
        self.assertEqual(restored['0']['content'], self.notes[0]['content'])
        self.assertEqual(restored['1']['notebookId'], 'book')

    def test_previous_archive_versions_do_not_reappear_after_restore(self):
        WorkspaceArchive.objects.create(workspace=self.workspace, kind='NOTE', object_id='old', payload={'id': 'old', 'title': 'Older', 'content': 'old text'}, source_revision=0)
        newer = WorkspaceArchive.objects.create(workspace=self.workspace, kind='NOTE', object_id='old', payload={'id': 'old', 'title': 'Newer', 'content': 'new text'}, source_revision=1)
        self.assertEqual([row['title'] for row in self.listing()['items']], ['Newer'])
        self.assertEqual(self.act(newer.pk).status_code, 200)
        self.assertEqual(self.listing()['count'], 0)
        self.workspace.refresh_from_db()
        self.assertEqual(self.workspace.data['norpad']['notes'][-1]['content'], 'new text')

    def test_foreign_archive_ids_never_allow_read_restore_or_delete(self):
        other = get_user_model().objects.create_user(username='trash-other')
        workspace = Workspace.objects.get(user=other)
        foreign = WorkspaceArchive.objects.create(workspace=workspace, kind='NOTE', object_id='foreign', payload={'id': 'foreign', 'content': 'OTHER PRIVATE TEXT'}, source_revision=0)
        self.assertEqual(self.listing()['count'], 0)
        self.assertEqual(self.act(foreign.pk).status_code, 404)
        self.assertEqual(self.act(foreign.pk, True).status_code, 404)
        self.assertTrue(WorkspaceArchive.objects.filter(pk=foreign.pk).exists())

    def test_authentication_and_csrf_required_for_changes(self):
        anonymous = APIClient()
        self.assertEqual(anonymous.get('/api/norpad/trash/').status_code, 401)
        self.assertEqual(anonymous.post('/api/norpad/trash/move/', {}, format='json').status_code, 401)
        self.client.credentials()
        self.assertEqual(self.move().status_code, 403)
        self.assertEqual(WorkspaceArchive.objects.filter(workspace=self.workspace).count(), 0)
        self.assertEqual(self.act(1).status_code, 403)
        self.assertEqual(self.act(1, permanent=True).status_code, 403)

    def test_stale_revision_cannot_delete_or_restore_over_new_edits(self):
        self.assertEqual(self.move('NOTE', '0').status_code, 200)
        row = self.listing()['items'][0]['id']
        self.assertEqual(self.act(row, revision=0).status_code, 409)
        response = self.client.post('/api/norpad/trash/move/', {'kind': 'NOTEBOOK', 'objectId': 'book', 'revision': 0}, format='json')
        self.assertEqual(response.status_code, 409)
        self.workspace.refresh_from_db()
        self.assertEqual(len(self.workspace.data['norpad']['notebooks']), 1)

    def test_permanent_group_delete_does_not_touch_live_notes_or_timer_archives(self):
        timer = WorkspaceArchive.objects.create(workspace=self.workspace, kind='TIMER_SESSION', object_id='timer', payload={}, source_revision=0)
        self.assertEqual(self.move().status_code, 200)
        row = self.listing()['items'][0]['id']
        self.assertEqual(self.act(row, permanent=True).status_code, 200)
        self.assertEqual(self.listing()['count'], 0)
        self.assertEqual(WorkspaceArchive.objects.all_with_deleted().filter(workspace=self.workspace).count(), 1)
        self.assertTrue(WorkspaceArchive.objects.filter(pk=timer.pk).exists())
        self.assertEqual(self.act(row).status_code, 404)

    def test_archive_of_a_live_id_cannot_overwrite_its_current_content(self):
        row = WorkspaceArchive.objects.create(workspace=self.workspace, kind='NOTE', object_id='0', payload={**self.notes[0], 'content': 'obsolete'}, source_revision=0)
        self.assertEqual(self.listing()['count'], 0)
        self.assertEqual(self.act(row.pk).status_code, 404)
        self.workspace.refresh_from_db()
        self.assertEqual(self.workspace.data['norpad']['notes'][0]['content'], self.notes[0]['content'])

    def test_old_client_deletions_are_available_and_restores_use_normal_workspace_sync(self):
        data = deepcopy(self.workspace.data)
        data['norpad']['notes'] = data['norpad']['notes'][1:]
        response = self.client.put('/api/workspace/', {'data': data, 'revision': 0}, format='json', HTTP_X_WORKSPACE_SCHEMA='norpad-v1')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.act(self.listing()['items'][0]['id']).status_code, 200)
        legacy = self.client.get('/api/workspace/').data['data']['nestpad']
        self.assertEqual({note['id'] for note in legacy['notes']}, {'0', '1'})

    def test_trash_is_paginated_and_does_not_return_full_note_content(self):
        WorkspaceArchive.objects.bulk_create([WorkspaceArchive(workspace=self.workspace, kind='NOTE', object_id=f'archive-{i}', payload={'id': f'archive-{i}', 'title': str(i), 'content': 'PRIVATE'}, source_revision=0) for i in range(120)])
        first = self.listing()
        self.assertEqual(first['count'], 120)
        self.assertEqual(len(first['items']), 100)
        second = self.client.get(f"/api/norpad/trash/?before={first['next']}").data
        self.assertEqual(len(second['items']), 20)
        self.assertFalse({row['id'] for row in first['items']} & {row['id'] for row in second['items']})
        self.assertNotIn('PRIVATE', str(first))
        self.assertEqual(self.client.get('/api/norpad/trash/?before=-1').status_code, 400)

    def test_page_color_survives_individual_and_notebook_restore(self):
        self.notes[0]['color'] = '#22d3ee'
        self.workspace.save()
        self.assertEqual(self.move('NOTE', '0').status_code, 200)
        self.assertEqual(self.act(self.listing()['items'][0]['id']).status_code, 200)
        self.workspace.refresh_from_db()
        self.assertEqual(next(n for n in self.workspace.data['norpad']['notes'] if n['id'] == '0')['color'], '#22d3ee')
        self.assertEqual(self.move().status_code, 200)
        self.assertEqual(self.act(self.listing()['items'][0]['id']).status_code, 200)
        self.workspace.refresh_from_db()
        self.assertEqual(next(n for n in self.workspace.data['norpad']['notes'] if n['id'] == '0')['color'], '#22d3ee')

    def test_page_color_is_validated_in_workspace_updates(self):
        data = deepcopy(self.workspace.data)
        data['norpad']['notes'][0]['color'] = '#60A5FA'
        self.assertEqual(self.client.put('/api/workspace/', {'data': data, 'revision': self.revision()}, format='json', HTTP_X_WORKSPACE_SCHEMA='norpad-v1').status_code, 200)
        for color in ['url(https://example.invalid)', None, '#123', 1]:
            data['norpad']['notes'][0]['color'] = color
            self.assertEqual(self.client.put('/api/workspace/', {'data': data, 'revision': self.revision()}, format='json', HTTP_X_WORKSPACE_SCHEMA='norpad-v1').status_code, 400)

    def test_empty_removes_all_pages_and_archived_versions_but_preserves_live_and_foreign_data(self):
        timer = WorkspaceArchive.objects.create(workspace=self.workspace, kind='TIMER_SESSION', object_id='timer', payload={}, source_revision=0)
        live = WorkspaceArchive.objects.create(workspace=self.workspace, kind='NOTE', object_id='0', payload=self.notes[0], source_revision=0)
        foreign_owner = get_user_model().objects.create_user(username='foreign-trash')
        foreign = WorkspaceArchive.objects.create(workspace=Workspace.objects.get(user=foreign_owner), kind='NOTE', object_id='other', payload={}, source_revision=0)
        rows = [WorkspaceArchive(workspace=self.workspace, kind='NOTE', object_id=f'deleted-{i}', payload={'id': f'deleted-{i}'}, source_revision=0) for i in range(120)]
        WorkspaceArchive.objects.bulk_create(rows)
        WorkspaceArchive.objects.create(workspace=self.workspace, kind='NOTE', object_id='deleted-0', payload={}, source_revision=1)
        before = deepcopy(self.workspace.data)
        revision = self.revision()
        response = self.client.delete('/api/norpad/trash/empty/', {'revision': revision}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['revision'], revision + 1)
        self.assertEqual(self.listing()['count'], 0)
        self.assertTrue(WorkspaceArchive.objects.filter(pk=timer.pk).exists())
        self.assertTrue(WorkspaceArchive.objects.filter(pk=live.pk).exists())
        self.assertTrue(WorkspaceArchive.objects.filter(pk=foreign.pk).exists())
        self.assertEqual(WorkspaceArchive.objects.all_with_deleted().filter(workspace=self.workspace).count(), 2)
        self.workspace.refresh_from_db()
        self.assertEqual(self.workspace.data, before)

    def test_empty_includes_notebook_children_and_checks_revision_csrf_and_request_shape(self):
        self.assertEqual(self.move().status_code, 200)
        for body in [{}, {'revision': True}, {'revision': self.revision(), 'other': 1}]:
            self.assertEqual(self.client.delete('/api/norpad/trash/empty/', body, format='json').status_code, 400)
        self.assertEqual(self.client.delete('/api/norpad/trash/empty/', {'revision': 0}, format='json').status_code, 409)
        self.assertEqual(self.listing()['count'], 1)
        self.assertEqual(self.client.delete('/api/norpad/trash/empty/', {'revision': self.revision()}, format='json').status_code, 200)
        self.assertEqual(WorkspaceArchive.objects.all_with_deleted().filter(workspace=self.workspace).count(), 0)
        self.client.credentials()
        self.assertEqual(self.client.delete('/api/norpad/trash/empty/', {'revision': self.revision()}, format='json').status_code, 403)
        self.assertEqual(APIClient().delete('/api/norpad/trash/empty/', {'revision': 0}, format='json').status_code, 401)
