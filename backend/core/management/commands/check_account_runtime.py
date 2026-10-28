"""Print deployment facts without connection strings, keys or user content."""
from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import connection


class Command(BaseCommand):
    help = 'Report database engine/durability and owner-console configuration without secrets.'

    def handle(self, *args, **options):
        connection.ensure_connection()
        self.stdout.write(f'Database engine: {connection.vendor}')
        self.stdout.write(f'Owner allowlist configured: {bool(settings.OWNER_CONSOLE_EMAILS)}')
        self.stdout.write(f'Google OAuth configured: {bool(settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)}')
        if connection.vendor == 'sqlite' and (settings.IS_RENDER or not settings.DEBUG):
            self.stdout.write(self.style.WARNING('Production is using SQLite. Verify durable storage and backups before launch.'))
        self.stdout.write('Backup and restore readiness must be checked with the database provider; this command does not claim that a backup exists.')
