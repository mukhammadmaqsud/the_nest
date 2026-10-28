import os
from pathlib import Path
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError, close_old_connections, connection, transaction
from django.test import SimpleTestCase, TestCase, TransactionTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken
from .account_email import canonical_email, email_expression, mailbox_accounts
from .google_auth import resolve_identity
from .models import AccountDevice, EmailQuarantine, GoogleIdentity, Profile, Workspace
from .views import session_response


def make_user(name, email):
    user = get_user_model().objects.create_user(username=name, email=email, password='Only-synthetic-pass!2026')
    Profile.objects.create(user=user, nickname=name, name=name)
    return user


def api_client():
    client = APIClient(enforce_csrf_checks=True)
    client.credentials(HTTP_X_CSRFTOKEN=client.get('/api/auth/csrf/').data['csrfToken'])
    return client


@override_settings(GOOGLE_AUTH_ONLY=False)
class AccountEmailTests(TestCase):
    def setUp(self):
        cache.clear(); self.addCleanup(cache.clear)

    def test_database_blocks_exact_case_space_and_gmail_alias_duplicates(self):
        owner = make_user('mailowner', 'User.Name@gmail.com')
        for email in ['User.Name@gmail.com', ' USER.NAME@GMAIL.COM ', 'username@gmail.com', 'user.name+school@gmail.com', 'username@googlemail.com']:
            with self.subTest(email=email), self.assertRaises(IntegrityError), transaction.atomic():
                make_user('duplicate', email)
        self.assertEqual(mailbox_accounts('User.Name+course@googlemail.com').get().pk, owner.pk)
        other = make_user('workmail', 'learner@school.example')
        make_user('workalias', 'learner+course@school.example')
        self.assertEqual(mailbox_accounts('LEARNER@school.example').get().pk, other.pk)
        for email in ['abc@gmail.com','a.b.c+study@googlemail.com','another+course@academy.example',' User@Example.com ']:
            user = get_user_model().objects.create(username='expression-'+str(get_user_model().objects.count()), email='')
            get_user_model().objects.filter(pk=user.pk).update(email=email)
            self.assertEqual(get_user_model().objects.annotate(key=email_expression()).get(pk=user.pk).key, canonical_email(email))
            get_user_model().objects.filter(pk=user.pk).update(email='')

    def test_registration_order_and_aliases_preserve_exactly_one_account(self):
        client = api_client()
        user = make_user('existinggoogle', 'existinggoogle@gmail.com')
        GoogleIdentity.objects.create(user=user, subject='already-google')
        response = client.post('/api/auth/register/', {'email':'existing.google+study@googlemail.com','nickname':'another-learner','name':'Another','password':'Different-phrase!2026'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.data['code'], 'email_already_registered')
        password_user = make_user('existingpassword', 'existingpassword@gmail.com')
        workspace = Workspace.objects.get(user=password_user)
        identity = resolve_identity({'sub':'password-to-google','email':'existing.password+study@gmail.com','email_verified':True}, 'STUDENT')
        self.assertEqual(identity.user_id, password_user.pk)
        self.assertEqual(Workspace.objects.get(user=password_user).pk, workspace.pk)
        password_user.refresh_from_db(); self.assertFalse(password_user.has_usable_password())

    def test_subject_mismatch_or_email_change_never_selects_another_workspace(self):
        user = make_user('firstgoogle', 'firstgoogle@gmail.com')
        GoogleIdentity.objects.create(user=user, subject='first-subject')
        other = make_user('othergoogle', 'othergoogle@gmail.com')
        with self.assertRaises(ValueError):
            resolve_identity({'sub':'first-subject','email':other.email,'email_verified':True}, 'STUDENT')
        with self.assertRaises(ValueError):
            resolve_identity({'sub':'different-subject','email':user.email,'email_verified':True}, 'STUDENT')
        self.assertFalse(GoogleIdentity.objects.filter(user=other).exists())

    def test_login_never_falls_back_to_an_old_internal_username(self):
        user = make_user('currentowner', 'actual@gmail.com')
        user.username = 'unowned@gmail.com'; user.save(update_fields=['username'])
        client = api_client()
        self.assertEqual(client.post('/api/auth/login/', {'email':'unowned@gmail.com','password':'Only-synthetic-pass!2026'},format='json').status_code,401)
        self.assertEqual(client.post('/api/auth/login/', {'email':'actual@gmail.com','password':'Only-synthetic-pass!2026'},format='json').status_code,200)

    def test_quarantine_cannot_be_reactivated_by_old_username_cookie_or_registration(self):
        user = make_user('quarantined', 'lost@gmail.com')
        old = session_response(user)
        EmailQuarantine.objects.create(user=user, original_email=user.email, canonical_email=user.email)
        user.email=''; user.is_active=False; user.set_unusable_password(); user.save()
        client = api_client()
        self.assertEqual(client.post('/api/auth/login/', {'email':'quarantined','password':'Only-synthetic-pass!2026'},format='json').status_code,401)
        response=client.post('/api/auth/register/', {'email':'l.o.s.t+tag@gmail.com','nickname':'newlearner','name':'Learner','password':'Different-phrase!2026'},format='json')
        self.assertEqual(response.status_code,400)
        user.is_active=True; user.save(update_fields=['is_active'])  # A raw flag change must not lift quarantine.
        client.cookies.update(old.cookies)
        self.assertEqual(client.post('/api/auth/refresh/').status_code,401)
        client.credentials(HTTP_AUTHORIZATION='Bearer '+old.data['accessToken'])
        self.assertEqual(client.get('/api/workspace/').status_code,401)
        with self.assertRaises(ValueError):
            resolve_identity({'sub':'new-mailbox-identity','email':'lost@gmail.com','email_verified':True}, 'STUDENT')


@override_settings(GOOGLE_AUTH_ONLY=False)
class AccountEmailRaceTests(TransactionTestCase):
    def setUp(self):
        cache.clear(); self.addCleanup(cache.clear)
        if connection.vendor != 'postgresql':
            self.skipTest('Real row locking requires PostgreSQL.')

    def test_password_and_google_signup_race_has_one_user_and_only_verified_google_access(self):
        barrier=Barrier(2)
        def run(kind):
            close_old_connections()
            try:
                client=api_client()
                barrier.wait(timeout=10)
                if kind=='password':
                    return client.post('/api/auth/register/', {'email':'r.a.c.e+pw@gmail.com','nickname':'racelearner','name':'Learner','password':'Distinct-race-phrase!2026'},format='json').status_code
                return resolve_identity({'sub':'race-subject','email':'race@gmail.com','email_verified':True},'STUDENT').user_id
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(run,['password','google']))
        self.assertIn(results[0],[200,400])
        self.assertEqual(mailbox_accounts('race@gmail.com').count(),1)
        user=mailbox_accounts('race@gmail.com').get()
        self.assertEqual(GoogleIdentity.objects.get(subject='race-subject').user_id,user.pk)
        self.assertFalse(user.has_usable_password())

    def test_parallel_google_requests_return_same_identity_and_workspace(self):
        barrier=Barrier(2)
        def run(_):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                identity=resolve_identity({'sub':'parallel-subject','email':'parallel@gmail.com','email_verified':True},'STUDENT')
                return identity.user_id
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            ids=list(pool.map(run,range(2)))
        self.assertEqual(ids[0],ids[1])
        self.assertEqual(Workspace.objects.count(),1)


