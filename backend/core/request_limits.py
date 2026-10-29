"""Shared atomic budgets, before expensive authentication/database work.

Redis is used in production. Development/test LocMem uses its lock; a bounded
process-local fallback keeps reads available during a Redis outage. Password
hashing fails closed if its shared concurrency lease cannot be acquired.
"""
from collections import OrderedDict
from contextlib import contextmanager
from functools import wraps
from io import BytesIO
import hashlib
import hmac
import ipaddress
import logging
import math
import threading
import time
from uuid import uuid4

from django.conf import settings
from django.core.cache import caches, cache as default_cache
from django.core.cache.backends.locmem import LocMemCache
from django.core.cache.backends.redis import RedisCache
from django.http import JsonResponse, HttpResponseNotFound
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle, UserRateThrottle, AnonRateThrottle

logger = logging.getLogger(__name__)
_lock = threading.RLock()
_fallback = OrderedDict()
_leases = {}
_offline_until = {}

# Check all budgets before incrementing any. Rejected traffic cannot consume
# another independent budget, extend a ban, or pass through a parallel race.
_COUNTER = '''
for i,key in ipairs(KEYS) do
 if tonumber(redis.call('GET',key) or '0') >= tonumber(ARGV[(i-1)*3+1]) then
  return {0,tonumber(ARGV[(i-1)*3+3])}
 end
end
for i,key in ipairs(KEYS) do
 local count=redis.call('INCR',key)
 if count == 1 then redis.call('EXPIRE',key,tonumber(ARGV[(i-1)*3+2])) end
end
return {1,0}
'''
_ACQUIRE = '''
local now=redis.call('TIME'); local ms=now[1]*1000+math.floor(now[2]/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ms)
if redis.call('ZCARD',KEYS[1]) >= tonumber(ARGV[1]) then return 0 end
redis.call('ZADD',KEYS[1],ms+45000,ARGV[2]);redis.call('EXPIRE',KEYS[1],46)
return 1
'''


def client_ip(meta):
    # Only the known right-hand proxy hops are trusted, never arbitrary prefixes.
    # Render appends its observed peer. Local/direct servers ignore XFF by default.
    remote = meta.get('REMOTE_ADDR') or '0.0.0.0'
    hops = settings.REQUEST_LIMIT_TRUSTED_PROXY_HOPS
    forwarded = meta.get('HTTP_X_FORWARDED_FOR', '')
    if hops and len(forwarded) <= 2048:
        parts = forwarded.split(',')
        if len(parts) >= hops:
            remote = parts[-hops].strip()
    try:
        address = ipaddress.ip_address(remote)
        if isinstance(address, ipaddress.IPv6Address):
            if address.ipv4_mapped:
                return str(address.ipv4_mapped)
            # IPv6 privacy-address rotation must not reset an attacker's budget.
            return str(ipaddress.ip_network(f'{address}/64', strict=False))
        return str(address)
    except ValueError:
        return '0.0.0.0'


def _key(value):
    digest = hmac.new(settings.SECRET_KEY.encode(), value.encode(), hashlib.sha256).hexdigest()
    return 'request-limit:v1:' + digest


def _backend_id(cache):
    # Django creates cache wrappers per request thread. A circuit breaker tied
    # to object id would retry the same unavailable Redis for every new thread.
    return _key(f'{getattr(cache, "_servers", "")}:{cache.key_prefix}')


def _local_consume(rows, now, store):
    # Called under the cache/process lock; never evict a live key to make room
    # for unbounded new identities. No IP, query or email is stored in cleartext.
    if len(store) >= 4096:
        for key in list(store):
            if store[key][1] <= now:
                del store[key]
    for key, maximum, expiry, wait in rows:
        count, end = store.get(key, (0, expiry))
        if count >= maximum and end > now:
            return wait
        if key not in store and len(store) >= 4096:
            return 1
    for key, _, expiry, _ in rows:
        count, end = store.get(key, (0, expiry))
        store[key] = (count+1 if end > now else 1, expiry)
    return 0


