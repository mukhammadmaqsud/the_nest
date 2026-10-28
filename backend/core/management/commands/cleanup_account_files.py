from django.core.management.base import BaseCommand
from core.account_deletion import cleanup_file
from core.models import AccountDeletion


class Command(BaseCommand):
    help = 'Retry pending avatar removal after permanent account deletion.'

    def add_arguments(self, parser):
        parser.add_argument('--limit', type=int, default=20)

    def handle(self, *args, **options):
        limit = max(1, min(options['limit'], 100))
        keys = list(AccountDeletion.objects.filter(completed_at__isnull=True).values_list('pk', flat=True)[:limit])
        completed = sum(cleanup_file(key) for key in keys)
        self.stdout.write(f'Completed: {completed}; still pending in this batch: {len(keys)-completed}.')