@override_settings(GOOGLE_AUTH_ONLY=False, OWNER_CONSOLE_EMAILS=['supportowner@gmail.com'],
    STORAGES={'default':{'BACKEND':'django.core.files.storage.FileSystemStorage'},'staticfiles':{'BACKEND':'django.contrib.staticfiles.storage.StaticFilesStorage'}})
class EmailQuarantineSupportTests(TestCase):
    def setUp(self):
        cache.clear(); self.addCleanup(cache.clear)
        owner=make_user('supportowner','supportowner@gmail.com')
        GoogleIdentity.objects.create(user=owner,subject='support-owner-subject')
        self.client=api_client()
        self.client.cookies.update(session_response(owner,provider='google').cookies)
        self.target=make_user('savedlearner','duplicate@gmail.com')
        self.legacy = RefreshToken.for_user(self.target)
        self.legacy['provider'] = 'password'
        self.workspace=Workspace.objects.get(user=self.target)
        self.record=EmailQuarantine.objects.create(user=self.target,original_email=self.target.email,canonical_email=self.target.email)
        self.target.email=''; self.target.is_active=False; self.target.set_unusable_password(); self.target.save()

    def support(self,operation='restore-email',**extra):
        return self.client.post(reverse('owner_console:auth_user_support',args=[self.target.pk,operation]),{
            'reason':'Account and email ownership verified using trusted existing contact','verified':'on','email':'new.address@gmail.com',**extra})

    def test_duplicate_is_visible_and_owner_must_verify_before_restore(self):
        response=self.client.get(reverse('owner_console:auth_user_changelist'),{'q':'duplicate@gmail.com'})
        self.assertContains(response,'savedlearner')
        self.assertContains(response,'Takroriy hisob')
        self.assertEqual(self.support(verified='').status_code,200)
        self.assertEqual(self.support(operation='enable').status_code,200)
        self.target.refresh_from_db(); self.assertFalse(self.target.is_active)
        make_user('primary','duplicate@gmail.com')
        response=self.support(email='dupli.cate+tag@googlemail.com')
        self.assertEqual(response.status_code,200)
        self.assertContains(response,'Bu email boshqa hisobga biriktirilgan')
        self.target.refresh_from_db(); self.assertEqual(self.target.email,'')
        self.assertIsNone(EmailQuarantine.objects.get(pk=self.record.pk).resolved_at)

    def test_verified_new_email_restore_preserves_workspace_and_requires_new_password(self):
        response=self.support()
        self.assertEqual(response.status_code,200)
        self.assertContains(response,'/auth/reset#')
        self.target.refresh_from_db()
        self.assertEqual(self.target.email,'newaddress@gmail.com')
        self.assertTrue(self.target.is_active)
        self.assertFalse(self.target.has_usable_password())
        self.assertIsNotNone(EmailQuarantine.objects.get(pk=self.record.pk).resolved_at)
        self.assertEqual(Workspace.objects.get(user=self.target).pk,self.workspace.pk)
        client = api_client()
        client.cookies['anordesk_refresh'] = str(self.legacy)
        self.assertEqual(client.post('/api/auth/refresh/').status_code, 401, 'restoration must not revive a legacy refresh without a device ID')

    def test_google_quarantine_restores_only_original_verified_email(self):
        GoogleIdentity.objects.create(user=self.target,subject='archived-google')
        self.assertEqual(self.support(email='different@gmail.com').status_code,200)
        self.target.refresh_from_db(); self.assertFalse(self.target.is_active)
        self.assertEqual(self.support(email='duplicate@gmail.com').status_code,302)
        self.target.refresh_from_db()
        self.assertTrue(self.target.is_active)
        identity=resolve_identity({'sub':'archived-google','email':'dupli.cate@gmail.com','email_verified':True},'STUDENT')
        self.assertEqual(identity.user_id,self.target.pk)


