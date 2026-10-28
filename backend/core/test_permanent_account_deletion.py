import json
import tempfile
from datetime import timedelta
from unittest.mock import Mock, patch

from django.contrib.admin.models import CHANGE, LogEntry
from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.core.files.base import ContentFile
from django.db.models.deletion import ProtectedError
from django.db import IntegrityError
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

from courses.models import Course, CoursePurchase, CourseSection, Enrollment, Lesson, LessonProgress, LessonQuestion
from messaging.models import DirectConversation, Message, SavedContact, UserBlock
from .account_deletion import AccountDeletionError, cleanup_file, delete_account, preview
from .models import AccountDeletion, AccountDevice, EmailQuarantine, GoogleIdentity, PasswordResetGrant, Profile, RubyConversation, RubyStudyTurn, Workspace, WorkspaceArchive
from .views import ProfileSerializer, session_response


def person(name, google=False):
    user = get_user_model().objects.create_user(username=name, email=f'{name}@gmail.com', password='Synthetic-password-only!2026')
    Profile.objects.create(user=user, nickname=name, name=name)
    if google:
        GoogleIdentity.objects.create(user=user, subject=f'google-{name}')
    return user


@override_settings(OWNER_CONSOLE_EMAILS=['purgeowner@gmail.com'], GOOGLE_AUTH_ONLY=False, CHANNEL_LAYERS={},
    STORAGES={'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
              'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'}})
