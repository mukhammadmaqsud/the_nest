"""Two server-enforced browser slots, protected primary devices and revocation."""
import logging
import hashlib
import re
import secrets
from datetime import timedelta
from uuid import UUID

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac
from rest_framework.exceptions import APIException
from .models import AccountDevice

logger = logging.getLogger(__name__)
COOKIE = 'anordesk_browser'
WAIT = timedelta(days=30)
ACTIVITY_INTERVAL = timedelta(minutes=5)


class DeviceError(APIException):
    def __init__(self, code, status=403):
        self.status_code = status
        super().__init__({'code': code, 'detail': 'Device session policy does not allow this action.'})


def browser_key(value):
    # The cookie is already 256 random bits and is not an authentication token.
    # Its identifier must survive signing-key rotation, just like its DB row.
    return hashlib.sha256(f'account-browser-v2:{value}'.encode()).hexdigest()


def browser_keys(value):
    # Recognise existing registrations and upgrade them lazily, without freeing
    # slots or identifying a device by its (non-unique) user agent/IP address.
    return {browser_key(value), *(salted_hmac('account-browser-v1', value, secret=secret, algorithm='sha256').hexdigest()
                                 for secret in [settings.SECRET_KEY, *settings.SECRET_KEY_FALLBACKS])}


def browser_name(request):
    agent = request.META.get('HTTP_USER_AGENT', '')[:1000] if request else ''
    browser = next((name for match, name in [('Edg/', 'Edge'), ('SamsungBrowser/', 'Samsung Internet'), ('Firefox/', 'Firefox'), ('FxiOS/', 'Firefox'), ('Chrome/', 'Chrome'), ('CriOS/', 'Chrome'), ('Safari/', 'Safari')] if match in agent), 'Browser')
    system = next((name for match, name in [('Android', 'Android'), ('iPhone', 'iOS'), ('iPad', 'iPadOS'), ('Windows', 'Windows'), ('Macintosh', 'macOS'), ('Linux', 'Linux')] if match in agent), '')
    return f'{browser} · {system}' if system else browser


def find_device(user_id, session_id):
    if not isinstance(session_id, str):
        return None
    try:
        key = UUID(session_id)
    except (ValueError, AttributeError):
        return None
    return AccountDevice.objects.filter(pk=key, user_id=user_id, revoked_at__isnull=True).first()


def session_active(user_id, session_id, touch=False):
    device = find_device(user_id, session_id)
    if not device:
        return False
    if touch:
        now = timezone.now()
        AccountDevice.objects.filter(pk=device.pk, revoked_at__isnull=True, last_seen_at__lt=now - ACTIVITY_INTERVAL).update(last_seen_at=now)
    return True


def enroll_device(user, request=None, device=None):
    """Caller holds the user's row lock. Raw browser cookies are never returned by APIs."""
    value = request.COOKIES.get(COOKIE, '') if request else ''
    if not re.fullmatch(r'[A-Za-z0-9_-]{43}', value):
        value = secrets.token_urlsafe(32)
    key = browser_key(value)
    keys = browser_keys(value)
    rows = list(AccountDevice.objects.filter(user=user, revoked_at__isnull=True))
    if device is not None:
        device = next((row for row in rows if row.pk == device.pk), None)
        if not device:
            raise DeviceError('device_revoked', 401)
    else:
        device = next((row for row in rows if row.browser_key in keys), None)
    if device is None:
        slot = next((slot for slot in (1, 2) if all(row.slot != slot for row in rows)), None)
        if slot is None:
            raise DeviceError('device_limit', 409)
        device = AccountDevice.objects.create(user=user, slot=slot, browser_key=key, name=browser_name(request))
    else:
        # A valid refresh can recover its browser cookie without creating a slot.
        if any(row.pk != device.pk and row.browser_key in keys for row in rows):
            value = secrets.token_urlsafe(32)
            key = browser_key(value)
        device.browser_key, device.last_seen_at = key, timezone.now()
        device.save(update_fields=['browser_key', 'last_seen_at'])
    return device, value


def manages(actor, rows, now=None):
    now = now or timezone.now()
    if not actor or not rows:
        return False
    primary = next((row for row in rows if row.is_primary), None)
    if primary:
        return actor.pk == primary.pk
    oldest = rows[0]
    if actor.pk == oldest.pk:
        return True
    # A protected primary is never included in this inactivity exception.
    return actor.connected_at <= now - WAIT and oldest.last_seen_at < now - WAIT - ACTIVITY_INTERVAL


def device_list(user, session_id):
    rows = list(AccountDevice.objects.filter(user=user, revoked_at__isnull=True))
    actor = next((row for row in rows if str(row.pk) == session_id), None)
    management = manages(actor, rows)
    return {'limit': 2, 'canManage': management, 'items': [
        {'id': str(row.pk), 'name': row.name, 'connectedAt': row.connected_at.isoformat(), 'lastSeenAt': row.last_seen_at.isoformat(),
         'isCurrent': actor is not None and row.pk == actor.pk, 'isPrimary': row.is_primary,
         'canRemove': bool(management and actor and row.pk != actor.pk and not row.is_primary),
         'canMakePrimary': bool(management and not row.is_primary)} for row in rows]}


def notify_revoked(session_id):
    try:
        layer = get_channel_layer()
        if layer:
            async_to_sync(layer.group_send)(f'account.device.{session_id}', {'type': 'session.revoked'})
    except Exception:
        # HTTP and per-frame authorization still reject revoked sessions if Redis
        # is temporarily unavailable. Never undo a committed revocation.
        logger.warning('Device revocation notification unavailable')


def revoke_device(device):
    AccountDevice.objects.filter(pk=device.pk, revoked_at__isnull=True).update(revoked_at=timezone.now(), is_primary=False)
    transaction.on_commit(lambda: notify_revoked(str(device.pk)))


def revoke_account_sessions(user):
    """Caller holds the user lock. Include refresh tokens predating device IDs."""
    from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
    for device in AccountDevice.objects.filter(user=user, revoked_at__isnull=True):
        revoke_device(device)
    ids = OutstandingToken.objects.filter(user=user, expires_at__gt=timezone.now(), blacklistedtoken__isnull=True).values_list('pk', flat=True)
    BlacklistedToken.objects.bulk_create([BlacklistedToken(token_id=key) for key in ids], ignore_conflicts=True)


def change_device(user, session_id, target_id, primary=False):
    with transaction.atomic():
        get_user_model().objects.select_for_update().get(pk=user.pk)
        rows = list(AccountDevice.objects.select_for_update().filter(user=user, revoked_at__isnull=True))
        actor = next((row for row in rows if str(row.pk) == session_id), None)
        target = next((row for row in rows if row.pk == target_id), None)
        if not actor:
            raise DeviceError('device_revoked', 401)
        if not target:
            raise DeviceError('device_missing', 404)
        if not primary and target.is_primary:
            raise DeviceError('device_primary_protected')
        if not manages(actor, rows):
            raise DeviceError('device_management_locked')
        if primary:
            AccountDevice.objects.filter(user=user, revoked_at__isnull=True, is_primary=True).update(is_primary=False)
            AccountDevice.objects.filter(pk=target.pk).update(is_primary=True)
        else:
            if target.pk == actor.pk:
                raise DeviceError('device_use_logout', 400)
            revoke_device(target)
        return device_list(user, session_id)
