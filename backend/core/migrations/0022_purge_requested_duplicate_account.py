"""Complete the owner's explicit duplicate-account removal with physical cleanup."""
from django.conf import settings
from django.db import migrations
from django.db.models import QuerySet
from django.utils import timezone


def purge_requested_duplicate(apps, schema_editor):
    from core.deletion_graph import plan_v1, purge_v1
    using = schema_editor.connection.alias
    Profile = apps.get_model('core', 'Profile')
    profiles = QuerySet(model=Profile, using=using)
    source = profiles.filter(nickname='mukhammadmansur').first()
    kept = profiles.filter(nickname='muhammadmansur').first()
    if not source:
        return
    if source.user_id != 2 or not kept or kept.user_id != 20:
        raise RuntimeError('Requested permanent cleanup stopped: account IDs do not match.')
    User = apps.get_model(*settings.AUTH_USER_MODEL.split('.'))
    users = {user.pk: user for user in User.objects.using(using).select_for_update().filter(pk__in=[2, 20]).order_by('pk')}
    if 2 not in users or 20 not in users or not users[20].is_active or kept.is_deleted:
        raise RuntimeError('Requested permanent cleanup stopped: retained account is unavailable.')
    if users[2].is_staff or users[2].is_superuser:
        raise RuntimeError('Requested permanent cleanup stopped: source account is protected.')
    plan = plan_v1(apps, using, 2)
    counts = {key: rows.count() for key, rows in plan[0].items()}
    avatar = source.avatar.name if source.avatar else ''
    counts['avatars'] = int(bool(avatar))
    purge_v1(apps, using, 2, plan)
    # The deployment/migration records identify this one-off owner request.
    # File removal is performed after all migrations by the durable cleanup queue.
    apps.get_model('core', 'AccountDeletion').objects.using(using).create(
        deleted_user_id=2, summary=counts, avatar_name=avatar,
        completed_at=None if avatar else timezone.now())


class Migration(migrations.Migration):
    dependencies = [
        ('core', '0021_account_deletion_receipts'),
        ('courses', '0003_enrollment_access_source_and_more'),
        ('messaging', '0006_savedcontact_userblock'),
        ('auth', '0012_alter_user_first_name_max_length'),
        ('admin', '0003_logentry_add_action_flag_choices'),
        ('sessions', '0001_initial'),
    ]
    operations = [migrations.RunPython(purge_requested_duplicate, migrations.RunPython.noop)]
