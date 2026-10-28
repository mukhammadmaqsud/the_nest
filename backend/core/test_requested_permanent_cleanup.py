import os
from pathlib import Path
import subprocess
import sys
import tempfile

from django.conf import settings
from django.test import SimpleTestCase


class RequestedPermanentCleanupTests(SimpleTestCase):
    def test_requested_soft_deleted_account_is_physically_removed_once(self):
        script = r'''
import django
django.setup()
from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.utils import timezone
from datetime import timedelta
call_command('migrate','core','0021',verbosity=0)
apps=MigrationExecutor(connection).loader.project_state([('core','0021_account_deletion_receipts')]).apps
User=apps.get_model('auth','User'); Profile=apps.get_model('core','Profile'); Workspace=apps.get_model('core','Workspace')
Identity=apps.get_model('core','GoogleIdentity'); Device=apps.get_model('core','AccountDevice')
source=User.objects.create(pk=2,username='discard-fixture',email='discard-fixture@example.invalid',is_active=False)
kept=User.objects.create(pk=20,username='kept-fixture',email='kept-fixture@example.invalid',password='unchanged-kept-password')
other=User.objects.create(pk=30,username='other-fixture',email='other-fixture@example.invalid')
for user,nick in [(source,'mukhammadmansur'),(kept,'muhammadmansur'),(other,'unrelated-fixture')]:
    Profile.objects.create(user=user,nickname=nick,name=nick,is_deleted=user.pk==2)
    Workspace.objects.create(user=user,data={'sentinel':user.pk},is_deleted=user.pk==2)
    Device.objects.create(user=user,slot=1,browser_key=str(user.pk)*20,name='Fixture')
Identity.objects.create(user=kept,subject='unchanged-kept-google')
before=dict(User.objects.filter(pk=20).values().get())
call_command('migrate','core','0022',verbosity=0)
assert not User.objects.filter(pk=2).exists()
assert not Profile.objects.filter(user_id=2).exists()
assert not Workspace.objects.filter(user_id=2).exists()
assert not Device.objects.filter(user_id=2).exists()
assert dict(User.objects.filter(pk=20).values().get())==before
assert Workspace.objects.get(user_id=20).data=={'sentinel':20}
assert not Workspace.objects.get(user_id=20).is_deleted
assert Identity.objects.get(user_id=20).subject=='unchanged-kept-google'
assert Device.objects.get(user_id=20).revoked_at is None
assert User.objects.filter(pk=30).exists()
from core.models import AccountDeletion
receipt=AccountDeletion.objects.get(deleted_user_id=2)
assert receipt.completed_at is not None
assert receipt.summary['workspaces']==1
call_command('migrate','core','0022',verbosity=0)
assert AccountDeletion.objects.filter(deleted_user_id=2).count()==1
print('permanent-cleanup-verified')
'''
        with tempfile.TemporaryDirectory(prefix='anordesk-requested-purge-') as directory:
            environment = {**os.environ, 'DJANGO_SETTINGS_MODULE':'config.settings', 'DJANGO_DEBUG':'1',
                'DATABASE_URL':f'sqlite:///{Path(directory)/"migration.sqlite3"}', 'OWNER_CONSOLE_EMAILS':''}
            result = subprocess.run([sys.executable,'-c',script], cwd=settings.BASE_DIR, env=environment,
                capture_output=True, text=True, timeout=50)
            self.assertEqual(result.returncode,0,result.stderr)
            self.assertIn('permanent-cleanup-verified',result.stdout)
