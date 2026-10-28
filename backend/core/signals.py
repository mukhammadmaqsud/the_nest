from django.conf import settings
from django.db.models.signals import post_migrate, post_save
from django.dispatch import receiver

from .models import Workspace
from .onboarding import build_onboarding_workspace


@receiver(post_save, sender=settings.AUTH_USER_MODEL, dispatch_uid='core.create_onboarding_workspace')
def create_onboarding_workspace(sender, instance, created, raw=False, **kwargs):
    if created and not raw:
        Workspace.objects.create(user=instance, data=build_onboarding_workspace())


@receiver(post_migrate, dispatch_uid='core.finish_pending_account_files')
def finish_pending_account_files(sender, using='default', **kwargs):
    if sender.label != 'core':
        return
    from django.db import connections
    from .models import AccountDeletion
    # Targeted migrations and historical-DB tests may predate this table.
    if AccountDeletion._meta.db_table not in connections[using].introspection.table_names():
        return
    from .account_deletion import cleanup_file
    for key in AccountDeletion.objects.using(using).filter(completed_at__isnull=True).values_list('pk', flat=True)[:10]:
        cleanup_file(key, using)
