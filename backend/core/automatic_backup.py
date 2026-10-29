"""Daily private off-server backups, including catch-up after Render Free sleeps.

Only the ASGI server starts the daemon. Management commands/builds never do.
A database lease serializes multiple processes. Success requires downloading the
uploaded archive and checking its exact size/hash before retention can delete anything.
"""
from datetime import timedelta
import hashlib
import logging
import re
import threading
from uuid import uuid4

import requests
from django.conf import settings
from django.db import close_old_connections, transaction
from django.utils import timezone

from .avatar_storage import storage_configuration, AvatarStorageUnavailable
from .database_backup import create_backup
from .models import DatabaseBackupState

logger = logging.getLogger(__name__)
PREFIX = 'database/v1/'
ARCHIVE = re.compile(r'^\d{8}T\d{6}Z-[a-f0-9]{32}\.json\.gz$')
MAX_BYTES = 50 * 1024 * 1024
_thread = None
_thread_lock = threading.Lock()


class BackupError(Exception):
    pass


def storage_error_status(response):
    """Storage can wrap its 404/409 error inside an HTTP 400 response."""
    if response.status_code != 400:
        return response.status_code
    try:
        body = response.json()
        if isinstance(body, dict):
            code = str(body.get('statusCode', ''))
            if code in ('404', '409'):
                return int(code)
            if body.get('code') == 'NoSuchBucket' or body.get('message') == 'Bucket not found':
                return 404
    except ValueError:
        pass
    return response.status_code


class PrivateBackupStorage:
    def __init__(self):
        try:
            project, _, self.headers = storage_configuration()
        except AvatarStorageUnavailable:
            raise BackupError('storage_configuration') from None
        self.bucket = settings.DATABASE_BACKUP_BUCKET
        if (not re.fullmatch(r'[a-z0-9_-]{1,63}', self.bucket)
                or self.bucket == settings.SUPABASE_AVATAR_BUCKET):
            raise BackupError('unsafe_bucket')
        self.base = f'https://{project}.supabase.co/storage/v1'

    def request(self, method, path, **kwargs):
        try:
            return requests.request(method, self.base + path, headers={**self.headers, **kwargs.pop('headers', {})},
                                    timeout=(5, 90), allow_redirects=False, **kwargs)
        except requests.RequestException:
            raise BackupError('storage_network') from None

    def ensure_private(self):
        response = self.request('GET', f'/bucket/{self.bucket}')
        if storage_error_status(response) == 404:
            created = self.request('POST', '/bucket', json={'id': self.bucket, 'name': self.bucket,
                'public': False, 'file_size_limit': MAX_BYTES, 'allowed_mime_types': ['application/gzip', 'text/plain']})
            if storage_error_status(created) not in (200, 201, 409):
                raise BackupError(f'bucket_create_http_{created.status_code}')
            response = self.request('GET', f'/bucket/{self.bucket}')
        if response.status_code != 200:
            raise BackupError(f'bucket_access_http_{response.status_code}')
        try:
            metadata = response.json()
        except ValueError:
            raise BackupError('bucket_access') from None
        if not isinstance(metadata, dict) or metadata.get('public') is not False:
            # Never upload sensitive data into a public bucket or silently alter it.
            raise BackupError('unsafe_bucket')

    def upload(self, name, source, size, content_type):
        response = self.request('POST', f'/object/{self.bucket}/{name}', data=source,
            headers={'Content-Type': content_type, 'Content-Length': str(size),
                     'x-upsert': 'false', 'cache-control': 'no-store'})
        if response.status_code not in (200, 201):
            raise BackupError('upload_failed')

    def verify(self, name, size, digest):
        response = self.request('GET', f'/object/authenticated/{self.bucket}/{name}', stream=True)
        try:
            if response.status_code != 200:
                raise BackupError('verification_failed')
            received, checksum = 0, hashlib.sha256()
            for chunk in response.iter_content(1024 * 1024):
                received += len(chunk)
                if received > size:
                    raise BackupError('verification_failed')
                checksum.update(chunk)
            if received != size or checksum.hexdigest() != digest:
                raise BackupError('verification_failed')
        except requests.RequestException:
            raise BackupError('storage_network') from None
        finally:
            response.close()

    def retain(self, current):
        # Only our exact archive names, plus their checksum sidecars, are eligible.
        rows = []
        for offset in range(0, 10_000, 100):
            response = self.request('POST', f'/object/list/{self.bucket}', json={
                'prefix': PREFIX, 'limit': 100, 'offset': offset, 'sortBy': {'column': 'name', 'order': 'desc'}})
            if response.status_code != 200:
                raise BackupError('retention_failed')
            try:
                page = response.json()
            except ValueError:
                raise BackupError('retention_failed') from None
            if not isinstance(page, list) or any(not isinstance(row, dict) for row in page):
                raise BackupError('retention_failed')
            rows.extend(row['name'] for row in page if isinstance(row.get('name'), str))
            if len(page) < 100:
                break
        else:
            raise BackupError('retention_failed')
        cutoff = (timezone.now() - timedelta(days=settings.DATABASE_BACKUP_RETENTION_DAYS)).strftime('%Y%m%dT%H%M%SZ')
        # A checksum sidecar is uploaded only after the archive was read back
        # and verified. Interrupted/unverified uploads cannot displace good copies.
        names = set(rows)
        archives = {name for name in names if ARCHIVE.fullmatch(name)}
        verified = sorted((name for name in archives if name+'.sha256' in names), reverse=True)
        protected = set(verified[:7])
        stale = [PREFIX + name for name in sorted(archives, reverse=True)
                 if name not in protected and name[:16] < cutoff and PREFIX + name != current]
        for offset in range(0, len(stale), 50):
            paths = [path for name in stale[offset:offset+50] for path in (name, name+'.sha256')]
            response = self.request('DELETE', f'/object/{self.bucket}', json={'prefixes': paths})
            if response.status_code not in (200, 204):
                raise BackupError('retention_failed')


