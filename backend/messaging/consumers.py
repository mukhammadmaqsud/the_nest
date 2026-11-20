import asyncio
import json
import logging
import time
from uuid import uuid4
from asgiref.sync import sync_to_async
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings
from django.core.cache import caches
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from core.authentication import AccountAuthentication
from core.models import Profile
from core.devices import session_active
from core.request_limits import client_ip, consume
from .services import ChatError, execute
from .limits import action_allowed
from .sticker_compat import sticker_payload, supported_set

logger = logging.getLogger(__name__)


@database_sync_to_async
def authenticate(token):
    auth = AccountAuthentication()
    validated = auth.get_validated_token(token)
    user = auth.get_user(validated)
    if settings.GOOGLE_AUTH_ONLY and (validated.get('provider') != 'google' or not hasattr(user, 'google_identity')):
        raise AuthenticationFailed()
    if not Profile.objects.filter(user=user, user__is_active=True).exists():
        raise AuthenticationFailed()
    return user, int(validated['exp']), str(validated['sid'])


@database_sync_to_async
def session_allowed(user_id, session_id, touch=False):
    profiles = Profile.objects.filter(user_id=user_id, user__is_active=True)
    if not settings.TEACHER_MODE_ENABLED:
        profiles = profiles.exclude(role='TEACHER')
    return profiles.exists() and session_active(user_id, session_id, touch=touch)


@database_sync_to_async
def broker_epoch():
    cache = caches['messenger']
    key = 'messenger:broker-epoch'
    cache.add(key, uuid4().hex, timeout=None)
    return cache.get(key)


@database_sync_to_async
def rate_allowed(user_id, action):
    return action_allowed(user_id, action)


@sync_to_async(thread_sensitive=False)
def connection_allowed(scope):
    if not settings.REQUEST_LIMITS_ENABLED:
        return True
    meta = {'REMOTE_ADDR': (scope.get('client') or ('0.0.0.0', 0))[0]}
    for key, value in scope.get('headers', []):
        if key.lower() == b'x-forwarded-for':
            meta['HTTP_X_FORWARDED_FOR'] = value.decode('ascii', errors='ignore')
    ip = client_ip(meta)
    return not consume([(f'ws-connect:{ip}', 600, 60), (f'ws-connect-burst:{ip}', 120, 10)])


