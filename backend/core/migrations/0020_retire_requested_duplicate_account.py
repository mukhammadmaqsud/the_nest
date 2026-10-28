"""Owner-requested retirement of one known duplicate; keep its sibling intact."""
from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import migrations
from django.utils import timezone


def canonical(value):
    value = value.strip().lower()
    local, separator, domain = value.rpartition('@')
    if separator and domain in ('gmail.com', 'googlemail.com'):
        return local.split('+', 1)[0].replace('.', '') + '@gmail.com'
    return value


def retire_requested_account(apps, schema_editor):
    alias = schema_editor.connection.alias
    User = apps.get_model(*settings.AUTH_USER_MODEL.split('.'))
    Profile = apps.get_model('core', 'Profile')
    source = Profile.objects.using(alias).filter(nickname='mukhammadmansur').first()
    retained = Profile.objects.using(alias).filter(nickname='muhammadmansur').first()
    # New installations and unrelated development databases have no such pair.
    if not source or not retained:
        return
    if source.user_id != 2 or retained.user_id != 20:
        raise RuntimeError('Requested cleanup stopped: account IDs do not match the reviewed pair.')
    users = {u.pk: u for u in User.objects.using(alias).select_for_update().filter(pk__in=[2, 20]).order_by('pk')}
    source_user, keep_user = users.get(2), users.get(20)
    if not source_user or not keep_user:
        raise RuntimeError('Requested cleanup stopped: an account is missing.')
    if source.is_deleted and not source_user.is_active:
        return
    # The owner selected the exact profile, not an auth-provider conversion.
    # Preserve its current email, password, Google identity and sessions as-is.
    if retained.is_deleted or not keep_user.is_active:
        raise RuntimeError('Requested cleanup stopped: retained account is unavailable.')
    protected = {canonical(value) for value in settings.OWNER_CONSOLE_EMAILS}
    if source_user.is_staff or source_user.is_superuser or canonical(source_user.email) in protected:
        raise RuntimeError('Requested cleanup stopped: source account has administrator protection.')
    # Standard soft deletion: no private content moves to the retained account.
    # These updates, credential revocations and the migration record commit once.
    now = timezone.now()
    User.objects.using(alias).filter(pk=2).update(is_active=False, password=make_password(None))
    apps.get_model('core', 'GoogleIdentity').objects.using(alias).filter(user_id=2).delete()
    Profile.objects.using(alias).filter(pk=source.pk).update(is_deleted=True, deleted_at=now)
    apps.get_model('core', 'Workspace').objects.using(alias).filter(user_id=2).update(is_deleted=True, deleted_at=now)
    apps.get_model('core', 'AccountDevice').objects.using(alias).filter(user_id=2, revoked_at__isnull=True).update(revoked_at=now, is_primary=False)
    apps.get_model('core', 'PasswordResetGrant').objects.using(alias).filter(user_id=2, used_at__isnull=True).update(used_at=now)
    Outstanding = apps.get_model('token_blacklist', 'OutstandingToken')
    Blacklisted = apps.get_model('token_blacklist', 'BlacklistedToken')
    ids = Outstanding.objects.using(alias).filter(user_id=2, expires_at__gt=now).values_list('pk', flat=True)
    Blacklisted.objects.using(alias).bulk_create([Blacklisted(token_id=key, blacklisted_at=now) for key in ids], ignore_conflicts=True)


class Migration(migrations.Migration):
    dependencies = [('core', '0019_unique_account_email')]
    operations = [
        # A rollback must not reactivate credentials the owner asked to remove.
        migrations.RunPython(retire_requested_account, migrations.RunPython.noop),
    ]
