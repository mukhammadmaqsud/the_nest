import json
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from .models import Workspace


class RichNoteCompatibilityTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(username='rich-note-reader')
        self.api = APIClient()
        self.api.force_authenticate(self.user)
        self.api.defaults['HTTP_X_WORKSPACE_SCHEMA'] = 'norpad-v1'
        self.document = {'type': 'doc', 'content': [{'type': 'details', 'attrs': {'open': False}, 'content': [
            {'type': 'detailsSummary', 'content': [{'type': 'text', 'text': 'Python'}]},
            {'type': 'detailsContent', 'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': 'Retain this body', 'marks': [{'type': 'textColor', 'attrs': {'color': '#60a5fa'}}]}]}]},
        ]}]}
        workspace = Workspace.objects.get(user=self.user)
        workspace.data['norpad']['notes'][0]['content'] = json.dumps(self.document)
        workspace.save()
        self.original = workspace.data['norpad']['notes'][0]['content']

    def test_old_client_can_read_all_text_and_save_other_fields_without_losing_format(self):
        response = self.api.get('/api/workspace/')
        self.assertEqual(response['X-NorPad-Features'], 'rich-v1')
        note = response.data['data']['norpad']['notes'][0]
        readable = json.loads(note['content'])
        self.assertEqual(readable['content'][0]['type'], 'blockquote')
        self.assertIn('Retain this body', note['content'])
        note['title'] = 'A title edited on an older client'
        saved = self.api.put('/api/workspace/', response.data, format='json')
        self.assertEqual(saved.status_code, 200)
        actual = Workspace.objects.get(user=self.user).data['norpad']['notes'][0]
        self.assertEqual(actual['content'], self.original)
        self.assertEqual(actual['title'], note['title'])

    def test_old_client_cannot_replace_new_content_with_a_lossy_edit(self):
        response = self.api.get('/api/workspace/')
        response.data['data']['norpad']['notes'][0]['content'] = 'Old editor replaced unknown nodes'
        saved = self.api.put('/api/workspace/', response.data, format='json')
        self.assertEqual(saved.status_code, 400)
        self.assertEqual(saved.data['code'], 'norpad_update_required')
        self.assertEqual(Workspace.objects.get(user=self.user).data['norpad']['notes'][0]['content'], self.original)

    def test_capable_client_roundtrips_and_edits_color_code_and_folded_content(self):
        self.api.defaults['HTTP_X_NORPAD_FEATURES'] = 'rich-v1'
        response = self.api.get('/api/workspace/')
        content = json.loads(response.data['data']['norpad']['notes'][0]['content'])
        self.assertEqual(content, self.document)
        content['content'].append({'type': 'codeBlock', 'content': [{'type': 'text', 'text': 'print("hello")'}]})
        response.data['data']['norpad']['notes'][0]['content'] = json.dumps(content)
        self.assertEqual(self.api.put('/api/workspace/', response.data, format='json').status_code, 200)
        self.assertEqual(json.loads(Workspace.objects.get(user=self.user).data['norpad']['notes'][0]['content']), content)