def consume(budgets, *, cache=None):
    """Return seconds to wait, or zero. Each budget is (logical key, max, seconds)."""
    cache = caches['default'] if cache is None or cache is default_cache else cache
    now = time.time()
    rows = [(_key(f'{key}:{int(now//seconds)}'), maximum, (int(now//seconds)+1)*seconds,
             max(1, math.ceil(seconds-now % seconds))) for key, maximum, seconds in budgets]
    if isinstance(cache, LocMemCache):
        # Serialize our counter sequence, while retaining Django cache.clear()
        # and per-cache test isolation. LocMem's own lock is not reentrant.
        with _lock:
            for key, maximum, _, wait in rows:
                if (cache.get(key, 0) or 0) >= maximum:
                    return wait
            for key, _, expiry, _ in rows:
                cache.set(key, cache.get(key, 0)+1, timeout=max(1, math.ceil(expiry-now)+1))
        return 0
    if isinstance(cache, RedisCache) and _offline_until.get(_backend_id(cache), 0) <= time.monotonic():
        try:
            client = cache._cache.get_client(write=True)
            keys = [cache.make_and_validate_key(row[0]) for row in rows]
            args = [value for _, maximum, expiry, wait in rows for value in (maximum, math.ceil(expiry-now)+1, wait)]
            allowed, wait = client.eval(_COUNTER, len(keys), *keys, *args)
            return 0 if allowed else max(1, int(wait))
        except Exception:
            _offline_until[_backend_id(cache)] = time.monotonic()+5
            logger.warning('Shared request limiter unavailable; bounded local read protection active.')
    with _lock:
        return _local_consume(rows, now, _fallback)


class SharedThrottle(SimpleRateThrottle):
    def get_ident(self, request):
        return client_ip(request.META)

    def allow_request(self, request, view):
        if self.rate is None:
            return True
        key = self.get_cache_key(request, view)
        if key is None:
            return True
        self.retry_after = consume([(key, self.num_requests, self.duration)], cache=self.cache)
        return not self.retry_after

    def wait(self):
        return self.retry_after


class SharedUserThrottle(SharedThrottle, UserRateThrottle):
    pass


class SharedAnonThrottle(SharedThrottle, AnonRateThrottle):
    pass


def directory_budget(user_id, rate=60, period=60):
    return (f'throttle_directory_{user_id}', rate, period)


def _local_slot(name, token, maximum):
    with _lock:
        now = time.monotonic()
        for old in list(_leases):
            if _leases[old] <= now:
                del _leases[old]
        if sum(group == name for group, _ in _leases) < maximum:
            _leases[name, token] = now+45
            return True
    return False


@contextmanager
def work_slot(name, maximum, *, local_fallback=0):
    if not settings.REQUEST_LIMITS_ENABLED:
        yield True
        return
    cache, token = caches['default'], uuid4().hex
    key, acquired, redis_client = _key(name), False, None
    unavailable = False
    if isinstance(cache, LocMemCache):
        acquired = _local_slot(name, token, maximum)
    elif isinstance(cache, RedisCache):
        unavailable = True
        if _offline_until.get(_backend_id(cache), 0) <= time.monotonic():
            try:
                redis_client = cache._cache.get_client(write=True)
                key = cache.make_and_validate_key(key)
                acquired = bool(redis_client.eval(_ACQUIRE, 1, key, maximum, token))
                unavailable = False  # A full shared pool is not a cache outage.
            except Exception:
                _offline_until[_backend_id(cache)] = time.monotonic()+5
                redis_client = None
                if local_fallback:
                    logger.warning('Shared sign-in capacity unavailable; bounded local capacity active.')
    if unavailable and local_fallback:
        # Opt-in only: keep Google sign-in available during Redis interruption.
        # Password hashing still fails closed; shared saturation never bypasses.
        redis_client = None
        acquired = _local_slot(name, token, min(maximum, local_fallback))
    try:
        yield acquired
    finally:
        if acquired:
            if redis_client:
                try:
                    redis_client.zrem(key, token)
                except Exception:
                    pass # The lease expires; never delete somebody else's slot.
            else:
                with _lock:
                    _leases.pop((name, token), None)


@contextmanager
def password_slot():
    with work_slot('password-workers', settings.PASSWORD_MAX_CONCURRENT) as acquired:
        yield acquired


def limit_password_work(view):
    @wraps(view)
    def checked(request, *args, **kwargs):
        with password_slot() as acquired:
            if not acquired:
                request._request._rate_busy = True
                return Response({'code': 'server_busy', 'detail': 'Sign-in is busy. Please retry shortly.'},
                    status=503, headers={'Retry-After': '2', 'Cache-Control': 'private, no-store'})
            return view(request, *args, **kwargs)
    return checked


class RequestLimitMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not settings.REQUEST_LIMITS_ENABLED or not request.path.startswith('/api/') or request.method == 'OPTIONS':
            return self.get_response(request)
        ip, path = client_ip(request.META), request.path
        if path.startswith('/api/static/'):
            return self.get_response(request)
        if len(request.META.get('QUERY_STRING', '')) > 2048:
            return self.rejected(request, 414, 'request_too_large')
        # Reject oversized credential submissions before DRF parses/hashes them.
        if request.method == 'POST' and (path.startswith('/api/auth/') or path == '/api/messenger/action/'):
            body_limit = 24_000 if path == '/api/messenger/action/' else 16_384
            try:
                if int(request.META.get('CONTENT_LENGTH') or 0) > body_limit:
                    return self.rejected(request, 413, 'request_too_large')
            except ValueError:
                return self.rejected(request, 400, 'invalid_request')
            body = request.read(body_limit + 1)
            if len(body) > body_limit:
                return self.rejected(request, 413, 'request_too_large')
            request._body = body
            request._stream = BytesIO(body)
        budgets = [(f'ingress:{ip}', 6000, 60), (f'ingress-burst:{ip}', 600, 10)]
        if path in ('/api/auth/login/', '/api/auth/register/', '/api/auth/password-reset/confirm/'):
            budgets.extend([(f'password-ingress:{ip}', 120, 60), (f'password-burst:{ip}', 24, 10)])
        # Verify only the bounded signature/expiry here, without looking up a
        # user or session. Full authentication still happens in the normal view.
        authorization = request.META.get('HTTP_AUTHORIZATION', '')
        if authorization.startswith('Bearer ') and len(authorization) <= 4103:
            from rest_framework_simplejwt.tokens import AccessToken, TokenError
            try:
                token = AccessToken(authorization[7:])
                user_id = str(token['user_id'])
                if user_id.isdecimal() and len(user_id) <= 20:
                    # A revoked but unexpired token must not consume a newly
                    # signed-in device's quota. Token rotation keeps the same sid.
                    session_id = str(token.get('sid', 'legacy'))[:64]
                    budgets.extend([(f'account:{user_id}:{session_id}', 240, 60), (f'account-burst:{user_id}:{session_id}', 60, 10)])
            except (TokenError, KeyError, ValueError, TypeError):
                pass
        wait = consume(budgets)
        if wait:
            return self.rejected(request, 429, 'rate_limited', wait)
        return self.get_response(request)

    @staticmethod
    def rejected(request, status, code, wait=None):
        if request.path.startswith('/api/auth/owner-console'):
            response = HttpResponseNotFound('Not Found')
        else:
            detail = {'request_too_large': 'Request is too large.', 'invalid_request': 'Invalid request.'}.get(
                code, 'Too many requests. Please retry shortly.')
            response = JsonResponse({'code': code, 'detail': detail}, status=status)
        response['Cache-Control'] = 'private, no-store'
        if wait:
            response['Retry-After'] = str(wait)
        return response