class MessengerConsumer(AsyncJsonWebsocketConsumer):
    async def send_json(self, content, close=False):
        await super().send_json(sticker_payload(content, getattr(self, 'everyday_stickers', False)), close=close)

    @classmethod
    async def encode_json(cls, content):
        return json.dumps(content, ensure_ascii=False, separators=(',', ':'))

    async def connect(self):
        self.user = None
        self.group = None
        self.device_group = None
        self.session_id = None
        self.expires = 0
        self.rate_rejections = 0
        self.last_event_session_check = 0
        # Authenticate in the first TLS frame, never in URL query strings/logs.
        if not settings.REDIS_URL:
            await self.close(code=1013)
            return
        if self.scope.get('query_string'):
            await self.close(code=4400)
            return
        if not await connection_allowed(self.scope):
            await self.close(code=1013)
            return
        await self.accept()
        self.deadline = asyncio.create_task(self.close_after(10, 4401))

    async def close_after(self, delay, code):
        await asyncio.sleep(max(0, delay))
        await self.close(code=code)

    async def disconnect(self, code):
        if hasattr(self, 'deadline'):
            self.deadline.cancel()
        if self.group:
            await self.channel_layer.group_discard(self.group, self.channel_name)
        if self.device_group:
            await self.channel_layer.group_discard(self.device_group, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None, **kwargs):
        if bytes_data is not None or text_data is None or len(text_data.encode('utf-8')) > 24_000:
            await self.close(code=4400)
            return
        try:
            content = json.loads(text_data)
        except (ValueError, RecursionError):
            await self.close(code=4400)
            return
        if not isinstance(content, dict):
            await self.close(code=4400)
            return
        await self.receive_json(content)

    async def receive_json(self, content, **kwargs):
        request_id, action = content.get('id'), content.get('action')
        if not self.user:
            token = content.get('token')
            if action != 'authenticate' or not isinstance(token, str) or len(token) > 4096:
                await self.close(code=4401)
                return
            self.everyday_stickers = supported_set(content.get('stickerSet'))
            try:
                self.user, self.expires, self.session_id = await authenticate(token)
                self.epoch = await broker_epoch()
                self.group = f'messenger.user.{self.user.pk}'
                self.device_group = f'account.device.{self.session_id}'
                await self.channel_layer.group_add(self.group, self.channel_name)
                await self.channel_layer.group_add(self.device_group, self.channel_name)
            except (AuthenticationFailed, InvalidToken, TokenError):
                await self.close(code=4401)
                return
            except Exception:
                logger.exception('Messenger authentication service unavailable')
                await self.close(code=1013)
                return
            self.deadline.cancel()
            self.deadline = asyncio.create_task(self.close_after(self.expires - time.time(), 4401))
            self.last_event_session_check = time.time()
            await self.send_json({'type': 'ready', 'userId': str(self.user.pk)})
            return
        if time.time() >= self.expires:
            await self.close(code=4401)
            return
        if not isinstance(request_id, str) or not 1 <= len(request_id) <= 64 or action not in ('ping', 'inbox', 'search', 'open', 'history', 'send', 'edit', 'delete', 'deleteMessage', 'deleteConversation', 'clearHistory', 'chatPreferences', 'contactRequest', 'contactRespond', 'pin', 'read'):
            await self.send_json({'type': 'error', 'id': request_id if isinstance(request_id, str) else None, 'code': 'invalid'})
            # An invalid protocol frame must not become an unlimited echo loop
            # outside the action budget. Valid actions with invalid inputs still
            # return their normal bounded errors without closing the thread.
            await self.close(code=4400)
            return
        try:
            if not await rate_allowed(self.user.pk, action):
                raise ChatError('rate_limited')
            self.rate_rejections = 0
            if not await session_allowed(self.user.pk, self.session_id, touch=True):
                raise ChatError('unauthorized')
            if action == 'ping':
                if self.epoch != await broker_epoch():
                    await self.close(code=1012)
                    return
                if not await database_sync_to_async(Profile.objects.filter(user_id=self.user.pk, user__is_active=True).exists)():
                    raise ChatError('unauthorized')
                result, events = {}, []
                await self.channel_layer.group_add(self.group, self.channel_name)
                await self.channel_layer.group_add(self.device_group, self.channel_name)
            else:
                result, events = await database_sync_to_async(execute)(self.user, action, content)
            # Database transaction has committed before publishing to either user.
            if events:
                try:
                    for user_id, event in events:
                        await self.channel_layer.group_send(f'messenger.user.{user_id}', {'type': 'chat.event', 'payload': event})
                except Exception:
                    logger.exception('Messenger broadcast delivery failed after database commit')
            await self.send_json({'type': 'result', 'id': request_id, **result})
        except ChatError as error:
            await self.send_json({'type': 'error', 'id': request_id, 'code': error.code})
            if error.code == 'rate_limited':
                self.rate_rejections += 1
                if self.rate_rejections >= 3:
                    await self.close(code=4429)
            if error.code == 'unauthorized':
                await self.close(code=4401)
        except Exception:
            logger.exception('Messenger operation failed')
            await self.send_json({'type': 'error', 'id': request_id, 'code': 'unavailable'})

    async def chat_event(self, event):
        now = time.time()
        if now >= self.expires:
            await self.close(code=4401)
            return
        if now - getattr(self, 'last_event_session_check', 0) >= 30:
            if not await session_allowed(self.user.pk, self.session_id):
                await self.close(code=4401)
                return
            self.last_event_session_check = now
        await self.send_json(event['payload'])

    async def session_revoked(self, event):
        await self.close(code=4401)
