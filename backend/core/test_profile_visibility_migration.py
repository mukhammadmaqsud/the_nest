import os
from pathlib import Path
import subprocess
import sys
import tempfile

from django.conf import settings
from django.test import SimpleTestCase


class RequestedProfileVisibilityMigrationTests(SimpleTestCase):
    def test_only_the_requested_active_teacher_is_updated_once(self):
        script = """
import os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'
django.setup()
from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
call_command('migrate', 'core', '0010', verbosity=0)
apps = MigrationExecutor(connection).loader.project_state([('core', '0010_alter_profile_is_public')]).apps
User, Profile = apps.get_model('auth', 'User'), apps.get_model('core', 'Profile')
scenario = os.environ['PROFILE_MIGRATION_SCENARIO']
other = User.objects.create(username='another-teacher')
unrelated = Profile.objects.create(user=other, nickname='abduqodir-other', name='Another teacher', role='TEACHER', is_public=False)
if scenario != 'missing':
    user = User.objects.create(username='requested-account', is_active=scenario != 'inactive')
    target = Profile.objects.create(user=user, nickname='abduqodir', name='Abduqodir',
        role='STUDENT' if scenario == 'student' else 'TEACHER', is_deleted=scenario == 'deleted',
        is_public=False, bio='Preserve this biography', current_goal='Preserve this goal')
call_command('migrate', 'core', '0011', verbosity=0)
unrelated.refresh_from_db()
assert unrelated.is_public is False
if scenario != 'missing':
    target.refresh_from_db()
    assert target.is_public == (scenario == 'teacher')
    assert target.bio == 'Preserve this biography'
    assert target.current_goal == 'Preserve this goal'
    if scenario == 'teacher':
        Profile.objects.filter(pk=target.pk).update(is_public=False)
        call_command('migrate', 'core', '0011', verbosity=0)
        target.refresh_from_db()
        assert target.is_public is False
print('profile-visibility-verified')
"""
        for scenario in ('teacher', 'student', 'inactive', 'deleted', 'missing'):
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory(prefix='anordesk-profile-migration-') as directory:
                environment = {
                    **os.environ, 'DATABASE_URL': f'sqlite:///{Path(directory) / "migration.sqlite3"}',
                    'DJANGO_DEBUG': '1', 'GOOGLE_AUTH_ONLY': '0', 'PROFILE_MIGRATION_SCENARIO': scenario,
                }
                result = subprocess.run([sys.executable, '-c', script], cwd=settings.BASE_DIR, env=environment,
                                        capture_output=True, text=True, timeout=30)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertIn('profile-visibility-verified', result.stdout)
