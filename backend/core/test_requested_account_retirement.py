import os
from pathlib import Path
import subprocess
import sys
import tempfile

from django.conf import settings
from django.test import SimpleTestCase


class RequestedAccountRetirementTests(SimpleTestCase):
    def test_exact_account_is_retired_without_changing_retained_google_account(self):
        for scenario in ('matched', 'different-email', 'password-kept'):
            with self.subTest(scenario=scenario):
                self.run_scenario(scenario)

    def test_mismatches_abort_without_account_changes(self):
        for scenario in ('wrong-id', 'admin-source', 'inactive-kept'):
            with self.subTest(scenario=scenario):
                self.run_scenario(scenario)

    def test_fresh_database_without_the_pair_is_a_noop(self):
        self.run_scenario('missing')

    def run_scenario(self, scenario):
        script = r'''
import os, django
django.setup()
from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.utils import timezone
from datetime import timedelta
from uuid import uuid4
call_command('migrate', 'core', '0019', verbosity=0)
apps = MigrationExecutor(connection).loader.project_state([('core','0019_unique_account_email')]).apps
User=apps.get_model('auth','User'); Profile=apps.get_model('core','Profile'); Workspace=apps.get_model('core','Workspace')
Identity=apps.get_model('core','GoogleIdentity'); Device=apps.get_model('core','AccountDevice'); Grant=apps.get_model('core','PasswordResetGrant')
Outstanding=apps.get_model('token_blacklist','OutstandingToken'); Blacklisted=apps.get_model('token_blacklist','BlacklistedToken')
scenario=os.environ['ACCOUNT_RETIREMENT_SCENARIO']
if scenario=='missing':
    call_command('migrate','core','0020',verbosity=0)
    assert User.objects.count()==0
    print('retirement-verified')
    raise SystemExit
source_id=3 if scenario=='wrong-id' else 2
source=User.objects.create(pk=source_id,username='source-fixture',email='source-fixture@example.invalid',is_staff=scenario=='admin-source',password='stored-source-fixture')
kept=User.objects.create(pk=20,username='kept-fixture',email='another-fixture@gmail.com' if scenario=='different-email' else 'keptfixture@gmail.com',password='stored-kept-fixture',is_active=scenario!='inactive-kept')
other=User.objects.create(pk=30,username='unrelated-fixture',email='unrelated-fixture@example.invalid',password='stored-other-fixture')
for user,nick in [(source,'mukhammadmansur'),(kept,'muhammadmansur'),(other,'unrelated-fixture')]:
    Profile.objects.create(user=user,nickname=nick,name=nick)
    Workspace.objects.create(user=user,data={'sentinel':user.pk})
    Device.objects.create(user=user,slot=1,browser_key=str(user.pk)*20,name='Fixture',is_primary=True)
    Outstanding.objects.create(user=user,jti='jti-'+str(user.pk),token='synthetic-not-a-real-token',expires_at=timezone.now()+timedelta(days=1))
if scenario!='password-kept':
    Identity.objects.create(user=kept,subject='stable-kept-google-subject')
Identity.objects.create(user=source,subject='discarded-google-subject')
Grant.objects.create(user=source,issued_by=other,token_hash='a'*64,password_fingerprint='b'*64,reason='Synthetic fixture proof',expires_at=timezone.now()+timedelta(minutes=15))
kept_before=dict(User.objects.filter(pk=20).values().get())
other_before=dict(User.objects.filter(pk=30).values().get())
failed=False
try:call_command('migrate','core','0020',verbosity=0)
except RuntimeError:failed=True
assert failed == (scenario in ('wrong-id','admin-source','inactive-kept')), scenario
assert dict(User.objects.filter(pk=20).values().get())==kept_before
assert dict(User.objects.filter(pk=30).values().get())==other_before
assert Workspace.objects.get(user=kept).data=={'sentinel':20}
assert not Workspace.objects.get(user=kept).is_deleted
assert Device.objects.get(user=kept).revoked_at is None
assert not Blacklisted.objects.filter(token__user=kept).exists()
if not failed:
    source.refresh_from_db()
    assert not source.is_active and source.password.startswith('!')
    assert Profile.objects.get(user=source).is_deleted
    assert Workspace.objects.get(user=source).is_deleted
    assert Workspace.objects.get(user=source).data=={'sentinel':2}
    assert Device.objects.get(user=source).revoked_at is not None
    assert not Device.objects.get(user=source).is_primary
    assert Grant.objects.get(user=source).used_at is not None
    assert Blacklisted.objects.filter(token__user=source).exists()
    assert not Identity.objects.filter(user=source).exists()
    if scenario=='password-kept':
        assert not Identity.objects.filter(user=kept).exists()
    else:
        assert Identity.objects.get(user=kept).subject=='stable-kept-google-subject'
    timestamp=Profile.objects.get(user=source).deleted_at
    call_command('migrate','core','0020',verbosity=0)
    assert Profile.objects.get(user=source).deleted_at==timestamp
    if scenario=='password-kept':
        # A fresh verified Google login may link the retained email normally;
        # the removed account's obsolete subject must not intercept it.
        from core.google_auth import resolve_identity
        from django.test import override_settings
        with override_settings(CHANNEL_LAYERS={}):
            identity=resolve_identity({'sub':'discarded-google-subject','email':kept.email,'email_verified':True},'STUDENT')
        assert identity.user_id==20
        assert Workspace.objects.get(user_id=20).data=={'sentinel':20}
else:
    source.refresh_from_db()
    assert source.is_active and source.password=='stored-source-fixture'
    assert not Profile.objects.get(user=source).is_deleted
    assert not Workspace.objects.get(user=source).is_deleted
    assert Device.objects.get(user=source).revoked_at is None
    assert not Blacklisted.objects.filter(token__user=source).exists()
    assert Identity.objects.get(user=source).subject=='discarded-google-subject'
print('retirement-verified')
'''
        with tempfile.TemporaryDirectory(prefix='anordesk-retirement-') as directory:
            environment = {**os.environ, 'DJANGO_SETTINGS_MODULE':'config.settings', 'DJANGO_DEBUG':'1',
                'DATABASE_URL':f'sqlite:///{Path(directory)/"migration.sqlite3"}', 'OWNER_CONSOLE_EMAILS':'',
                'ACCOUNT_RETIREMENT_SCENARIO':scenario}
            result = subprocess.run([sys.executable, '-c', script], cwd=settings.BASE_DIR,
                env=environment, capture_output=True, text=True, timeout=40)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('retirement-verified', result.stdout)
