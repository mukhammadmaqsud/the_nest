from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
import requests
from rest_framework.test import APIClient

from core.avatar_storage import AvatarStorage, AvatarStorageUnavailable, storage_configuration
from core.models import Profile
from messaging.services import search_people


def photo(format='PNG', size=(900, 600)):
    buffer = BytesIO()
    Image.new('RGB', size, '#be123c').save(buffer, format=format)
    return SimpleUploadedFile('portrait.png', buffer.getvalue(), content_type='image/png')


@override_settings(GOOGLE_AUTH_ONLY=False, SUPABASE_URL='https://test-project.supabase.co',
                   SUPABASE_SERVICE_ROLE_KEY='test-service-key', SUPABASE_AVATAR_BUCKET='avatars')
class AvatarTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create_user(username='avatar-owner')
        self.profile = Profile.objects.create(user=self.user, nickname='avatar-owner', name='Avatar owner',
            is_public=True, avatar='avatars/old.png', bio='Biography', current_goal='A goal')
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_upload_is_normalized_and_survives_an_empty_local_media_directory(self):
        with patch('core.avatar_storage.requests.get', return_value=Mock(status_code=200, json=Mock(return_value={'public': True}))) as bucket, patch('core.avatar_storage.requests.post', return_value=Mock(status_code=200)) as upload:
            response = self.client.patch('/api/me/', {'avatar': photo()}, format='multipart')
        self.assertEqual(response.status_code, 200)
        self.profile.refresh_from_db()
        self.assertRegex(self.profile.avatar.name, r'^supabase/test-project/avatars/[a-f0-9]{32}\.webp$')
        call = upload.call_args
        self.assertEqual(call.kwargs['headers']['Content-Type'], 'image/webp')
        self.assertEqual(call.kwargs['headers']['apikey'], 'test-service-key')
        self.assertEqual(call.kwargs['headers']['Authorization'], 'Bearer test-service-key')
        self.assertFalse(call.kwargs['allow_redirects'])
        with Image.open(BytesIO(call.kwargs['data'])) as image:
            self.assertEqual(image.format, 'WEBP')
            self.assertLessEqual(max(image.size), 512)
        self.assertNotIn('test-service-key', str(response.data))
        with TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=Path(directory), SUPABASE_URL='', SUPABASE_SERVICE_ROLE_KEY=''):
            again = APIClient().get('/api/profiles/avatar-owner/')
            self.assertEqual(again.status_code, 200)
            self.assertEqual(again.data['avatar'], response.data['profile']['avatar'])
            self.assertTrue(again.data['avatar'].startswith('https://test-project.supabase.co/storage/v1/object/public/avatars/'))
        bucket.assert_called_once()

    @override_settings(SUPABASE_SERVICE_ROLE_KEY='sb_secret_test-server-key')
    def test_new_secret_keys_upload_without_being_misused_as_bearer_tokens(self):
        def provider(url, **kwargs):
            headers = kwargs['headers']
            self.assertEqual(headers['apikey'], 'sb_secret_test-server-key')
            if 'Authorization' in headers:
                return Mock(status_code=401)
            return Mock(status_code=200, json=Mock(return_value={'public': True}))

        with patch('core.avatar_storage.requests.get', side_effect=provider) as bucket, patch('core.avatar_storage.requests.post', side_effect=provider) as upload:
            response = self.client.patch('/api/me/', {'avatar': photo()}, format='multipart')
        self.assertEqual(response.status_code, 200)
        self.profile.refresh_from_db()
        self.assertTrue(self.profile.avatar.name.startswith('supabase/'))
        bucket.assert_called_once()
        upload.assert_called_once()
        self.assertNotIn('sb_secret_', str(response.data))

    def test_storage_rejections_log_a_safe_reason_and_keep_the_original_photo(self):
        for status, reason in [(401, 'credentials_rejected'), (403, 'credentials_rejected'), (404, 'bucket_missing'), (500, 'bucket_check_failed')]:
            response = Mock(status_code=status, text='sensitive provider response: test-service-key')
            with self.subTest(status=status), self.assertLogs('core.avatar_storage', level='WARNING') as logs, patch('core.avatar_storage.requests.get', return_value=response), patch('core.avatar_storage.requests.post') as upload:
                result = self.client.patch('/api/me/', {'avatar': photo()}, format='multipart')
            self.assertEqual(result.status_code, 503)
            self.assertEqual(result.data['code'], f'avatar_storage_{reason}')
            self.assertIn(f'reason={reason} status={status}', '\n'.join(logs.output))
            self.assertNotIn('test-service-key', str(logs.output) + str(result.data))
            self.assertNotIn('sensitive provider response', str(logs.output) + str(result.data))
            self.profile.refresh_from_db()
            self.assertEqual(self.profile.avatar.name, 'avatars/old.png')
            upload.assert_not_called()

    def test_encoder_failure_does_not_crash_or_replace_the_existing_photo(self):
        file = photo()
        with patch('core.avatar_storage.Image.Image.save', side_effect=OSError('encoder unavailable')), patch('core.avatar_storage.requests.post') as upload:
            response = self.client.patch('/api/me/', {'avatar': file}, format='multipart')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data['code'], 'avatar_storage_image_conversion_failed')
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.avatar.name, 'avatars/old.png')
        upload.assert_not_called()

    def test_failed_or_private_bucket_keeps_the_existing_profile_photo(self):
        for metadata in [Mock(status_code=404), Mock(status_code=200, json=Mock(return_value={'public': False})), Mock(status_code=200, json=Mock(return_value=[]))]:
            with self.subTest(metadata=metadata.status_code), patch('core.avatar_storage.requests.get', return_value=metadata), patch('core.avatar_storage.requests.post') as upload:
                result = self.client.patch('/api/me/', {'avatar': photo()}, format='multipart')
                self.assertEqual(result.status_code, 503)
                upload.assert_not_called()
                self.profile.refresh_from_db()
                self.assertEqual(self.profile.avatar.name, 'avatars/old.png')
        with patch('core.avatar_storage.requests.get', return_value=Mock(status_code=200, json=Mock(return_value={'public': True}))), patch('core.avatar_storage.requests.post', side_effect=requests.Timeout):
            self.assertEqual(self.client.patch('/api/me/', {'avatar': photo()}, format='multipart').status_code, 503)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.avatar.name, 'avatars/old.png')

    @override_settings(IS_RENDER=True, DEBUG=False, SECURE_SSL_REDIRECT=False, SUPABASE_URL='', SUPABASE_SERVICE_ROLE_KEY='')
    def test_unconfigured_production_does_not_claim_ephemeral_upload_success(self):
        with patch('core.avatar_storage.requests.post') as upload:
            self.assertEqual(self.client.patch('/api/me/', {'avatar': photo()}, format='multipart').status_code, 503)
            upload.assert_not_called()
        self.assertEqual(self.client.patch('/api/me/', {'bio': 'Still editable'}, format='json').status_code, 200)
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.avatar.name, 'avatars/old.png')

    def test_avatar_validation_rejects_other_formats_fake_images_and_large_dimensions(self):
        for upload in [photo('GIF'), photo(size=(4097, 1)), SimpleUploadedFile('fake.png', b'not an image', content_type='image/png')]:
            self.assertEqual(self.client.patch('/api/me/', {'avatar': upload}, format='multipart').status_code, 400)

    def test_sharing_public_profile_exposes_no_email_and_private_profile_is_username_only(self):
        self.profile.avatar = 'supabase/test-project/avatars/' + 'a' * 32 + '.webp'
        self.profile.save(update_fields=['avatar'])
        anonymous = APIClient()
        public = anonymous.get('/api/profiles/avatar-owner/')
        self.assertEqual(public.status_code, 200)
        self.assertEqual(public.data['name'], 'Avatar owner')
        self.assertNotIn('email', public.data)
        self.profile.is_public = False
        self.profile.save(update_fields=['is_public'])
        private = anonymous.get('/api/profiles/avatar-owner/')
        self.assertEqual(private.data, {'id': str(self.user.pk), 'nickname': 'avatar-owner', 'isPublic': False})
        self.assertEqual(self.client.get('/api/profiles/avatar-owner/').data['name'], 'Avatar owner')

    def test_messenger_directory_exposes_photos_only_for_public_accounts_in_one_query(self):
        viewer = get_user_model().objects.create_user(username='avatar-viewer')
        Profile.objects.create(user=viewer, nickname='avatar-viewer', name='Viewer')
        self.profile.avatar = 'supabase/test-project/avatars/' + 'a' * 32 + '.webp'
        self.profile.save(update_fields=['avatar'])
        with self.assertNumQueries(1):
            result = search_people(viewer, 'avatar-owner')
        self.assertTrue(result[0]['avatar'].startswith('https://test-project.supabase.co/'))
        self.profile.is_public = False
        self.profile.save(update_fields=['is_public'])
        self.assertNotIn('avatar', search_people(viewer, 'avatar-owner')[0])

    @override_settings(DEBUG=False, SECURE_SSL_REDIRECT=False)
    def test_existing_local_images_are_served_in_production_but_arbitrary_files_are_not(self):
        with TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=Path(directory)):
            folder = Path(directory) / 'avatars'
            folder.mkdir()
            expected = photo().read()
            (folder / 'legacy.png').write_bytes(expected)
            (folder / 'secret.html').write_text('<script>bad()</script>')
            result = APIClient().get('/media/avatars/legacy.png')
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result['Content-Type'], 'image/png')
            self.assertEqual(b''.join(result.streaming_content), expected)
            self.assertEqual(APIClient().get('/media/avatars/secret.html').status_code, 404)
            self.assertEqual(APIClient().get('/media/avatars/../../secret.html').status_code, 404)

    def test_bad_storage_configuration_fails_safely(self):
        for url in ['http://test-project.supabase.co', 'https://example.com', 'https://test-project.supabase.co:bad', 'https://test-project.supabase.co/private']:
            with self.subTest(url=url), override_settings(SUPABASE_URL=url):
                with self.assertRaises(AvatarStorageUnavailable): storage_configuration()
        for key in ['sb_publishable_public-key', 'sb_secret_key\nwith-newline', 'kalit-noto‘g‘ri']:
            with self.subTest(key=key), override_settings(SUPABASE_SERVICE_ROLE_KEY=key):
                with self.assertRaises(AvatarStorageUnavailable): storage_configuration()
        self.assertEqual(AvatarStorage().url('avatars/old.png'), '/media/avatars/old.png')
