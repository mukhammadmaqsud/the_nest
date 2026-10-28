import os
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from core.database_backup import create_backup


class Command(BaseCommand):
    help = 'Create a private .json.gz data backup and SHA-256 sidecar, without printing user data.'

    def add_arguments(self, parser):
        parser.add_argument('--output', required=True)

    def handle(self, *args, **options):
        path = Path(options['output'])
        if not path.name.endswith('.json.gz'):
            raise CommandError('Choose an output filename ending in .json.gz.')
        if path.exists() or Path(str(path)+'.sha256').exists():
            raise CommandError('Output already exists. Use a new filename.')
        output, size, digest = create_backup()
        try:
            with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as destination:
                while chunk := output.read(1024 * 1024):
                    destination.write(chunk)
            with open(os.open(str(path)+'.sha256', os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as checksum:
                checksum.write(f'{digest}  {path.name}\n')
        finally:
            output.close()
        self.stdout.write(f'Backup created ({size} bytes). Move it to private storage outside this server.')