def run_backup(*, force=False):
    if not settings.DATABASE_BACKUP_ENABLED:
        return False
    now, token = timezone.now(), uuid4()
    with transaction.atomic():
        DatabaseBackupState.objects.get_or_create(pk=1)
        state = DatabaseBackupState.objects.select_for_update().get(pk=1)
        if state.lease_until and state.lease_until > now:
            return False
        if state.last_attempt and state.last_attempt > now - timedelta(seconds=60 if force else 900):
            return False
        if not force and state.last_success and state.last_success.date() == now.date():
            return False
        state.last_attempt, state.lease_token, state.lease_until = now, token, now + timedelta(hours=2)
        state.save(update_fields=['last_attempt', 'lease_token', 'lease_until'])
    try:
        storage = PrivateBackupStorage()
        storage.ensure_private()
        output, size, digest = create_backup()
        name = f'{PREFIX}{now:%Y%m%dT%H%M%SZ}-{token.hex}.json.gz'
        try:
            if size > MAX_BYTES:
                raise BackupError('archive_too_large')
            storage.upload(name, output, size, 'application/gzip')
            storage.verify(name, size, digest)
            sidecar = f'{digest}  {name.rsplit("/", 1)[1]}\n'.encode('ascii')
            storage.upload(name+'.sha256', sidecar, len(sidecar), 'text/plain')
        finally:
            output.close()
        # Persist the verified receipt before best-effort cleanup. Cleanup failure
        # must never mislabel a verified fresh backup as missing.
        DatabaseBackupState.objects.filter(pk=1, lease_token=token).update(
            last_success=timezone.now(), object_name=name, sha256=digest, size=size, error='', cleanup_error='')
        try:
            storage.retain(name)
        except Exception as error:
            code = str(error) if isinstance(error, BackupError) else 'retention_failed'
            DatabaseBackupState.objects.filter(pk=1, lease_token=token).update(cleanup_error=code)
            logger.warning('Database backup retention failed: %s', code)
        logger.info('Database backup uploaded and verified (%s bytes).', size)
        return True
    except Exception as error:
        # Provider response bodies, URLs, exception messages and credentials stay out of logs.
        code = str(error) if isinstance(error, BackupError) else 'backup_failed'
        DatabaseBackupState.objects.filter(pk=1, lease_token=token).update(error=code)
        logger.warning('Automatic database backup failed: code=%s', code)
        return False
    finally:
        DatabaseBackupState.objects.filter(pk=1, lease_token=token).update(lease_token=None, lease_until=None)


def _run(*, once=False):
    try:
        run_backup(force=once)
    except Exception:
        logger.warning('Automatic backup scheduler unavailable; retrying later.')
    finally:
        close_old_connections()


def request_backup():
    threading.Thread(target=_run, kwargs={'once': True}, name='database-backup-now', daemon=True).start()


def start_scheduler():
    global _thread
    if not settings.DATABASE_BACKUP_ENABLED:
        return
    with _thread_lock:
        if _thread and _thread.is_alive():
            return
        def loop():
            threading.Event().wait(30)
            while True:
                _run()
                threading.Event().wait(900)
        _thread = threading.Thread(target=loop, name='database-backup-schedule', daemon=True)
        _thread.start()


def backup_status():
    state = DatabaseBackupState.objects.filter(pk=1).first()
    explanations = {
        'storage_configuration': 'Supabase server kaliti yoki saqlash manzili sozlanmagan. Serverdagi Storage sozlamalarini tekshiring.',
        'unsafe_bucket': 'Zaxira uchun alohida yopiq bucket kerak. Ochiq yoki avatar bucket’iga yozish rad etildi.',
        'bucket_create': 'Yopiq saqlash joyini yaratib bo‘lmadi. Supabase server kalitining huquqlarini tekshiring.',
        'bucket_access': 'Zaxira saqlash joyiga kirish rad etildi. Supabase server kaliti va bucket’ni tekshiring.',
        'storage_network': 'Supabase bilan aloqa uzildi. Keyingi urinish avtomatik bajariladi.',
        'upload_failed': 'Nusxa yuklanmadi. Supabase ruxsatlari, saqlash hajmi va fayl limitini tekshiring.',
        'verification_failed': 'Yuklangan nusxa tekshiruvdan o‘tmadi. Avvalgi tekshirilgan nusxalar saqlanadi.',
        'archive_too_large': 'Siqilgan nusxa 50 MB’dan katta. Kattaroq backup saqlash joyi yoki alohida PostgreSQL zaxiralash xizmati kerak.',
        'backup_failed': 'Nusxa yaratishda xato bo‘ldi. Server loglarini tekshiring; tizim avtomatik qayta urinadi.',
    }
    return {'enabled': settings.DATABASE_BACKUP_ENABLED,
            'configured': bool(settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY),
            'bucket': settings.DATABASE_BACKUP_BUCKET,
            'retention_days': settings.DATABASE_BACKUP_RETENTION_DAYS,
            'state': state,
            'error_message': explanations.get(state.error.split('_http_')[0], explanations['backup_failed']) if state and state.error else '',
            'running': bool(state and state.lease_until and state.lease_until > timezone.now()),
            'overdue': bool(state and state.last_success and state.last_success < timezone.now()-timedelta(hours=36))}
