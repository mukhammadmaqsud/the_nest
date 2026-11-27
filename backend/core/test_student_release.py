import gzip
import hashlib
import io
import json
from datetime import datetime, timezone, timedelta
from unittest.mock import Mock, patch
from uuid import uuid4
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import caches
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient
from .models import Profile, GoogleIdentity, Workspace, RubyConversation, RubyStudyTurn, RubyDailyUsage, RubyServiceUsage
from .ruby_ai import reserve_request
from .test_ruby_ai import result
from .views import session_response, user_data


CACHE = {alias: {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': f'student-release-{alias}'} for alias in ('default', 'messenger')}
SYNTHETIC_KEY = 'AIza' + 'x' * 35


def client_for(user):
    client = APIClient(enforce_csrf_checks=True)
    client.force_authenticate(user)
    client.credentials(HTTP_X_CSRFTOKEN=client.get('/api/auth/csrf/').data['csrfToken'])
    return client


@override_settings(CACHES=CACHE, RUBY_AI_ENABLED=True, GEMINI_API_KEY='synthetic-site-key', GEMINI_MODEL='gemini-3.5-flash-lite', RUBY_AI_DAILY_LIMIT=10, RUBY_AI_GLOBAL_DAILY_LIMIT=200)
class StudentAIReleaseTests(TestCase):
    def setUp(self):
        for alias in CACHE:
            caches[alias].clear()
        self.user = get_user_model().objects.create_user(username='daily-learner')
        self.other = get_user_model().objects.create_user(username='other-daily-learner')
        self.client = client_for(self.user)
        self.provider = patch('core.ruby_ai.requests.post', return_value=result()).start()
        self.addCleanup(patch.stopall)

    def ask(self, path='/api/ruddy/study/', **options):
        payload = {'mode': 'general', 'language': 'uz', 'prompt': 'Kasrlarni tushuntiring'}
        payload.update(options.pop('payload', {}))
        return self.client.post(path, payload, format='json', **options)

    def test_ten_requests_across_urls_and_cache_restarts_then_exactly_zero_remaining(self):
        for index in range(10):
            caches['messenger'].clear()
            RubyDailyUsage.objects.update(minute_used=0)  # Simulate separate minutes.
            self.assertEqual(self.ask('/api/ruby/study/' if index % 2 else '/api/ruddy/study/').status_code, 200)
            quota = self.client.get('/api/ruddy/config/').data
            self.assertEqual((quota['dailyLimit'], quota['used'], quota['remaining']), (10, index + 1, 9 - index))
        caches['messenger'].clear()
        self.assertEqual(self.ask().data['code'], 'ruby_limit')
        self.assertEqual(self.provider.call_count, 10)
        self.client = client_for(self.other)
        self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(self.client.get('/api/ruddy/config/').data['remaining'], 9)

    def test_new_day_and_server_config_cannot_raise_the_personal_cap_above_ten(self):
        now = datetime(2026, 10, 1, 23, 59, tzinfo=timezone.utc)
        RubyDailyUsage.objects.create(user=self.user, day=now.date(), used=10)
        with override_settings(RUBY_AI_DAILY_LIMIT=100), patch('core.ruby_ai.datetime', wraps=datetime) as clock:
            clock.now.return_value = now
            self.assertEqual(self.ask().data['code'], 'ruby_limit')
            self.assertEqual(self.client.get('/api/ruddy/config/').data['remaining'], 0)
            clock.now.return_value = now + timedelta(minutes=2)
            self.assertEqual(self.ask().status_code, 200)
            self.assertEqual(self.client.get('/api/ruddy/config/').data['remaining'], 9)

    def test_durable_counts_remain_the_authority_after_retiring_redis_import(self):
        day = datetime.now(timezone.utc).date()
        RubyDailyUsage.objects.create(user=self.user, day=day, used=7)
        RubyServiceUsage.objects.create(day=day, used=50)
        self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(RubyDailyUsage.objects.get(user=self.user).used, 8)
        self.assertEqual(RubyServiceUsage.objects.get().used, 51)

    def test_exhausted_durable_allowance_survives_a_rejection_and_redis_restart(self):
        day = datetime.now(timezone.utc).date()
        RubyDailyUsage.objects.create(user=self.user, day=day, used=10)
        self.assertEqual(self.ask().data['code'], 'ruby_limit')
        self.assertEqual(RubyDailyUsage.objects.get(user=self.user).used, 10)
        caches['messenger'].clear()
        self.assertEqual(self.client.get('/api/ruddy/config/').data['remaining'], 0)
        self.assertEqual(self.ask().data['code'], 'ruby_limit')
        self.provider.assert_not_called()

    def test_provider_failures_count_but_invalid_inputs_and_replaying_saved_answers_do_not(self):
        self.assertEqual(self.ask(payload={'prompt': ''}).status_code, 400)
        self.assertFalse(RubyDailyUsage.objects.exists())
        self.provider.return_value = Mock(status_code=500)
        self.assertEqual(self.ask().status_code, 503)
        self.assertEqual(RubyDailyUsage.objects.get().used, 1)
        self.assertEqual(self.provider.call_count, 2, 'one submitted request has at most one transient provider retry')
        self.provider.return_value = result()
        payload = {'conversationId': str(uuid4()), 'requestId': str(uuid4())}
        self.assertEqual(self.ask(payload=payload).status_code, 200)
        self.assertEqual(self.ask(payload=payload).status_code, 200)
        self.assertEqual(RubyDailyUsage.objects.get().used, 2)
        self.assertEqual(self.provider.call_count, 3, 'replaying a saved answer does not call the provider again')

    @override_settings(GEMINI_API_KEY='')
    def test_personal_keys_are_disabled_even_when_site_key_is_missing(self):
        response = self.ask(HTTP_X_RUDDY_API_KEY=SYNTHETIC_KEY)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['code'], 'ruby_personal_key_disabled')
        self.provider.assert_not_called()
        self.assertFalse(RubyDailyUsage.objects.exists())
        config = self.client.get('/api/ruddy/config/').data
        self.assertFalse(config['enabled'])
        self.assertFalse(config['personalKeyEnabled'])

    def test_removed_personal_header_cannot_bypass_site_quota(self):
        for key in ('invalid', SYNTHETIC_KEY):
            self.assertEqual(self.ask(HTTP_X_RUDDY_API_KEY=key).data['code'], 'ruby_personal_key_disabled')
        self.provider.assert_not_called()
        self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(self.provider.call_args.kwargs['headers']['x-goog-api-key'], 'synthetic-site-key')
        self.assertEqual(RubyDailyUsage.objects.get().used, 1)


@override_settings(TEACHER_MODE_ENABLED=False, TEACHER_REGISTRATION_OPEN=True, GOOGLE_AUTH_ONLY=False, CHANNEL_LAYERS={}, CACHES=CACHE)
class StudentOnlyAccessTests(TestCase):
    def setUp(self):
        for alias in CACHE:
            caches[alias].clear()
        self.teacher = get_user_model().objects.create_user(username='paused-teacher', email='pausedteacher@gmail.com', password='Strong-test-password!2026')
        Profile.objects.create(user=self.teacher, nickname='paused-teacher', role='TEACHER')
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.get('/api/auth/csrf/').data['csrfToken'])

    def test_existing_teacher_password_and_google_link_are_paused_without_data_mutation(self):
        before = self.teacher.password
        response = self.client.post('/api/auth/login/', {'email': self.teacher.email, 'password': 'Strong-test-password!2026'}, format='json')
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.data['code'], 'teacher_mode_paused')
        from .google_auth import resolve_identity
        from .auth_policy import TeacherModePaused
        with self.assertRaises(TeacherModePaused):
            resolve_identity({'sub': 'paused-teacher-subject', 'email': self.teacher.email, 'email_verified': True}, 'STUDENT')
        self.teacher.refresh_from_db()
        self.assertEqual(self.teacher.password, before)
        self.assertEqual(self.teacher.profile.role, 'TEACHER')
        self.assertTrue(Workspace.objects.filter(user=self.teacher).exists())
        self.assertFalse(GoogleIdentity.objects.filter(user=self.teacher).exists())

    def test_old_access_refresh_and_live_socket_permissions_are_paused(self):
        with override_settings(TEACHER_MODE_ENABLED=True):
            old = session_response(self.teacher)
        self.client.cookies.update(old.cookies)
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value, HTTP_AUTHORIZATION='Bearer '+old.data['accessToken'])
        response = self.client.get('/api/workspace/revision/')
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.data['code'], 'teacher_mode_paused')
        self.client.credentials(HTTP_X_CSRFTOKEN=self.client.cookies['csrftoken'].value)
        self.assertEqual(self.client.post('/api/auth/refresh/').status_code, 401)
        from messaging.consumers import session_allowed
        self.assertFalse(session_allowed.func(self.teacher.pk, 'unused-session'))

    def test_teacher_registration_stays_closed_even_with_stale_registration_flag(self):
        response = self.client.post('/api/auth/register/', {'role': 'TEACHER', 'email': 'newteacher@example.invalid', 'nickname': 'newteacher', 'name': 'Teacher', 'password': 'Strong-test-password!2026'}, format='json')
        self.assertEqual(response.status_code, 403)
        self.assertFalse(self.client.get('/api/auth/google/config/').data['teacherRegistrationOpen'])
        self.assertFalse(get_user_model().objects.filter(email='newteacher@example.invalid').exists())

    def test_user_data_exposes_teacher_mode_flag_for_frontend_gate(self):
        self.assertFalse(user_data(self.teacher)['teacherModeEnabled'])
        with override_settings(TEACHER_MODE_ENABLED=True):
            self.assertTrue(user_data(self.teacher)['teacherModeEnabled'])
            self.assertTrue(session_response(self.teacher).data['user']['teacherModeEnabled'])

    @override_settings(OWNER_CONSOLE_EMAILS=['pausedteacher@gmail.com'])
    def test_owner_console_exception_does_not_reenable_teacher_application(self):
        GoogleIdentity.objects.create(user=self.teacher, subject='owner-teacher-subject')
        session = session_response(self.teacher, provider='google')
        self.client.cookies.update(session.cookies)
        self.assertEqual(self.client.get('/api/auth/owner-console/').status_code, 200)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer '+session.data['accessToken'])
        self.assertEqual(self.client.get('/api/workspace/revision/').status_code, 401)


