from datetime import timedelta
import hashlib
import io
from unittest.mock import Mock, patch

from django.test import TransactionTestCase, override_settings
from django.utils import timezone

from .automatic_backup import BackupError, PREFIX, PrivateBackupStorage, run_backup
from .models import DatabaseBackupState


@override_settings(DATABASE_BACKUP_ENABLED=True, DATABASE_BACKUP_BUCKET='anordesk-backups',
                   DATABASE_BACKUP_RETENTION_DAYS=14, SUPABASE_URL='https://synthetic-project.supabase.co',
                   SUPABASE_SERVICE_ROLE_KEY='synthetic-server-only', SUPABASE_AVATAR_BUCKET='avatars')
class AutomaticBackupTests(TransactionTestCase):
    def test_daily_upload_is_verified_before_success_and_skips_duplicate_runs(self):
        data = b'synthetic-private-backup'
        with patch('core.automatic_backup.PrivateBackupStorage') as storage, patch('core.automatic_backup.create_backup') as create:
            create.return_value = io.BytesIO(data), len(data), hashlib.sha256(data).hexdigest()
            self.assertTrue(run_backup())
            state = DatabaseBackupState.objects.get()
            storage.return_value.verify.assert_called_once_with(state.object_name, len(data), state.sha256)
            self.assertEqual(storage.return_value.upload.call_count, 2)
            self.assertTrue(state.last_success)
            self.assertIsNone(state.lease_until)
            self.assertEqual(state.error, '')
            self.assertFalse(run_backup())
            self.assertFalse(run_backup(force=True), 'manual double-click is rate limited too')
            self.assertEqual(create.call_count, 1)
            state.last_success -= timedelta(days=2)
            state.last_attempt -= timedelta(days=2)
            state.save()
            create.return_value = io.BytesIO(data), len(data), hashlib.sha256(data).hexdigest()
            self.assertTrue(run_backup(), 'wake-up catches up after a sleeping server')

    def test_failed_verification_keeps_previous_success_and_never_deletes_old_backups(self):
        previous = timezone.now()-timedelta(days=2)
        DatabaseBackupState.objects.create(last_success=previous, object_name='old', sha256='a'*64)
        with patch('core.automatic_backup.PrivateBackupStorage') as storage, patch('core.automatic_backup.create_backup') as create:
            create.return_value = io.BytesIO(b'archive'), 7, 'b'*64
            storage.return_value.verify.side_effect = BackupError('verification_failed')
            self.assertFalse(run_backup())
            storage.return_value.retain.assert_not_called()
            state = DatabaseBackupState.objects.get()
            self.assertEqual(state.last_success, previous)
            self.assertEqual(state.object_name, 'old')
            self.assertEqual(state.error, 'verification_failed')
            self.assertIsNone(state.lease_token)

    def test_live_lease_prevents_another_process_from_creating_a_second_snapshot(self):
        DatabaseBackupState.objects.create(lease_until=timezone.now()+timedelta(minutes=5))
        with patch('core.automatic_backup.create_backup') as create:
            self.assertFalse(run_backup(force=True))
            create.assert_not_called()

    def test_cleanup_failure_does_not_erase_a_verified_receipt(self):
        with patch('core.automatic_backup.PrivateBackupStorage') as storage, patch('core.automatic_backup.create_backup') as create:
            create.return_value = io.BytesIO(b'archive'), 7, 'b'*64
            storage.return_value.retain.side_effect = BackupError('retention_failed')
            self.assertTrue(run_backup())
            state = DatabaseBackupState.objects.get()
            self.assertTrue(state.last_success)
            self.assertEqual(state.cleanup_error, 'retention_failed')
            self.assertEqual(state.error, '')

    def test_disabled_feature_never_creates_state_or_calls_storage(self):
        with override_settings(DATABASE_BACKUP_ENABLED=False), patch('core.automatic_backup.PrivateBackupStorage') as storage:
            self.assertFalse(run_backup())
            storage.assert_not_called()
            self.assertFalse(DatabaseBackupState.objects.exists())

    def test_public_or_avatar_bucket_is_rejected_before_upload(self):
        storage = PrivateBackupStorage()
        with patch('core.automatic_backup.requests.request', return_value=Mock(status_code=200, json=lambda: {'public': True})):
            with self.assertRaisesMessage(BackupError, 'unsafe_bucket'):
                storage.ensure_private()
        with override_settings(DATABASE_BACKUP_BUCKET='avatars'):
            with self.assertRaisesMessage(BackupError, 'unsafe_bucket'):
                PrivateBackupStorage()

    def test_new_bucket_is_created_private_and_redirects_are_never_followed(self):
        with patch('core.automatic_backup.requests.request') as request:
            request.side_effect = [Mock(status_code=404), Mock(status_code=201), Mock(status_code=200, json=lambda: {'public': False})]
            PrivateBackupStorage().ensure_private()
            self.assertEqual(request.call_args_list[1].kwargs['json']['public'], False)
            self.assertTrue(all(call.kwargs['allow_redirects'] is False for call in request.call_args_list))

    def test_supabase_wrapped_missing_bucket_and_concurrent_creation_are_handled(self):
        with patch('core.automatic_backup.requests.request') as request:
            request.side_effect = [
                Mock(status_code=400, json=lambda: {'statusCode': '404', 'error': 'Bucket not found', 'message': 'Bucket not found'}),
                Mock(status_code=400, json=lambda: {'statusCode': '409', 'error': 'Duplicate'}),
                Mock(status_code=200, json=lambda: {'public': False}),
            ]
            PrivateBackupStorage().ensure_private()
            self.assertEqual(request.call_args_list[1].args[0], 'POST')
        with patch('core.automatic_backup.requests.request', return_value=Mock(status_code=400,
                json=lambda: {'statusCode': '403', 'message': 'Permission denied'})) as request:
            with self.assertRaisesMessage(BackupError, 'bucket_access_http_400'):
                PrivateBackupStorage().ensure_private()
            self.assertEqual(request.call_count, 1, 'permission rejection must not trigger bucket creation')

    def test_download_checks_actual_bytes_not_just_provider_metadata(self):
        response = Mock(status_code=200, iter_content=lambda _: iter([b'corrupted']))
        with patch('core.automatic_backup.requests.request', return_value=response):
            with self.assertRaisesMessage(BackupError, 'verification_failed'):
                PrivateBackupStorage().verify(PREFIX+'test', 9, hashlib.sha256(b'original!').hexdigest())
            response.close.assert_called_once()

    def test_retention_only_deletes_old_owned_files_and_preserves_at_least_seven_archives(self):
        names = [f'202001{i:02}T000000Z-{"a"*32}.json.gz' for i in range(1, 11)]
        rows = [{'name': path} for name in names for path in (name, name+'.sha256')] + [{'name': '../unrelated'}, {'name': 'avatar.webp'}]
        storage = PrivateBackupStorage()
        with patch.object(storage, 'request') as request:
            request.side_effect = [Mock(status_code=200, json=lambda: rows), Mock(status_code=200)]
            storage.retain(PREFIX+names[-1])
            deleted = request.call_args_list[-1].kwargs['json']['prefixes']
            self.assertEqual(deleted, [item for name in reversed(names[:3]) for item in (PREFIX+name, PREFIX+name+'.sha256')])

    def test_provider_errors_are_redacted_and_oversized_archives_are_not_uploaded(self):
        with patch('core.automatic_backup.PrivateBackupStorage', side_effect=ValueError('private-password')):
            with self.assertLogs('core.automatic_backup', level='WARNING') as captured:
                self.assertFalse(run_backup())
            self.assertNotIn('private-password', ''.join(captured.output))
            self.assertEqual(DatabaseBackupState.objects.get().error, 'backup_failed')
        DatabaseBackupState.objects.all().delete()
        with patch('core.automatic_backup.PrivateBackupStorage') as storage, patch('core.automatic_backup.create_backup', return_value=(io.BytesIO(), 51*1024*1024, 'a'*64)):
            self.assertFalse(run_backup())
            storage.return_value.upload.assert_not_called()
            self.assertEqual(DatabaseBackupState.objects.get().error, 'archive_too_large')
