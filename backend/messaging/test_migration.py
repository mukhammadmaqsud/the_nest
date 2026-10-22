import os
from pathlib import Path
import subprocess
import sys
import tempfile
from django.conf import settings
from django.test import SimpleTestCase


class LegacyMessengerMigrationTests(SimpleTestCase):
    def test_legacy_teacher_student_thread_and_message_survive_migration(self):
        script = """
import os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'
django.setup()
from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
call_command('migrate', 'messaging', '0001', verbosity=0)
apps = MigrationExecutor(connection).loader.project_state([('messaging', '0001_initial')]).apps
User = apps.get_model('auth', 'User')
Conversation = apps.get_model('messaging', 'DirectConversation')
Message = apps.get_model('messaging', 'Message')
teacher = User.objects.create(username='legacy-teacher')
student = User.objects.create(username='legacy-student')
thread = Conversation.objects.create(student=student, teacher=teacher)
message = Message.objects.create(conversation=thread, sender=student, body='Preserve this legacy message')
call_command('migrate', 'core', '0013', verbosity=0)
legacy_apps = MigrationExecutor(connection).loader.project_state([('core', '0013_profile_message_policy_profile_phone_number_and_more')]).apps
LegacyProfile = legacy_apps.get_model('core', 'Profile')
LegacyProfile.objects.create(user_id=teacher.pk, nickname='legacy-teacher', name='Teacher', message_policy='everyone')
LegacyProfile.objects.create(user_id=student.pk, nickname='legacy-student', name='Student', message_policy='contacts')
call_command('migrate', verbosity=0)
from core.models import Profile
assert Profile.objects.get(user_id=teacher.pk).message_policy == 'requests'
assert Profile.objects.get(user_id=student.pk).message_policy == 'contacts'
from messaging.models import DirectConversation
restored = DirectConversation.objects.select_related('last_message').get(pk=thread.pk)
assert restored.member_one_id == teacher.pk
assert restored.member_two_id == student.pk
assert restored.last_message_id == message.pk
assert restored.last_one_id == message.pk
assert restored.last_two_id == message.pk
assert restored.contact_state == 'accepted'
assert restored.last_message.body == 'Preserve this legacy message'
assert str(restored.last_message.client_id) == str(message.client_id)
assert restored.last_message.sender_id == student.pk
assert restored.messages.count() == 1
print('legacy-data-preserved')
"""
        with tempfile.TemporaryDirectory(prefix='anordesk-migration-') as directory:
            environment = {**os.environ, 'DATABASE_URL': f'sqlite:///{Path(directory) / "migration.sqlite3"}',
                           'DJANGO_DEBUG': '1', 'GOOGLE_AUTH_ONLY': '0'}
            result = subprocess.run([sys.executable, '-c', script], cwd=settings.BASE_DIR, env=environment,
                                    capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('legacy-data-preserved', result.stdout)
