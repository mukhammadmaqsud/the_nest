import json
from django.core.management.base import BaseCommand
from messaging.runtime_checks import runtime_checks


class Command(BaseCommand):
    help = 'Check Redis and isolated Messenger delivery without exposing credentials or user data.'

    def handle(self, **options):
        self.stdout.write(json.dumps(runtime_checks(), ensure_ascii=False, indent=2))