class AccountEmailMigrationTests(SimpleTestCase):
    def test_legacy_duplicates_are_preserved_and_quarantined_before_index_creation(self):
        script=r'''
import django
django.setup()
from django.core.management import call_command
from django.db import connection, IntegrityError, transaction
from django.db.migrations.executor import MigrationExecutor
call_command('migrate','token_blacklist',verbosity=0)
call_command('migrate','core','0018',verbosity=0)
apps=MigrationExecutor(connection).loader.project_state([('core','0018_account_access_policy')]).apps
User=apps.get_model('auth','User'); Profile=apps.get_model('core','Profile'); Workspace=apps.get_model('core','Workspace')
Identity=apps.get_model('core','GoogleIdentity'); Device=apps.get_model('core','AccountDevice')
users=[]
for i,email in enumerate(['mailbox@gmail.com',' Mail.Box+tag@googlemail.com ','onlypw@example.com','ONLYPW@example.com','onegoogle@gmail.com','one.google+tag@gmail.com','single@example.com']):
    user=User.objects.create(username='legacy-'+str(i),email=email,password='not-a-real-hash')
    Profile.objects.create(user=user,nickname='legacy-'+str(i),name='Legacy')
    Workspace.objects.create(user=user,data={'sentinel':i})
    users.append(user)
Identity.objects.create(user=users[0],subject='verified-subject')
Identity.objects.create(user=users[4],subject='conflicting-subject-one')
Identity.objects.create(user=users[5],subject='conflicting-subject-two')
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken
from django.utils import timezone
from datetime import timedelta
OutstandingToken.objects.create(user_id=users[1].pk,jti='legacy-no-device',token='synthetic-not-a-real-jwt',expires_at=timezone.now()+timedelta(days=1))
import uuid
Device.objects.create(user=users[1],slot=1,browser_key='a'*64,name='Synthetic old device',is_primary=True)
call_command('migrate','core','0019',verbosity=0)
from core.models import EmailQuarantine
assert EmailQuarantine.objects.count()==5
assert User.objects.get(pk=users[0].pk).is_active
assert User.objects.get(pk=users[0].pk).email=='mailbox@gmail.com'
for i in [1,2,3,4,5]:
    user=User.objects.get(pk=users[i].pk)
    assert not user.is_active and user.email==''
    assert Workspace.objects.get(user=user).data=={'sentinel':i}
    assert Profile.objects.get(user=user).nickname=='legacy-'+str(i)
assert Workspace.objects.count()==7
assert Device.objects.get(user=users[1]).revoked_at is not None
assert BlacklistedToken.objects.filter(token__jti='legacy-no-device').exists()
assert not Device.objects.get(user=users[1]).is_primary
assert EmailQuarantine.objects.get(user_id=users[1].pk).original_email==' Mail.Box+tag@googlemail.com '
assert EmailQuarantine.objects.get(user_id=users[1].pk).primary_user_id==users[0].pk
try:
    with transaction.atomic(): User.objects.create(username='cannot-duplicate',email='m.a.i.l.b.o.x+tag@gmail.com')
except IntegrityError: pass
else: raise AssertionError('Missing unique mailbox index')
print('email-migration-verified')
'''
        with tempfile.TemporaryDirectory(prefix='anordesk-email-migration-') as directory:
            environment={**os.environ,'DJANGO_SETTINGS_MODULE':'config.settings','DJANGO_DEBUG':'1','DATABASE_URL':f'sqlite:///{Path(directory)/"migration.sqlite3"}'}
            result=subprocess.run([sys.executable,'-c',script],cwd=settings.BASE_DIR,env=environment,capture_output=True,text=True,timeout=40)
            self.assertEqual(result.returncode,0,result.stderr)
            self.assertIn('email-migration-verified',result.stdout)
