from django.conf import settings
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Workspace
from .onboarding import build_onboarding_workspace_v1


@receiver(post_save, sender=settings.AUTH_USER_MODEL, dispatch_uid='core.create_onboarding_workspace')
def create_onboarding_workspace(sender, instance, created, raw=False, **kwargs):
    if created and not raw:
        Workspace.objects.create(user=instance, data=build_onboarding_workspace_v1())
