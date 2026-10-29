"""Owner-only, bounded broker checks. Never return credentials or user messages."""
import asyncio
import os
import re
from urllib.parse import urlsplit
from uuid import uuid4

from asgiref.sync import async_to_sync
from channels_redis.core import RedisChannelLayer
from django.conf import settings
from django.core.cache import caches
from django.core.cache.backends.redis import RedisCache
from redis.asyncio import Redis
from redis.asyncio.retry import Retry
from redis.backoff import NoBackoff


def failure_code(error):
    # Provider exception messages can contain credentials. Inspect for known
    # conditions, but expose only fixed codes, never the exception text/URL.
    name = type(error).__name__
    text = str(error).lower()
    if any(word in text for word in ('quota', 'max requests', 'max daily', 'command limit', 'request limit', 'limit exceeded')):
        return 'redis_quota'
    if any(word in text for word in ('max number of clients', 'too many connections', 'maxclients')):
        return 'redis_connections'
    if name in ('AuthenticationError', 'AuthorizationError') or 'wrongpass' in text or 'noauth' in text:
        return 'redis_auth'
    if name == 'NoPermissionError' or 'noperm' in text or 'not allowed' in text or 'unknown command' in text:
        return 'redis_command'
    if isinstance(error, TimeoutError) or name == 'TimeoutError':
        return 'redis_timeout'
    if name in ('ConnectionError', 'ConnectionRefusedError', 'ConnectionResetError', 'gaierror'):
        return 'redis_connection'
    if name in ('UnpicklingError', 'UnicodeDecodeError'):
        return 'redis_cache_format'
    return 'broker_error'


async def broker_checks():
    results = []
    if not settings.REDIS_URL:
        return [{'name': 'Redis', 'code': 'redis_missing'}]
    client = Redis.from_url(settings.REDIS_URL, socket_connect_timeout=1.5, socket_timeout=2,
                            retry=Retry(NoBackoff(), 0))
    try:
        for name, operation in (('Redis aloqa', lambda: client.ping()),
                                ('Atomik limit komandasi', lambda: client.eval('return 1', 0))):
            try:
                await asyncio.wait_for(operation(), 3)
                results.append({'name': name, 'code': 'ok'})
            except Exception as error:
                results.append({'name': name, 'code': failure_code(error)})
                return results
        try:
            cache = caches['messenger']
            if not isinstance(cache, RedisCache):
                results.append({'name': 'Messenger cache', 'code': 'cache_config'})
            else:
                value = await asyncio.wait_for(client.get(cache.make_and_validate_key('messenger:broker-epoch')), 3)
                if value is not None:
                    cache._cache._serializer.loads(value)
                results.append({'name': 'Messenger cache', 'code': 'ok'})
        except Exception as error:
            results.append({'name': 'Messenger cache', 'code': failure_code(error)})
            return results
    finally:
        await client.aclose()
    # A unique namespace cannot receive, publish to or change real user groups.
    config = dict(settings.CHANNEL_LAYERS.get('default', {}).get('CONFIG', {}))
    hosts = config.pop('hosts', [])
    if not hosts:
        return results + [{'name': 'Messenger xabar uzatish', 'code': 'channel_missing'}]
    hosts = [dict(host, socket_connect_timeout=1.5, socket_timeout=3, retry=Retry(NoBackoff(), 0))
             if isinstance(host, dict) else host for host in hosts]
    config.update(hosts=hosts, prefix='anordesk-check-'+uuid4().hex, expiry=10, group_expiry=10)
    layer = RedisChannelLayer(**config)
    async def round_trip():
        channel = await layer.new_channel()
        group, nonce = 'diagnostic', uuid4().hex
        await layer.group_add(group, channel)
        await layer.group_send(group, {'type': 'diagnostic.check', 'nonce': nonce})
        received = await layer.receive(channel)
        if received != {'type': 'diagnostic.check', 'nonce': nonce}:
            raise ValueError('Unexpected diagnostic response')
        await layer.group_discard(group, channel)
    try:
        await asyncio.wait_for(round_trip(), 4)
        results.append({'name': 'Messenger xabar uzatish', 'code': 'ok'})
    except Exception as error:
        results.append({'name': 'Messenger xabar uzatish', 'code': failure_code(error)})
    finally:
        try:
            await asyncio.wait_for(layer.close_pools(), 1)
        except Exception:
            pass
    return results


def runtime_checks(interface='CLI'):
    commit = os.getenv('RENDER_GIT_COMMIT', '')
    try:
        endpoint = urlsplit(settings.MESSENGER_WEBSOCKET_URL)
        _ = endpoint.port  # Invalid configured ports should be reported, not crash the page.
        endpoint_valid = (endpoint.scheme in ('', 'wss') and not endpoint.username and not endpoint.password
                          and not endpoint.query and not endpoint.fragment and endpoint.path == '/ws/messenger/'
                          and (not settings.IS_RENDER or endpoint.scheme == 'wss' and bool(endpoint.hostname)))
    except ValueError:
        endpoint_valid = False
    try:
        checks = async_to_sync(broker_checks)()
    except Exception as error:
        checks = [{'name': 'Messenger diagnostikasi', 'code': failure_code(error)}]
    return {'commit': commit[:7] if re.fullmatch('[0-9a-f]{7,40}', commit) else '—',
            'interface': interface, 'websocket_valid': bool(endpoint_valid),
            'origin_allowed': settings.GOOGLE_FRONTEND_URL in settings.WEBSOCKET_ALLOWED_ORIGINS,
            'request_limits': settings.REQUEST_LIMITS_ENABLED, 'checks': checks}
