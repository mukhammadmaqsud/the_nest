"""Portable, consistent data backups. Never includes deployment credentials."""
import gzip
import hashlib
import io
import tempfile
from django.conf import settings
from django.core.management import call_command
from django.db import connection, transaction

# Restore requires fresh login; old sessions/recovery grants must not revive.
EXCLUDED = ['contenttypes', 'auth.permission', 'sessions',
            'core.AccountDevice', 'core.PasswordResetGrant', 'core.DatabaseBackupState']


def create_backup():
    output = tempfile.SpooledTemporaryFile(max_size=8 * 1024 * 1024, mode='w+b')
    try:
        with transaction.atomic():
            if connection.vendor == 'postgresql':
                with connection.cursor() as cursor:
                    cursor.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY')
            with gzip.GzipFile(fileobj=output, mode='wb', mtime=0) as compressed:
                with io.TextIOWrapper(compressed, encoding='utf-8') as text:
                    call_command('dumpdata', format='backup_json', use_base_manager=True, use_natural_foreign_keys=True,
                                 exclude=EXCLUDED, stdout=text, verbosity=0)
        size = output.tell()
        output.seek(0)
        digest = hashlib.file_digest(output, 'sha256').hexdigest()
        output.seek(0)
        return output, size, digest
    except BaseException:
        output.close()
        raise


def runtime_status():
    connection.ensure_connection()
    return {
        'database': connection.vendor,
        'external_database': connection.vendor == 'postgresql',
        'ai_configured': bool(settings.RUBY_AI_ENABLED and settings.GEMINI_API_KEY),
        'ai_daily_limit': settings.RUBY_AI_DAILY_LIMIT,
        'ai_service_limit': settings.RUBY_AI_GLOBAL_DAILY_LIMIT,
        'redis_configured': bool(settings.REDIS_URL),
        'avatar_configured': bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY),
    }
