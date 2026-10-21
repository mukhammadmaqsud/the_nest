"""Store avatars in Supabase Storage; keep legacy local files readable."""
from io import BytesIO
import logging
import re
from urllib.parse import urlsplit
from uuid import uuid4

import requests
from PIL import Image, ImageOps
from django.conf import settings
from django.core.files.storage import FileSystemStorage, Storage
from rest_framework.exceptions import APIException

logger = logging.getLogger(__name__)
REMOTE_NAME = re.compile(r'^supabase/([a-z0-9-]+)/([a-z0-9_-]+)/([a-f0-9]{32})\.webp$')


class AvatarStorageUnavailable(APIException):
    status_code = 503
    default_detail = 'Avatar storage is unavailable. Please try again later.'
    default_code = 'avatar_storage_unavailable'


def storage_configuration():
    try:
        parsed = urlsplit(settings.SUPABASE_URL)
        port = parsed.port
    except ValueError:
        raise AvatarStorageUnavailable() from None
    project = re.fullmatch(r'([a-z0-9-]+)\.supabase\.co', parsed.hostname or '')
    bucket = settings.SUPABASE_AVATAR_BUCKET
    if (parsed.scheme != 'https' or not project or parsed.username or parsed.password
            or port is not None or parsed.path not in ('', '/') or parsed.query or parsed.fragment
            or not settings.SUPABASE_SERVICE_ROLE_KEY or not re.fullmatch(r'[a-z0-9_-]{1,63}', bucket)):
        raise AvatarStorageUnavailable()
    key = settings.SUPABASE_SERVICE_ROLE_KEY
    return project[1], bucket, {'apikey': key, 'Authorization': f'Bearer {key}'}


class AvatarStorage(Storage):
    def __init__(self):
        self.local = FileSystemStorage()

    def _open(self, name, mode='rb'):
        if REMOTE_NAME.fullmatch(name):
            raise NotImplementedError('Remote avatars are delivered by the image CDN.')
        return self.local.open(name, mode)

    def exists(self, name):
        return False if REMOTE_NAME.fullmatch(name) else self.local.exists(name)

    def _save(self, name, content):
        if not settings.SUPABASE_URL and not settings.SUPABASE_SERVICE_ROLE_KEY:
            if settings.IS_RENDER or not settings.DEBUG:
                raise AvatarStorageUnavailable()
            return self.local.save(name, content)
        project, bucket, headers = storage_configuration()
        identifier = uuid4().hex
        content.seek(0)
        with Image.open(content) as source:
            image = ImageOps.exif_transpose(source)
            image.thumbnail((512, 512), Image.Resampling.LANCZOS)
            image = image.convert('RGBA' if 'A' in image.getbands() else 'RGB')
            output = BytesIO()
            image.save(output, format='WEBP', quality=88)
        endpoint = f'https://{project}.supabase.co/storage/v1/object/{bucket}/{identifier}.webp'
        try:
            configuration = requests.get(f'https://{project}.supabase.co/storage/v1/bucket/{bucket}',
                headers=headers, timeout=(3, 10), allow_redirects=False)
            metadata = configuration.json() if configuration.status_code == 200 else None
            if not isinstance(metadata, dict) or metadata.get('public') is not True:
                raise AvatarStorageUnavailable()
            response = requests.post(endpoint, data=output.getvalue(),
                headers={**headers, 'Content-Type': 'image/webp', 'x-upsert': 'false', 'cache-control': '31536000'},
                timeout=(3, 20), allow_redirects=False)
            if response.status_code not in (200, 201):
                raise AvatarStorageUnavailable()
        except (requests.RequestException, ValueError):
            logger.warning('Avatar storage upload failed; existing profile image was retained.')
            raise AvatarStorageUnavailable() from None
        return f'supabase/{project}/{bucket}/{identifier}.webp'

    def url(self, name):
        remote = REMOTE_NAME.fullmatch(name)
        if remote:
            project, bucket, identifier = remote.groups()
            return f'https://{project}.supabase.co/storage/v1/object/public/{bucket}/{identifier}.webp'
        return self.local.url(name)

    def delete(self, name):
        remote = REMOTE_NAME.fullmatch(name)
        if not remote:
            return self.local.delete(name)
        project, bucket, headers = storage_configuration()
        if (project, bucket) != remote.groups()[:2]:
            return
        response = requests.delete(f'https://{project}.supabase.co/storage/v1/object/{bucket}',
            headers=headers, json={'prefixes': [f'{remote[3]}.webp']}, timeout=(3, 10), allow_redirects=False)
        if response.status_code not in (200, 204):
            raise AvatarStorageUnavailable()