class PermanentAccountDeletionTests(TestCase):
    def setUp(self):
        cache.clear(); self.addCleanup(cache.clear)
        self.directory = tempfile.TemporaryDirectory(prefix='anordesk-purge-files-')
        self.addCleanup(self.directory.cleanup)
        setting = override_settings(MEDIA_ROOT=self.directory.name)
        setting.enable(); self.addCleanup(setting.disable)
        self.owner = person('purgeowner', google=True)
        self.target = person('purgelearnerm', google=True)
        self.other = person('otherlearner')
        self.peer = person('anotherlearner')
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get('/api/auth/csrf/').data['csrfToken'])
        self.client.cookies.update(session_response(self.owner, provider='google').cookies)
        self.old = session_response(self.target, provider='google')

    def populate(self):
        target_profile = self.target.profile
        target_profile.role = 'TEACHER'
        target_profile.avatar.save('private-avatar.png', ContentFile(b'synthetic-avatar'))
        target_profile.save()
        self.avatar = target_profile.avatar.name
        self.storage = target_profile.avatar.storage
        workspace = Workspace.objects.get(user=self.target)
        workspace.data = {'norpad': {'notes': [{'id': 'private-note', 'content': 'private study note'}]}, 'timer': {'task': 'private task'}}
        workspace.is_deleted = True; workspace.save()
        WorkspaceArchive.objects.create(workspace=workspace, kind='NOTE', object_id='trashed', payload={'private': 'trash'}, source_revision=1, is_deleted=True)
        ai = RubyConversation.objects.create(user=self.target, title='Private AI chat', is_deleted=True)
        RubyStudyTurn.objects.create(conversation=ai, mode='general', language='uz', prompt='private prompt', reply={'text': 'private reply'}, status='COMPLETE')
        self.other_ai = RubyConversation.objects.create(user=self.other, title='Other private AI')
        self.own_course = Course.objects.create(teacher=self.target, title='Target course', slug='target-course')
        section = CourseSection.objects.create(course=self.own_course, title='Section', position=1)
        own_lesson = Lesson.objects.create(section=section, title='Lesson', position=1)
        self.other_course = Course.objects.create(teacher=self.other, title='Other course', slug='other-course')
        other_section = CourseSection.objects.create(course=self.other_course, title='Section', position=1)
        self.other_lesson = Lesson.objects.create(section=other_section, title='Lesson', position=1)
        target_purchase = CoursePurchase.objects.create(buyer=self.target, course=self.other_course, amount=0, currency='UZS')
        target_enrollment = Enrollment.objects.create(learner=self.target, course=self.other_course, purchase=target_purchase, access_source='PURCHASE')
        other_purchase = CoursePurchase.objects.create(buyer=self.other, course=self.own_course, amount=0, currency='UZS')
        other_enrollment = Enrollment.objects.create(learner=self.other, course=self.own_course, purchase=other_purchase, access_source='PURCHASE')
        LessonProgress.objects.create(enrollment=target_enrollment, lesson=self.other_lesson)
        LessonProgress.objects.create(enrollment=other_enrollment, lesson=own_lesson)
        self.kept_enrollment = Enrollment.objects.create(learner=self.peer, course=self.other_course, access_source='FREE')
        self.kept_progress = LessonProgress.objects.create(enrollment=self.kept_enrollment, lesson=self.other_lesson)
        root = LessonQuestion.objects.create(lesson=self.other_lesson, author=self.target, body='Target root question')
        LessonQuestion.objects.create(lesson=self.other_lesson, author=self.other, body='Reply under target question', parent=root)
        LessonQuestion.objects.create(lesson=own_lesson, author=self.other, body='Question in target course')
        self.kept_question = LessonQuestion.objects.create(lesson=self.other_lesson, author=self.peer, body='Independent question')
        conversation = DirectConversation.objects.create(member_one=self.target, member_two=self.other)
        Message.objects.create(conversation=conversation, sender=self.target, body='Target private message')
        Message.objects.create(conversation=conversation, sender=self.other, body='Reply in shared conversation')
        self.kept_conversation = DirectConversation.objects.create(member_one=self.other, member_two=self.peer)
        self.kept_message = Message.objects.create(conversation=self.kept_conversation, sender=self.other, body='Other private message')
        SavedContact.objects.create(owner=self.target, person=self.other, label='Private contact label')
        SavedContact.objects.create(owner=self.other, person=self.target, label='Target contact label')
        self.kept_contact = SavedContact.objects.create(owner=self.other, person=self.peer, label='Other contact')
        UserBlock.objects.create(owner=self.other, person=self.target)
        EmailQuarantine.objects.create(user=self.target, original_email='old-private@example.invalid', canonical_email='old-private@example.invalid', resolved_at=timezone.now())
        self.other_quarantine = EmailQuarantine.objects.create(user=self.other, original_email='other-old@example.invalid', canonical_email='other-old@example.invalid', primary_user=self.target, resolved_at=timezone.now())
        PasswordResetGrant.objects.create(user=self.target, issued_by=self.owner, token_hash='a'*64, password_fingerprint='b'*64, reason='Private recovery reason', expires_at=timezone.now()+timedelta(minutes=5))
        target_session = SessionStore(); target_session['_auth_user_id'] = str(self.target.pk); target_session.save()
        self.target_session = target_session.session_key
        other_session = SessionStore(); other_session['_auth_user_id'] = str(self.other.pk); other_session.save()
        self.other_session = other_session.session_key
        content_type = ContentType.objects.get_for_model(get_user_model())
        LogEntry.objects.create(user=self.owner, content_type=content_type, object_id=str(self.target.pk), object_repr=self.target.email, action_flag=CHANGE, change_message='Old target support details')
        self.kept_log = LogEntry.objects.create(user=self.owner, content_type=content_type, object_id=str(self.other.pk), object_repr=self.other.email, action_flag=CHANGE, change_message='Other support details')

    def purge(self):
        with self.captureOnCommitCallbacks(execute=True):
            return delete_account(self.owner, self.target.pk, self.target.profile.nickname)

    def test_purge_includes_trash_ai_messenger_learning_sessions_and_avatar(self):
        self.populate()
        other_before = dict(get_user_model().objects.filter(pk=self.other.pk).values().get())
        summary = preview(self.target)
        self.assertEqual(summary['messages'], 2)
        self.assertEqual(summary['courses'], 1)
        self.assertEqual(summary['lesson_questions'], 3)
        receipt = self.purge(); receipt.refresh_from_db()
        self.assertTrue(receipt.completed_at)
        self.assertEqual(receipt.avatar_name, '')
        self.assertFalse(self.storage.exists(self.avatar))
        self.assertFalse(get_user_model().objects.filter(pk=self.target.pk).exists())
        for model, field in [(Profile, 'user_id'), (Workspace, 'user_id'), (RubyConversation, 'user_id'), (EmailQuarantine, 'user_id'), (AccountDevice, 'user_id'), (GoogleIdentity, 'user_id'), (OutstandingToken, 'user_id')]:
            self.assertFalse(model._base_manager.filter(**{field: self.target.pk}).exists(), model.__name__)
        self.assertEqual(WorkspaceArchive._base_manager.count(), 0)
        self.assertEqual(RubyStudyTurn.objects.count(), 0)
        self.assertFalse(PasswordResetGrant.objects.filter(user_id=self.target.pk).exists())
        self.assertFalse(Session.objects.filter(session_key=self.target_session).exists())
        self.assertTrue(Session.objects.filter(session_key=self.other_session).exists())
        self.assertEqual(dict(get_user_model().objects.filter(pk=self.other.pk).values().get()), other_before)
        for value in [self.other_ai, self.other_course, self.kept_enrollment, self.kept_progress, self.kept_question, self.kept_conversation, self.kept_message, self.kept_contact, self.kept_log]:
            self.assertTrue(type(value)._base_manager.filter(pk=value.pk).exists(), type(value).__name__)
        self.other_quarantine.refresh_from_db(); self.assertIsNone(self.other_quarantine.primary_user_id)
        self.assertNotIn(self.target.email, json.dumps(receipt.summary))
        self.assertEqual(LogEntry.objects.count(), 1)
        client = APIClient(enforce_csrf_checks=True)
        client.credentials(HTTP_X_CSRFTOKEN=client.get('/api/auth/csrf/').data['csrfToken'])
        client.cookies.update(self.old.cookies)
        self.assertEqual(client.post('/api/auth/refresh/').status_code, 401)
        client.credentials(HTTP_AUTHORIZATION='Bearer '+self.old.data['accessToken'])
        self.assertEqual(client.get('/api/workspace/').status_code, 401)

    def test_owner_ui_requires_csrf_identity_check_and_exact_confirmation(self):
        url = reverse('owner_console:auth_user_permanent_delete', args=[self.target.pk])
        self.assertEqual(APIClient().get(url).status_code, 404)
        response = self.client.get(url)
        self.assertContains(response, 'Hisobni butunlay o‘chirish')
        self.assertContains(response, self.target.profile.nickname)
        payload = {'confirmation': self.target.profile.nickname, 'verified': 'on', 'irreversible': 'on'}
        self.client.credentials()
        self.assertEqual(self.client.post(url, payload).status_code, 403)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
        self.assertEqual(self.client.post(url, {**payload, 'confirmation': 'wrong-username'}).status_code, 200)
        self.assertEqual(self.client.post(url, {**payload, 'verified': ''}).status_code, 200)
        self.assertEqual(self.client.post(url, {**payload, 'irreversible': ''}).status_code, 200)
        self.assertTrue(get_user_model().objects.filter(pk=self.target.pk).exists())
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(url, payload)
        self.assertEqual(response.status_code, 302)
        self.assertIn('/core/accountdeletion/', response.url)
        self.assertContains(self.client.get(response.url), 'O‘chirish yakunlandi')

    def test_owner_staff_and_unverified_operators_cannot_be_deleted(self):
        with self.assertRaises(PermissionError):
            delete_account(self.other, self.target.pk, self.target.profile.nickname)
        with self.assertRaises(AccountDeletionError):
            delete_account(self.owner, self.owner.pk, self.owner.profile.nickname)
        self.target.is_staff = True; self.target.save(update_fields=['is_staff'])
        with self.assertRaises(AccountDeletionError):
            self.purge()
        url = reverse('owner_console:auth_user_permanent_delete', args=[self.owner.pk])
        self.assertEqual(self.client.get(url).status_code, 404)

    def test_database_failure_rolls_back_data_sessions_and_file_cleanup(self):
        self.populate()
        with patch('core.account_deletion.purge_v1', side_effect=ProtectedError('Synthetic protected relation', [])):
            with self.assertRaises(AccountDeletionError):
                self.purge()
        self.assertTrue(get_user_model().objects.filter(pk=self.target.pk).exists())
        self.assertTrue(self.storage.exists(self.avatar))
        self.assertFalse(AccountDeletion.objects.exists())
        self.assertTrue(AccountDevice.objects.filter(user=self.target, revoked_at__isnull=True).exists())

    def test_failed_file_cleanup_is_visible_durable_and_retryable(self):
        self.populate()
        with patch('core.account_deletion.default_storage.delete', side_effect=OSError('Synthetic provider unavailable')):
            receipt = self.purge()
        receipt.refresh_from_db()
        self.assertIsNone(receipt.completed_at)
        self.assertTrue(receipt.avatar_name)
        self.assertTrue(receipt.file_error)
        self.assertFalse(get_user_model().objects.filter(pk=self.target.pk).exists())
        page = self.client.get(reverse('owner_console:core_accountdeletion_change', args=[receipt.pk]))
        self.assertContains(page, 'Profil rasmini tozalash kutilmoqda')
        retry = reverse('owner_console:core_accountdeletion_retry', args=[receipt.pk])
        self.assertEqual(self.client.get(retry).status_code, 405)
        self.assertEqual(self.client.post(retry).status_code, 302)
        receipt.refresh_from_db(); self.assertTrue(receipt.completed_at)
        self.assertFalse(self.storage.exists(self.avatar))
        self.assertEqual(receipt.avatar_name, '')

    def test_shared_avatar_is_not_removed_from_another_profile(self):
        self.populate()
        self.other.profile.avatar = self.avatar; self.other.profile.save(update_fields=['avatar'])
        receipt = self.purge(); receipt.refresh_from_db()
        self.assertTrue(receipt.completed_at)
        self.assertEqual(receipt.summary['shared_avatar_retained'], 1)
        self.assertTrue(self.storage.exists(self.avatar))

    def test_uploaded_file_is_removed_when_profile_disappears_before_save(self):
        self.populate()
        saved = []
        def failed_save(serializer, instance, values):
            instance.avatar.save('racing-upload.png', values['avatar'], save=False)
            saved.append(instance.avatar.name)
            raise IntegrityError('Synthetic concurrent account removal')
        with patch('rest_framework.serializers.ModelSerializer.update', autospec=True, side_effect=failed_save), patch.object(Profile, 'refresh_from_db', side_effect=Profile.DoesNotExist):
            with self.assertRaises(IntegrityError):
                ProfileSerializer().update(self.target.profile, {'avatar': ContentFile(b'synthetic racing upload', name='racing-upload.png')})
        self.assertFalse(self.storage.exists(saved[0]))
        self.assertTrue(self.storage.exists(self.avatar))

    @override_settings(SUPABASE_URL='https://configured-project.supabase.co', SUPABASE_AVATAR_BUCKET='avatars', SUPABASE_SERVICE_ROLE_KEY='synthetic-test-key')
    def test_remote_configuration_mismatch_never_claims_file_was_removed(self):
        receipt = AccountDeletion.objects.create(deleted_user_id=999, avatar_name='supabase/another-project/avatars/'+'a'*32+'.webp')
        self.assertFalse(cleanup_file(receipt.pk))
        receipt.refresh_from_db()
        self.assertIsNone(receipt.completed_at)
        self.assertTrue(receipt.avatar_name)

    @override_settings(STORAGES={'default': {'BACKEND': 'core.avatar_storage.AvatarStorage'}})
    @override_settings(SUPABASE_URL='https://configured-project.supabase.co', SUPABASE_AVATAR_BUCKET='avatars', SUPABASE_SERVICE_ROLE_KEY='synthetic-test-key')
    def test_already_deleted_remote_avatar_is_successful_on_retry(self):
        receipt = AccountDeletion.objects.create(deleted_user_id=999, avatar_name='supabase/configured-project/avatars/'+'a'*32+'.webp')
        with patch('core.avatar_storage.requests.delete', return_value=Mock(status_code=404)) as remove:
            self.assertTrue(cleanup_file(receipt.pk))
            self.assertEqual(remove.call_count, 1)
        receipt.refresh_from_db()
        self.assertEqual(receipt.avatar_name, '')
