import hashlib
from pathlib import Path
from django.apps import apps
from django.contrib.sessions.models import Session
from django.core.management import BaseCommand, CommandError, call_command
from django.db import transaction
from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken
from core.models import AccountDevice, PasswordResetGrant, UsernameRule
from core.username_policy import DEFAULT_RULES


class Command(BaseCommand):
    help = 'Restore a verified data backup only into an empty migrated database; invalidate all old sessions.'

    def add_arguments(self, parser):
        parser.add_argument('--input', required=True)
        parser.add_argument('--sha256', required=True)
        parser.add_argument('--confirm-empty-database', action='store_true', required=True)

    def handle(self, *args, **options):
        path = Path(options['input'])
        if not path.name.endswith('.json.gz') or not path.is_file():
            raise CommandError('Choose a .json.gz backup file.')
        with path.open('rb') as source:
            if hashlib.file_digest(source, 'sha256').hexdigest() != options['sha256'].lower():
                raise CommandError('Backup checksum does not match. Nothing was restored.')
        with transaction.atomic():
            models = [model for model in apps.get_models() if model._meta.managed and not model._meta.proxy
                      and model._meta.label_lower not in ('contenttypes.contenttype', 'auth.permission', 'core.usernamerule')]
            if any(model._base_manager.exists() for model in models):
                raise CommandError('Destination is not empty. Restore into a separate empty migrated database.')
            rules = set(UsernameRule.objects.values_list('term', 'kind', 'match', 'active'))
            if rules and rules != {(*row, True) for row in DEFAULT_RULES}:
                raise CommandError('Destination has custom username rules. Choose an empty migrated database.')
            # Migrations seed these rules. Replace only untouched defaults with
            # the backup's exact configuration, including different primary IDs.
            UsernameRule.objects.all().delete()
            call_command('loaddata', str(path), verbosity=0)
            # Retain existing revocations and revoke every backed-up outstanding
            # JWT, including legacy refreshes without a device ID.
            BlacklistedToken.objects.bulk_create(
                [BlacklistedToken(token_id=pk) for pk in OutstandingToken.objects.values_list('pk', flat=True)], ignore_conflicts=True)
            OutstandingToken.objects.update(token='')
            Session.objects.all().delete()
            AccountDevice.objects.all().delete()
            PasswordResetGrant.objects.all().delete()
        self.stdout.write('Backup restored into the empty database. All users must sign in again.')