class WorkspaceRevisionTests(TestCase):
    def test_timer_session_day_capability_and_roundtrip_are_backwards_compatible(self):
        user = get_user_model().objects.create_user(username='timer-cycle-day')
        client = client_for(user)
        current = client.get('/api/workspace/')
        self.assertTrue(current.data['timerSessionDay'])
        data = {'norpad': {'notebooks': [], 'notes': []}, 'timer': {'sessionDay': '2026-11-13', 'mode': 'shortBreak'}}
        saved = client.put('/api/workspace/', {'revision': current.data['revision'], 'data': data}, format='json')
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(saved.data['data']['timer']['sessionDay'], '2026-11-13')
        for value in ['2026-02-31', '13/11/2026', '', None, 123]:
            data['timer']['sessionDay'] = value
            self.assertEqual(client.put('/api/workspace/', {'revision': saved.data['revision'], 'data': data}, format='json').status_code, 400)
        del data['timer']['sessionDay']
        self.assertEqual(client.put('/api/workspace/', {'revision': saved.data['revision'], 'data': data}, format='json').status_code, 200, 'older clients can continue saving without the optional date')

    def test_revision_is_account_scoped_small_private_and_read_only(self):
        user = get_user_model().objects.create_user(username='revision-owner')
        other = get_user_model().objects.create_user(username='revision-other')
        Workspace.objects.filter(user=user).update(revision=7, data={'private': 'large private text'})
        Workspace.objects.filter(user=other).update(revision=99)
        client = client_for(user)
        response = client.get('/api/workspace/revision/')
        self.assertEqual(response.data, {'revision': 7})
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.assertEqual(client.post('/api/workspace/revision/', {}, format='json').status_code, 405)
        self.assertEqual(APIClient().get('/api/workspace/revision/').status_code, 401)
