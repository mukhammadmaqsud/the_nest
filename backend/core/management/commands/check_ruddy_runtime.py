import json
from django.core.management.base import BaseCommand
from core.ruddy_runtime import runtime_check


class Command(BaseCommand):
    help = 'Check Gemini key/model metadata without generating answers or exposing secrets.'

    def handle(self, *args, **options):
        self.stdout.write(json.dumps(runtime_check(), ensure_ascii=False))
