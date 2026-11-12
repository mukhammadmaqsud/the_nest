import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from django.contrib.auth import get_user_model
from django.core.cache import caches
from django.core.management import call_command, CommandError
from django.test import TransactionTestCase, override_settings
from unittest.mock import patch
from rest_framework.test import APIClient
from messaging.models import DirectConversation, Message
from .database_backup import create_backup
from .models import Profile, GoogleIdentity, Workspace, WorkspaceArchive, RubyConversation, RubyStudyTurn
from .views import session_response


@override_settings(OWNER_CONSOLE_EMAILS=['backup-owner@example.invalid'], CHANNEL_LAYERS={}, GOOGLE_AUTH_ONLY=False)
class DatabaseBackupTests(TransactionTestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_user(username='backup-owner', email='backup-owner@example.invalid')
        Profile.objects.create(user=self.owner, nickname='backup-owner', name='Owner')
        GoogleIdentity.objects.create(user=self.owner, subject='synthetic-backup-owner')
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get('/api/auth/csrf/').data['csrfToken'])
        self.client.cookies.update(session_response(self.owner, provider='google').cookies)
        self.url = '/api/auth/owner-console/system/'

    def test_private_download_requires_csrf_and_acknowledgement_and_hides_secrets(self):
        self.assertEqual(APIClient().get(self.url).status_code, 404)
        response = self.client.get(self.url)
        self.assertContains(response, 'Server va zaxira nusxa')
        with override_settings(GEMINI_API_KEY='synthetic-private-provider-key'):
            self.assertNotContains(self.client.get(self.url), 'synthetic-private-provider-key')
        self.client.credentials()
        self.assertEqual(self.client.post(self.url, {'private_storage': 'on'}).status_code, 403)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
        self.assertEqual(self.client.post(self.url, {}).status_code, 200)
        response = self.client.post(self.url, {'private_storage': 'on'})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.assertTrue(response['Content-Disposition'].startswith('attachment;'))
        body = b''.join(response.streaming_content)
        self.assertEqual(hashlib.sha256(body).hexdigest(), response['X-Backup-SHA256'])
        records = json.loads(gzip.decompress(body))
        self.assertTrue(any(row['model'] == 'auth.user' for row in records))
        self.assertFalse(any(row['model'] in ('core.accountdevice', 'sessions.session') for row in records))
        self.assertTrue(all(row['fields']['token'] == '' for row in records if row['model'] == 'token_blacklist.outstandingtoken'))
        response.close()

    def test_ruddy_diagnostic_is_owner_only_csrf_protected_and_not_a_backup(self):
        payload = {'action': 'ruddy_check', 'private_storage': 'on'}
        with patch('core.ruddy_runtime.runtime_check', return_value={'code': 'ai_model', 'message': 'Model topilmadi'}) as checked, patch('core.database_backup.create_backup') as backup:
            self.assertEqual(APIClient().post(self.url, payload).status_code, 404)
            self.client.credentials()
            self.assertEqual(self.client.post(self.url, payload).status_code, 403)
            checked.assert_not_called()
            self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
            response = self.client.post(self.url, payload)
            self.assertContains(response, 'ai_model')
            self.assertEqual(response['Cache-Control'], 'private, no-store')
            backup.assert_not_called()
            checked.assert_called_once_with()

    def test_messenger_diagnostic_is_owner_only_csrf_protected_and_cannot_start_a_backup(self):
        payload = {'action': 'messenger_check', 'private_storage': 'on'}
        self.assertEqual(APIClient().post(self.url, payload).status_code, 404)
        with patch('messaging.runtime_checks.runtime_checks', return_value={
            'commit': '1234567', 'interface': 'WSGI', 'websocket_valid': True,
            'origin_allowed': True, 'request_limits': True,
            'checks': [{'name': 'Redis aloqa', 'code': 'redis_quota'}],
        }) as checked, patch('core.database_backup.create_backup') as backup:
            self.client.credentials()
            self.assertEqual(self.client.post(self.url, payload).status_code, 403)
            checked.assert_not_called()
            self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
            response = self.client.post(self.url, payload)
            self.assertContains(response, 'redis_quota')
            self.assertEqual(response['Cache-Control'], 'private, no-store')
            self.assertNotIn('Content-Disposition', response)
            checked.assert_called_once_with('WSGI')
            backup.assert_not_called()

    def test_backup_preserves_soft_trash_and_cyclic_chat_references_and_restores_in_isolated_database(self):
        peer = get_user_model().objects.create_user(username='backup-peer', email='backup-peer@example.invalid')
        Profile.objects.create(user=peer, nickname='backup-peer', is_deleted=True)
        workspace = Workspace._base_manager.get(user=peer)
        workspace.data = {'norpad': {'notes': [{'id': 'note-1', 'title': 'Private note'}]}, 'timer': {'history': [{'focusSeconds': 75}]}}
        workspace.is_deleted = True
        workspace.save()
        WorkspaceArchive.objects.create(workspace=workspace, kind='NOTE', object_id='archived-note', source_revision=1, payload={'content': 'Saved trash'}, is_deleted=True)
        chat = RubyConversation.objects.create(user=peer, title='AI lesson', is_deleted=True)
        RubyStudyTurn.objects.create(conversation=chat, mode='general', language='uz', prompt='Saved question', reply={'title': 'Answer'}, status='COMPLETE', note_context={'id': 'note-1', 'title': 'Notes', 'text': 'Explicitly attached text', 'truncated': False})
        first, second = sorted((self.owner.pk, peer.pk))
        conversation = DirectConversation.objects.create(member_one_id=first, member_two_id=second)
        message = Message.objects.create(conversation=conversation, sender=peer, body='Saved message')
        conversation.pinned_message = conversation.last_message = message
        conversation.save()
        with tempfile.TemporaryDirectory(prefix='anordesk-restore-check-') as folder:
            fixture = Path(folder) / 'backup.json.gz'
            output, size, digest = create_backup()
            fixture.write_bytes(output.read()); output.close(); fixture.chmod(0o600)
            self.assertEqual(fixture.stat().st_size, size)
            self.assertEqual(hashlib.sha256(fixture.read_bytes()).hexdigest(), digest)
            env = {**os.environ, 'DATABASE_URL': f'sqlite:///{folder}/restored.sqlite3', 'DJANGO_DEBUG': '1'}
            script = '''
import os, django
os.environ['DJANGO_SETTINGS_MODULE']='config.settings'; django.setup()
from django.core.management import call_command
from django.contrib.auth import get_user_model
from core.models import Profile,Workspace,WorkspaceArchive,RubyStudyTurn
from messaging.models import DirectConversation
call_command('migrate',verbosity=0)
call_command('loaddata',os.environ['ANORDESK_TEST_BACKUP'],verbosity=0)
peer=get_user_model().objects.get(username='backup-peer')
assert Profile._base_manager.get(user=peer).is_deleted
assert Workspace._base_manager.get(user=peer).data['timer']['history'][0]['focusSeconds']==75
assert WorkspaceArchive._base_manager.get().payload['content']=='Saved trash'
assert RubyStudyTurn.objects.get().prompt=='Saved question'
assert RubyStudyTurn.objects.get().note_context['text']=='Explicitly attached text'
assert DirectConversation.objects.get().pinned_message.body=='Saved message'
assert not peer.account_devices.exists()
'''
            script = script.replace("call_command('loaddata',os.environ['ANORDESK_TEST_BACKUP'],verbosity=0)", "call_command('restore_database',input=os.environ['ANORDESK_TEST_BACKUP'],sha256=os.environ['ANORDESK_TEST_SHA256'],confirm_empty_database=True,verbosity=0)")
            script += "\nfrom rest_framework_simplejwt.token_blacklist.models import OutstandingToken\nassert all(hasattr(token,'blacklistedtoken') and token.token=='' for token in OutstandingToken.objects.all())\n"
            env['ANORDESK_TEST_BACKUP'] = str(fixture)
            env['ANORDESK_TEST_SHA256'] = digest
            restored = subprocess.run([sys.executable, '-c', script], cwd=Path(__file__).resolve().parents[1], env=env, capture_output=True, text=True, timeout=90)
            self.assertEqual(restored.returncode, 0, restored.stderr[-3000:])

    def test_management_backup_uses_private_files_and_refuses_overwrite(self):
        with tempfile.TemporaryDirectory() as folder:
            destination = Path(folder) / 'backup.json.gz'
            call_command('backup_database', output=str(destination), stdout=io.StringIO())
            self.assertEqual(destination.stat().st_mode & 0o777, 0o600)
            digest = Path(str(destination)+'.sha256').read_text().split()[0]
            self.assertEqual(hashlib.sha256(destination.read_bytes()).hexdigest(), digest)
            with self.assertRaises(CommandError):
                call_command('backup_database', output=str(destination), stdout=io.StringIO())
            with self.assertRaisesMessage(CommandError, 'checksum does not match'):
                call_command('restore_database', input=str(destination), sha256='0'*64, confirm_empty_database=True, stdout=io.StringIO())
            with self.assertRaisesMessage(CommandError, 'Destination is not empty'):
                call_command('restore_database', input=str(destination), sha256=digest, confirm_empty_database=True, stdout=io.StringIO())
            self.assertTrue(get_user_model().objects.filter(pk=self.owner.pk).exists())
