import asyncio
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest.mock import patch
from uuid import uuid4

from channels.db import database_sync_to_async
from channels.testing import WebsocketCommunicator
from django.conf import settings
from django.core.cache import caches
from django.db import connection, close_old_connections
from django.contrib.auth import get_user_model
from django.test import AsyncClient, TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from config.asgi import application
from core.models import AccountDevice, GoogleIdentity, Profile, Workspace
from .models import DirectConversation, Message, SavedContact
from .services import ChatError, execute


class RealtimeMessengerTests(TransactionTestCase):
    def setUp(self):
        caches['default'].clear()
        self.users = []
        for name in ('alice', 'bob', 'outsider', 'private'):
            user = get_user_model().objects.create_user(username=f'chat-{name}')
            Profile.objects.create(user=user, name=name.title(), nickname=f'chat-{name}', is_public=name != 'private')
            self.users.append(user)
        # These existing send/edit/history tests use established public contacts.
        SavedContact.objects.bulk_create([SavedContact(owner=owner, person=person) for owner in self.users[:3]
                                         for person in self.users[:3] if owner != person])
        self.device_ids = {user.pk: str(AccountDevice.objects.create(user=user, slot=1, browser_key=uuid4().hex, name='Test browser').pk) for user in self.users}
        self.sockets = []
        prefix = f'chat-test-{uuid4().hex}'
        self.settings_override = override_settings(GOOGLE_AUTH_ONLY=False, CACHES={**settings.CACHES, 'messenger': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache', 'LOCATION': settings.REDIS_URL, 'KEY_PREFIX': prefix,
        }})
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)

    def token(self, user, google=False, lifetime=None):
        token = AccessToken()
        token['user_id'] = str(user.pk)
        token['sid'] = self.device_ids[user.pk]
        if google:
            token['provider'] = 'google'
        if lifetime:
            token.set_exp(lifetime=lifetime)
        return str(token)

    async def connect(self, user, token=None, everyday=False):
        socket = WebsocketCommunicator(application, '/ws/messenger/', headers=[(b'origin', b'http://localhost:5173')])
        connected, _ = await socket.connect()
        self.assertTrue(connected)
        self.sockets.append(socket)
        await socket.send_json_to({'action': 'authenticate', 'token': token or self.token(user), **({'stickerSet': 'everyday-v1' if everyday is True else everyday} if everyday else {})})
        self.assertEqual((await socket.receive_json_from())['type'], 'ready')
        return socket

    async def request(self, socket, action, **data):
        request_id = str(uuid4())
        await socket.send_json_to({'id': request_id, 'action': action, **data})
        for _ in range(20):
            frame = await socket.receive_json_from(timeout=3)
            if frame.get('id') == request_id:
                return frame
        self.fail('No matching response')

    async def event(self, socket, message_id=None, predicate=None):
        for _ in range(20):
            frame = await socket.receive_json_from(timeout=3)
            if frame.get('type') == 'conversation.updated' and (message_id is None or (frame.get('message') or {}).get('id') == message_id) and (predicate is None or predicate(frame)):
                return frame
        self.fail('No live event')

    async def close_all(self):
        for socket in self.sockets:
            await socket.disconnect()

    async def test_config_requires_authentication_and_does_not_expose_credentials(self):
        api = AsyncClient()
        self.assertEqual((await api.get('/api/messenger/config/')).status_code, 401)
        headers = {'Authorization': f'Bearer {self.token(self.users[0])}'}
        with override_settings(MESSENGER_WEBSOCKET_URL='wss://api.example.com/ws/messenger/'):
            response = await api.get('/api/messenger/config/', headers=headers)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.json()), {'websocketUrl', 'stickers'})
        self.assertEqual(len(response.json()['stickers']), 27, 'all supported variants and legacy message IDs remain valid')
        self.assertEqual(response['Cache-Control'], 'no-store')
        with override_settings(REDIS_URL=''):
            response = await api.get('/api/messenger/config/', headers=headers)
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.json(), {'code': 'messenger_setup_required', 'missing': ['redis']})
            self.assertEqual((await api.get('/api/me/', headers=headers)).status_code, 200)

    async def test_http_send_reaches_live_recipient_and_concurrent_retries_commit_once(self):
        alice, bob = self.users[:2]
        sender, receiver = await self.connect(alice), await self.connect(bob)
        try:
            opened = await self.request(sender, 'open', userId=str(bob.pk))
            cid = opened['conversation']['id']
            api = AsyncClient()
            headers = {'Authorization': f'Bearer {self.token(alice)}'}
            client_id = str(uuid4())
            payload = {'action': 'send', 'conversationId': cid, 'clientId': client_id, 'body': 'HTTP delivery with live notification'}
            first, retry = await asyncio.gather(*[api.post('/api/messenger/action/', payload, content_type='application/json', headers=headers) for _ in range(2)])
            self.assertEqual(first.status_code, 200)
            self.assertEqual(retry.status_code, 200)
            message_id = first.json()['message']['id']
            self.assertEqual(retry.json()['message']['id'], message_id)
            self.assertEqual((await self.event(receiver, message_id))['message']['body'], payload['body'])
            self.assertEqual(await database_sync_to_async(Message.objects.filter(client_id=client_id).count)(), 1)
            await database_sync_to_async(AccountDevice.objects.filter(pk=self.device_ids[alice.pk]).update)(revoked_at=timezone.now())
            response = await api.post('/api/messenger/action/', {**payload, 'clientId': str(uuid4())}, content_type='application/json', headers=headers)
            self.assertEqual(response.status_code, 401)
        finally:
            await self.close_all()

    async def test_everyday_stickers_roundtrip_without_breaking_older_http_and_socket_clients(self):
        from .sticker_compat import EVERYDAY_STICKERS
        alice, bob = self.users[:2]
        sender = await self.connect(alice, everyday='everyday-v2')
        modern = await self.connect(bob, everyday='everyday-v2')
        legacy = await self.connect(bob)
        try:
            cid = (await self.request(sender, 'open', userId=str(bob.pk)))['conversation']['id']
            api = AsyncClient()
            auth = {'Authorization': f'Bearer {self.token(alice)}'}
            modern_auth = {**auth, 'X-Messenger-Sticker-Set': 'everyday-v2'}
            for sticker, emoji in EVERYDAY_STICKERS.items():
                payload = {'action': 'send', 'conversationId': cid, 'clientId': str(uuid4()), 'sticker': sticker}
                response = await api.post('/api/messenger/action/', payload, content_type='application/json', headers=modern_auth)
                self.assertEqual(response.status_code, 200)
                message = response.json()['message']
                self.assertEqual(message['sticker'], sticker)
                self.assertEqual(message['body'], '')
                self.assertEqual((await self.event(modern, message['id']))['message']['sticker'], sticker)
                fallback = (await self.event(legacy, message['id']))['message']
                self.assertEqual((fallback['sticker'], fallback['body']), ('', emoji))
                retry = await api.post('/api/messenger/action/', payload, content_type='application/json', headers=auth)
                self.assertEqual(retry.json()['message']['id'], message['id'])
                self.assertEqual(retry.json()['message']['body'], emoji)
            self.assertEqual(await database_sync_to_async(Message.objects.filter(conversation_id=cid).count)(), 14)
            history_url = f'/api/messenger/conversations/{cid}/history/'
            modern_history = (await api.get(history_url, headers=modern_auth)).json()
            legacy_history = (await api.get(history_url, headers=auth)).json()
            self.assertEqual({row['sticker'] for row in modern_history['messages']}, set(EVERYDAY_STICKERS))
            self.assertTrue(all(not row['sticker'] and row['body'] in EVERYDAY_STICKERS.values() for row in legacy_history['messages']))
            inbox = (await api.get('/api/messenger/inbox/', headers=auth)).json()
            self.assertEqual(inbox['conversations'][0]['lastMessage']['body'], '🎉')
            self.assertEqual(inbox['conversations'][0]['lastMessage']['sticker'], '')
            # A failed or unknown pack cannot become arbitrary content or erase old IDs.
            rejected = await api.post('/api/messenger/action/', {**payload, 'clientId': str(uuid4()), 'sticker': 'unknown-sticker'}, content_type='application/json', headers=modern_auth)
            self.assertEqual(rejected.status_code, 400)
        finally:
            await self.close_all()

    async def test_v1_clients_keep_known_art_and_receive_new_conversation_poses_as_emoji(self):
        alice, bob = self.users[:2]
        sender = await self.connect(alice, everyday='everyday-v2')
        receiver = await self.connect(bob, everyday=True)
        api = AsyncClient()
        headers = {'Authorization': f'Bearer {self.token(alice)}', 'X-Messenger-Sticker-Set': 'everyday-v1'}
        try:
            cid = (await self.request(sender, 'open', userId=str(bob.pk)))['conversation']['id']
            for sticker, expected in [('hello', None), ('studying', '📚'), ('eating', '🥪'), ('calling', '📞'), ('sleeping', '😴'), ('celebrate', '🎉')]:
                sent = await self.request(sender, 'send', conversationId=cid, clientId=str(uuid4()), sticker=sticker)
                message = sent['message']
                self.assertEqual(message['sticker'], sticker)
                event = await self.event(receiver, message['id'])
                self.assertEqual(event['message']['sticker'], '' if expected else sticker)
                self.assertEqual(event['message']['body'], expected or '')
            history = (await api.get(f'/api/messenger/conversations/{cid}/history/', headers=headers)).json()['messages']
            self.assertEqual(history[0]['sticker'], 'hello')
            self.assertEqual([row['body'] for row in history[1:]], ['📚', '🥪', '📞', '😴', '🎉'])
        finally:
            await self.close_all()

    async def test_config_distinguishes_unreachable_broker_without_exposing_connection_details(self):
        api = AsyncClient()
        headers = {'Authorization': f'Bearer {self.token(self.users[0])}'}
        with patch('messaging.views.caches') as cache:
            cache.__getitem__.return_value.get.side_effect = ConnectionError('redis://private-user:private-password@private-host')
            with self.assertLogs('messaging.views', level='WARNING') as logs:
                response = await api.get('/api/messenger/config/', headers=headers)
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {'code': 'messenger_broker_unavailable'})
        self.assertEqual(response['Cache-Control'], 'no-store')
        self.assertNotIn('private-', ''.join(logs.output))
        self.assertEqual((await api.get('/api/me/', headers=headers)).status_code, 200)

    def test_wsgi_reports_missing_websocket_runtime_without_breaking_other_pages(self):
        api = APIClient()
        api.force_authenticate(self.users[0])
        response = api.get('/api/messenger/config/')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.data, {'code': 'messenger_setup_required', 'missing': ['asgi']})
        self.assertEqual(response['Cache-Control'], 'no-store')
        self.assertEqual(api.get('/api/me/').status_code, 200)
        with override_settings(REDIS_URL=''):
            self.assertEqual(api.get('/api/messenger/config/').data['missing'], ['redis', 'asgi'])

    async def test_origins_and_first_frame_authentication(self):
        for origin in (None, b'https://evil.example'):
            socket = WebsocketCommunicator(application, '/ws/messenger/', headers=[(b'origin', origin)] if origin else [])
            self.assertFalse((await socket.connect())[0])
            await socket.disconnect()
        for path, frame in [('/ws/messenger/?token=secret', None), ('/ws/messenger/', {'action': 'inbox'}),
                            ('/ws/messenger/', {'action': 'authenticate', 'token': 'invalid'})]:
            socket = WebsocketCommunicator(application, path, headers=[(b'origin', b'http://localhost:5173')])
            connected, _ = await socket.connect()
            if frame:
                self.assertTrue(connected)
                await socket.send_json_to(frame)
                self.assertEqual((await socket.receive_output())['code'], 4401)
            else:
                self.assertFalse(connected)
            await socket.disconnect()

        with override_settings(REDIS_URL='', CHANNEL_LAYERS={}):
            socket = WebsocketCommunicator(application, '/ws/messenger/', headers=[(b'origin', b'http://localhost:5173')])
            connected, code = await socket.connect()
            self.assertFalse(connected)
            self.assertEqual(code, 1013)
            await socket.disconnect()

    async def test_google_only_socket_uses_same_identity_rules_as_http(self):
        await database_sync_to_async(GoogleIdentity.objects.create)(user=self.users[0], subject='chat-google-sub')
        with override_settings(GOOGLE_AUTH_ONLY=True):
            for user, google in [(self.users[0], False), (self.users[1], True)]:
                socket = WebsocketCommunicator(application, '/ws/messenger/', headers=[(b'origin', b'http://localhost:5173')])
                self.assertTrue((await socket.connect())[0])
                await socket.send_json_to({'action': 'authenticate', 'token': self.token(user, google)})
                self.assertEqual((await socket.receive_output())['code'], 4401)
                await socket.disconnect()
            await self.connect(self.users[0], self.token(self.users[0], True))
            await self.close_all()

    async def test_real_redis_send_pin_delete_retry_read_and_cross_device(self):
        alice, bob, outsider = self.users[:3]
        one, two, device, third = await self.connect(alice), await self.connect(bob), await self.connect(alice), await self.connect(outsider)
        try:
            opened = await self.request(one, 'open', userId=str(bob.pk))
            conversation_id = opened['conversation']['id']
            self.assertTrue(await two.receive_nothing(timeout=0.05), 'opening an empty draft must not notify the peer')
            self.assertTrue(await device.receive_nothing(timeout=0.05))
            client_id = str(uuid4())
            sent = await self.request(one, 'send', conversationId=conversation_id, body='Hello 👋', clientId=client_id)
            message_id = sent['message']['id']
            self.assertEqual((await self.event(two, message_id))['message']['body'], 'Hello 👋')
            self.assertEqual((await self.event(device, message_id))['message']['body'], 'Hello 👋')
            self.assertTrue(await third.receive_nothing(timeout=.05))
            retry = await self.request(one, 'send', conversationId=conversation_id, body='Hello 👋', clientId=client_id)
            self.assertEqual(retry['message']['id'], message_id)
            self.assertEqual(await database_sync_to_async(Message.objects.count)(), 1)
            await self.request(two, 'read', conversationId=conversation_id, messageId=message_id)
            read = await self.event(device, predicate=lambda event: event['conversation']['peerReadId'] == message_id)
            self.assertEqual(read['conversation']['peerReadId'], message_id)
            pinned = await self.request(two, 'pin', conversationId=conversation_id, messageId=message_id)
            self.assertEqual(pinned['conversation']['pinnedMessage']['id'], message_id)
            await self.request(one, 'delete', conversationId=conversation_id, messageId=message_id)
            deleted = await self.event(two, message_id, predicate=lambda event: event['message']['deleted'])
            self.assertTrue(deleted['message']['deleted'])
            self.assertEqual(deleted['message']['body'], '')
            self.assertIsNone(deleted['conversation']['pinnedMessage'])
            deleted_retry = await self.request(one, 'send', conversationId=conversation_id, body='Hello 👋', clientId=client_id)
            self.assertTrue(deleted_retry['message']['deleted'])
            await two.disconnect(); self.sockets.remove(two)
            two = await self.connect(bob)
            recovered = await self.request(two, 'history', conversationId=conversation_id)
            self.assertEqual(recovered['messages'], [])
            self.assertIsNone(recovered['conversation']['pinnedMessage'])
        finally:
            await self.close_all()

    async def test_idle_connections_survive_multiple_blocking_redis_receive_cycles(self):
        alice, bob = await self.connect(self.users[0]), await self.connect(self.users[1])
        try:
            # redis-py 8 defaults to a 5s read timeout; Channels also blocks for
            # 5s. A busy-chat-only test misses healthy idle sockets being killed.
            await asyncio.sleep(11)
            self.assertEqual((await self.request(alice, 'ping'))['type'], 'result')
            opened = await self.request(alice, 'open', userId=str(self.users[1].pk))
            conversation_id = opened['conversation']['id']
            sent = await self.request(alice, 'send', conversationId=conversation_id, body='Still connected after idle', clientId=str(uuid4()))
            received = await self.event(bob, sent['message']['id'])
            self.assertEqual(received['message']['body'], 'Still connected after idle')
        finally:
            await self.close_all()

    async def test_atomic_hardening_with_shared_redis_keeps_authenticated_live_delivery_working(self):
        config = {**settings.CACHES, 'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache', 'LOCATION': settings.REDIS_URL,
            'KEY_PREFIX': 'live-hardening-'+uuid4().hex,
            'OPTIONS': {'socket_connect_timeout': .3, 'socket_timeout': .5},
        }}
        with override_settings(REQUEST_LIMITS_ENABLED=True, REQUEST_LIMIT_TRUSTED_PROXY_HOPS=0, CACHES=config):
            one, two = await self.connect(self.users[0]), await self.connect(self.users[1])
            try:
                cid = (await self.request(one, 'open', userId=str(self.users[1].pk)))['conversation']['id']
                sent = await self.request(one, 'send', conversationId=cid, body='Shared limits live check', clientId=str(uuid4()))
                self.assertEqual((await self.event(two, sent['message']['id']))['message']['body'], 'Shared limits live check')
                self.assertEqual((await self.request(one, 'ping'))['type'], 'result')
                self.assertEqual((await self.request(two, 'history', conversationId=cid))['messages'][0]['id'], sent['message']['id'])
            finally:
                await self.close_all()

    async def test_messenger_privacy_changes_invalidate_both_live_clients_and_recheck_permissions(self):
        sender, owner = self.users[:2]
        one, two = await self.connect(sender), await self.connect(owner)
        try:
            cid = (await self.request(one, 'open', userId=str(owner.pk)))['conversation']['id']
            sent = await self.request(one, 'send', conversationId=cid, body='Earlier consent', clientId=str(uuid4()))
            await self.event(two, sent['message']['id'])
            await SavedContact.objects.filter(owner=owner, person=sender).adelete()
            response = await AsyncClient().patch('/api/me/', {'messagePolicy': 'contacts'}, content_type='application/json', headers={'Authorization': f'Bearer {self.token(owner)}'})
            self.assertEqual(response.status_code, 200)
            for socket in (one, two):
                for _ in range(20):
                    if (await socket.receive_json_from(timeout=3)).get('type') == 'permissions.changed':
                        break
                else:
                    self.fail('Missing live permission invalidation')
            self.assertFalse((await self.request(one, 'history', conversationId=cid))['conversation']['canSend'])
            denied = await self.request(one, 'send', conversationId=cid, body='Forged permission', clientId=str(uuid4()), canSend=True)
            self.assertEqual(denied['code'], 'forbidden')
        finally:
            await self.close_all()

    async def test_http_block_updates_live_clients_and_cannot_be_bypassed_by_socket_frames(self):
        alice, bob = self.users[:2]
        one, two = await self.connect(alice), await self.connect(bob)
        api = AsyncClient()
        headers = {'Authorization': f'Bearer {self.token(alice)}'}
        path = f'/api/messenger/blocks/{bob.pk}/'
        try:
            opened = await self.request(one, 'open', userId=str(bob.pk))
            cid = opened['conversation']['id']
            sent = await self.request(one, 'send', conversationId=cid, body='Earlier', clientId=str(uuid4()))
            await self.event(two, sent['message']['id'])
            self.assertEqual((await api.put(path, headers=headers)).status_code, 200)
            for socket, own in [(one, True), (two, False)]:
                update = await self.event(socket, predicate=lambda event: event['conversation']['blocked'])
                self.assertEqual(update['conversation']['blockedByMe'], own)
                self.assertFalse(update['conversation']['canSend'])
                denied = await self.request(socket, 'send', conversationId=cid, body='Malicious frame', clientId=str(uuid4()))
                self.assertEqual(denied['code'], 'forbidden')
            self.assertEqual(await database_sync_to_async(Message.objects.count)(), 1)
            self.assertEqual((await api.delete(path, headers=headers)).status_code, 200)
            for socket in [one, two]:
                restored = await self.event(socket, predicate=lambda event: not event['conversation']['blocked'])
                self.assertTrue(restored['conversation']['canSend'])
            sent = await self.request(two, 'send', conversationId=cid, body='After unblock', clientId=str(uuid4()))
            self.assertEqual((await self.event(one, sent['message']['id']))['message']['body'], 'After unblock')
        finally:
            await self.close_all()

    async def test_private_threads_search_permissions_and_sticker_validation(self):
        one, two, outsider = await self.connect(self.users[0]), await self.connect(self.users[1]), await self.connect(self.users[2])
        try:
            search = await self.request(one, 'search', query='@chat-')
            self.assertEqual({person['username'] for person in search['users']}, {'chat-bob', 'chat-outsider', 'chat-private'})
            self.assertNotIn('email', search['users'][0])
            uppercase = await self.request(one, 'search', query='@CHAT-BOB')
            self.assertEqual(uppercase['users'][0]['username'], 'chat-bob')
            private = await self.request(one, 'open', userId=str(self.users[3].pk))
            self.assertFalse(private['conversation']['canSend'])
            self.assertEqual(private['conversation']['peer']['name'], '')
            self.assertIsNone(private['conversation']['peer']['role'])
            opened = await self.request(one, 'open', userId=str(self.users[1].pk))
            cid = opened['conversation']['id']
            # Student-student threads work, with canonical pair uniqueness.
            inverse = await self.request(two, 'open', userId=str(self.users[0].pk))
            self.assertEqual(inverse['conversation']['id'], cid)
            for action in ('history', 'send', 'pin', 'delete', 'read'):
                result = await self.request(outsider, action, conversationId=cid, body='stolen', clientId=str(uuid4()), messageId='1')
                self.assertEqual(result['code'], 'not_found')
            for body, sticker in [('', ''), ('x', 'coffee-break'), ('', 'https://evil.example/video'), ('x' * 4001, ''), (True, '')]:
                response = await self.request(one, 'send', conversationId=cid, body=body, sticker=sticker, clientId=str(uuid4()))
                self.assertEqual(response['code'], 'invalid')
            sent = await self.request(one, 'send', conversationId=cid, sticker='coffee-break', clientId=str(uuid4()), senderId=str(self.users[2].pk))
            mid = sent['message']['id']
            self.assertEqual(sent['message']['senderId'], str(self.users[0].pk))
            self.assertEqual(sent['message']['sticker'], 'coffee-break')
            denied = await self.request(two, 'edit', conversationId=cid, messageId=mid, body='changed', revision=0)
            self.assertEqual(denied['code'], 'forbidden')
            other = await self.request(outsider, 'open', userId=str(self.users[0].pk))
            wrong_pin = await self.request(one, 'pin', conversationId=other['conversation']['id'], messageId=mid)
            self.assertEqual(wrong_pin['code'], 'not_found')
            await self.request(one, 'pin', conversationId=cid, messageId=mid)
            unpinned = await self.request(two, 'pin', conversationId=cid, messageId=None)
            self.assertIsNone(unpinned['conversation']['pinnedMessage'])
        finally:
            await self.close_all()

    async def test_malformed_frames_rate_limit_and_expiration(self):
        socket = await self.connect(self.users[0])
        with patch('messaging.consumers.rate_allowed', return_value=False), patch('messaging.consumers.session_allowed') as checked:
            response = await self.request(socket, 'inbox')
            self.assertEqual(response['code'], 'rate_limited')
            checked.assert_not_called()
        await socket.send_to(text_data='[not json')
        self.assertEqual((await socket.receive_output())['code'], 4400)
        await socket.disconnect(); self.sockets.remove(socket)
        socket = await self.connect(self.users[0])
        await socket.send_to(text_data='x' * 24001)
        self.assertEqual((await socket.receive_output())['code'], 4400)
        await socket.disconnect(); self.sockets.remove(socket)
        socket = await self.connect(self.users[0], self.token(self.users[0], lifetime=timedelta(seconds=2)))
        closed = await socket.receive_output(timeout=3)
        self.assertEqual(closed['code'], 4401)
        await self.close_all()

    async def test_unknown_protocol_frames_close_without_database_work(self):
        socket = await self.connect(self.users[0])
        with patch('messaging.consumers.session_allowed') as checked:
            await socket.send_json_to({'id': 'bad-operation', 'action': 'not-a-real-action'})
            self.assertEqual((await socket.receive_json_from())['code'], 'invalid')
            self.assertEqual((await socket.receive_output())['code'], 4400)
            checked.assert_not_called()
        await self.close_all()

    async def test_edits_and_peer_deletion_are_live_revisioned_and_member_scoped(self):
        alice, bob = await self.connect(self.users[0]), await self.connect(self.users[1])
        try:
            opened = await self.request(alice, 'open', userId=str(self.users[1].pk))
            cid = opened['conversation']['id']
            sent = await self.request(alice, 'send', conversationId=cid, body='Original', clientId=str(uuid4()))
            mid = sent['message']['id']
            await self.request(bob, 'pin', conversationId=cid, messageId=mid)
            edited = await self.request(alice, 'edit', conversationId=cid, messageId=mid, body='Corrected', revision=0)
            self.assertEqual(edited['message']['revision'], 1)
            self.assertTrue(edited['message']['editedAt'])
            self.assertEqual(edited['conversation']['lastMessage']['body'], 'Corrected')
            self.assertEqual(edited['conversation']['pinnedMessage']['body'], 'Corrected')
            live = await self.event(bob, mid, predicate=lambda event: event.get('kind') == 'edited')
            self.assertEqual(live['message']['body'], 'Corrected')
            stale = await self.request(alice, 'edit', conversationId=cid, messageId=mid, body='Stale overwrite', revision=0)
            self.assertEqual(stale['code'], 'conflict')
            replay = await self.request(alice, 'edit', conversationId=cid, messageId=mid, body='Corrected', revision=0)
            self.assertEqual(replay['message']['revision'], 1)
            denied = await self.request(bob, 'edit', conversationId=cid, messageId=mid, body='Someone else', revision=1)
            self.assertEqual(denied['code'], 'forbidden')
            removed = await self.request(bob, 'delete', conversationId=cid, messageId=mid)
            self.assertTrue(removed['message']['deleted'])
            self.assertEqual(removed['message']['revision'], 2)
            self.assertIsNone(removed['conversation']['pinnedMessage'])
            self.assertIsNone(removed['conversation']['lastMessage'])
            await self.event(alice, mid, predicate=lambda event: event['message']['deleted'])
            after_delete = await self.request(alice, 'edit', conversationId=cid, messageId=mid, body='Resurrect', revision=2)
            self.assertEqual(after_delete['code'], 'not_found')
        finally:
            await self.close_all()

    def test_focus_sticker_uses_sender_saved_timer_snapshot_and_retries_keep_it(self):
        actor, peer = self.users[:2]
        day = '2026-10-20'
        Workspace.objects.update_or_create(user=actor, defaults={'data': {'timer': {'dailyTotals': {day: {'focusSeconds': 4500, 'completedSessions': 3}}}}})
        Workspace.objects.update_or_create(user=peer, defaults={'data': {'timer': {'dailyTotals': {day: {'focusSeconds': 9000, 'completedSessions': 6}}}}})
        opened, _ = execute(actor, 'open', {'userId': str(peer.pk)})
        payload = {'conversationId': opened['conversation']['id'], 'clientId': str(uuid4()), 'sticker': 'focus-score', 'body': '',
                   'day': day, 'stickerData': {'focusSeconds': 999999, 'sessions': 999}}
        sent, _ = execute(actor, 'send', payload)
        self.assertEqual(sent['message']['stickerData'], {'day': day, 'focusSeconds': 4500, 'sessions': 3})
        Workspace.objects.filter(user=actor).update(data={'timer': {'dailyTotals': {day: {'focusSeconds': 6000, 'completedSessions': 4}}}})
        retried, _ = execute(actor, 'send', payload)
        self.assertEqual(retried['message']['stickerData'], sent['message']['stickerData'])
        self.assertEqual(Message.objects.count(), 1)
        removed, _ = execute(peer, 'delete', {'conversationId': opened['conversation']['id'], 'messageId': sent['message']['id']})
        self.assertEqual(removed['message']['stickerData'], {})
        for invalid in ['not-a-day', '2026-99-99', None]:
            with self.assertRaises(ChatError):
                execute(actor, 'send', {**payload, 'clientId': str(uuid4()), 'day': invalid})

    def test_global_unread_flag_includes_threads_outside_the_first_inbox_page(self):
        actor, peer = self.users[:2]
        old, _ = execute(actor, 'open', {'userId': str(peer.pk)})
        unread, _ = execute(peer, 'send', {'conversationId': old['conversation']['id'], 'body': 'Unread older chat', 'clientId': str(uuid4())})
        DirectConversation.objects.filter(pk=old['conversation']['id']).update(last_activity_at='2020-01-01T00:00:00Z')
        users = get_user_model().objects.bulk_create([get_user_model()(username=f'unread-page-{i}') for i in range(40)])
        Profile.objects.bulk_create([Profile(user=user, nickname=f'unread-page-{i}', name='Peer') for i, user in enumerate(users)])
        threads = DirectConversation.objects.bulk_create([DirectConversation(member_one=actor, member_two=user) for user in users])
        messages = Message.objects.bulk_create([Message(conversation=thread, sender=actor, body='My outgoing message') for thread in threads])
        for thread, message in zip(threads, messages):
            thread.last_message = message
            thread.last_one = message
            thread.last_two = message
        DirectConversation.objects.bulk_update(threads, ['last_message', 'last_one', 'last_two'])
        page, _ = execute(actor, 'inbox', {})
        self.assertTrue(page['hasUnread'])
        self.assertFalse(any(row['unread'] for row in page['conversations']))
        _, events = execute(actor, 'read', {'conversationId': old['conversation']['id'], 'messageId': unread['message']['id']})
        self.assertFalse(next(event for member, event in events if member == actor.pk)['hasUnread'])

    def test_opening_search_results_does_not_add_empty_threads_to_either_inbox(self):
        actor, peer = self.users[:2]
        self.assertEqual(execute(actor, 'search', {'query': 'chat-bob'})[0]['users'][0]['id'], str(peer.pk))
        self.assertEqual(DirectConversation.objects.count(), 0)
        opened, events = execute(actor, 'open', {'userId': str(peer.pk)})
        self.assertEqual(events, [])
        self.assertFalse(opened['conversation']['listed'])
        for member in (actor, peer):
            self.assertEqual(execute(member, 'inbox', {})[0]['conversations'], [])
        execute(actor, 'send', {'conversationId': opened['conversation']['id'], 'body': 'First message', 'clientId': str(uuid4())})
        for member in (actor, peer):
            self.assertEqual(len(execute(member, 'inbox', {})[0]['conversations']), 1)

    async def test_local_message_delete_is_cross_device_but_does_not_delete_peer_copy(self):
        actor, peer = self.users[:2]
        one, second_device, two = await self.connect(actor), await self.connect(actor), await self.connect(peer)
        try:
            cid = (await self.request(one, 'open', userId=str(peer.pk)))['conversation']['id']
            sent = await self.request(two, 'send', conversationId=cid, body='Keep for my peer', clientId=str(uuid4()))
            mid = sent['message']['id']
            await self.request(one, 'pin', conversationId=cid, messageId=mid)
            missing_scope = await self.request(one, 'deleteMessage', conversationId=cid, messageId=mid)
            self.assertEqual(missing_scope['code'], 'invalid')
            self.assertEqual((await self.request(two, 'history', conversationId=cid))['messages'][0]['body'], 'Keep for my peer')
            removed = await self.request(one, 'deleteMessage', conversationId=cid, messageId=mid, forEveryone=False)
            self.assertTrue(removed['message']['hidden'])
            self.assertIsNone(removed['conversation']['pinnedMessage'])
            local = await self.event(second_device, mid, predicate=lambda event: event['message']['hidden'])
            self.assertTrue(local['message']['deleted'])
            remote = await self.event(two, mid, predicate=lambda event: event.get('kind') == 'deleted')
            self.assertEqual(remote['message']['body'], 'Keep for my peer')
            self.assertFalse(remote['message']['deleted'])
            self.assertIsNotNone(remote['conversation']['pinnedMessage'])
            self.assertEqual((await self.request(one, 'history', conversationId=cid))['messages'], [])
            self.assertEqual(len((await self.request(two, 'history', conversationId=cid))['messages']), 1)
            self.assertFalse((await self.request(one, 'inbox'))['hasUnread'])
        finally:
            await self.close_all()

    def test_conversation_delete_scopes_history_and_new_messages_reappear_without_old_history(self):
        actor, peer, outsider = self.users[:3]
        cid = execute(actor, 'open', {'userId': str(peer.pk)})[0]['conversation']['id']
        payload = {'conversationId': cid, 'body': 'Old message', 'clientId': str(uuid4())}
        sent, _ = execute(peer, 'send', payload)
        with self.assertRaises(ChatError):
            execute(outsider, 'deleteConversation', {'conversationId': cid, 'forEveryone': True})
        for action in ('delete', 'deleteConversation'):
            with self.assertRaises(ChatError):
                execute(actor, action, {'conversationId': cid, 'messageId': sent['message']['id'], 'forEveryone': 'false'})
        cleared, _ = execute(actor, 'deleteConversation', {'conversationId': cid, 'forEveryone': False})
        self.assertFalse(cleared['conversation']['listed'])
        self.assertEqual(execute(actor, 'inbox', {})[0]['conversations'], [])
        self.assertEqual(execute(actor, 'history', {'conversationId': cid})[0]['messages'], [])
        self.assertEqual(len(execute(peer, 'history', {'conversationId': cid})[0]['messages']), 1)
        replay, _ = execute(peer, 'send', payload)
        self.assertEqual(replay['message']['id'], sent['message']['id'])
        self.assertEqual(execute(actor, 'inbox', {})[0]['conversations'], [])
        execute(peer, 'send', {**payload, 'body': 'New message', 'clientId': str(uuid4())})
        self.assertEqual([message['body'] for message in execute(actor, 'history', {'conversationId': cid})[0]['messages']], ['New message'])
        self.assertEqual(len(execute(actor, 'inbox', {})[0]['conversations']), 1)
        execute(actor, 'deleteConversation', {'conversationId': cid, 'forEveryone': True})
        for member in (actor, peer):
            self.assertEqual(execute(member, 'inbox', {})[0]['conversations'], [])
            self.assertEqual(execute(member, 'history', {'conversationId': cid})[0]['messages'], [])
        self.assertFalse(Message.objects.exclude(body='', sticker='', sticker_data={}).exists())
        replay, _ = execute(peer, 'send', payload)
        self.assertTrue(replay['message']['deleted'])
        execute(peer, 'send', {**payload, 'body': 'A fresh start', 'clientId': str(uuid4())})
        self.assertEqual([message['body'] for message in execute(actor, 'history', {'conversationId': cid})[0]['messages']], ['A fresh start'])

    def test_new_teacher_and_student_profiles_are_discoverable_and_can_chat(self):
        actor = self.users[0]
        for role in ('TEACHER', 'STUDENT'):
            user = get_user_model().objects.create_user(username=f'new-{role.lower()}')
            profile = Profile.objects.create(user=user, nickname=f'new-{role.lower()}', name='New member', role=role)
            self.assertTrue(profile.is_public)
            found = execute(actor, 'search', {'query': f'@NEW-{role}'})[0]['users']
            self.assertEqual(found[0]['role'], role)
            opened, _ = execute(actor, 'open', {'userId': str(user.pk)})
            self.assertFalse(opened['conversation']['canSend'])
            execute(actor, 'contactRequest', {'conversationId': opened['conversation']['id']})
            execute(user, 'contactRespond', {'conversationId': opened['conversation']['id'], 'accept': True})
            execute(actor, 'send', {'conversationId': opened['conversation']['id'], 'body': 'Hello', 'clientId': str(uuid4())})
            self.assertEqual(len(execute(user, 'inbox', {})[0]['conversations']), 1)

    @override_settings(TEACHER_MODE_ENABLED=True)
    async def test_private_request_requires_owner_acceptance_and_broadcasts_without_profile_leaks(self):
        actor, outsider, owner = self.users[0], self.users[2], self.users[3]
        await Profile.objects.filter(user=owner).aupdate(name='Hidden Teacher', role='TEACHER', bio='Secret biography', interests=['Secret interest'], current_goal='Secret goal')
        sender, recipient, device, stranger = await self.connect(actor), await self.connect(owner), await self.connect(owner), await self.connect(outsider)
        try:
            found = (await self.request(sender, 'search', query='chat-private'))['users'][0]
            self.assertEqual(found, {'id': str(owner.pk), 'name': '', 'username': 'chat-private', 'role': None, 'isPublic': False})
            cid = (await self.request(sender, 'open', userId=str(owner.pk)))['conversation']['id']
            payload = {'conversationId': cid, 'body': 'Must wait', 'clientId': str(uuid4())}
            self.assertEqual((await self.request(sender, 'send', **payload))['code'], 'request_required')
            requested = await self.request(sender, 'contactRequest', conversationId=cid)
            self.assertEqual(requested['conversation']['requestStatus'], 'outgoing')
            incoming = await self.event(recipient, predicate=lambda event: event.get('kind') == 'requested')
            self.assertEqual(incoming['conversation']['requestStatus'], 'incoming')
            self.assertTrue(incoming['hasUnread'])
            await self.event(device, predicate=lambda event: event.get('kind') == 'requested')
            replay = await self.request(sender, 'contactRequest', conversationId=cid)
            self.assertEqual(replay['conversation']['version'], requested['conversation']['version'])
            self.assertTrue(await recipient.receive_nothing(timeout=.05))
            self.assertEqual((await self.request(recipient, 'send', **{**payload, 'clientId': str(uuid4())}))['code'], 'request_required')
            self.assertEqual((await self.request(sender, 'contactRespond', conversationId=cid, accept=True))['code'], 'forbidden')
            self.assertEqual((await self.request(stranger, 'contactRespond', conversationId=cid, accept=True))['code'], 'not_found')
            self.assertEqual((await self.request(recipient, 'contactRespond', conversationId=cid, accept='true'))['code'], 'invalid')
            accepted = await self.request(recipient, 'contactRespond', conversationId=cid, accept=True)
            self.assertTrue(accepted['conversation']['canSend'])
            received = await self.event(sender, predicate=lambda event: event.get('kind') == 'accepted')
            self.assertTrue(received['conversation']['canSend'])
            self.assertEqual(received['conversation']['peer'], found)
            self.assertFalse((await self.request(recipient, 'inbox'))['hasUnread'])
            sent = await self.request(sender, 'send', **payload)
            await self.event(recipient, sent['message']['id'])
            reply = await self.request(recipient, 'send', conversationId=cid, body='Accepted reply', clientId=str(uuid4()))
            self.assertEqual((await self.event(sender, reply['message']['id']))['message']['body'], 'Accepted reply')
            recovered = await self.request(sender, 'history', conversationId=cid)
            for secret in ['Hidden Teacher', 'Secret biography', 'Secret interest', 'Secret goal']:
                self.assertNotIn(secret, str(recovered))
        finally:
            await self.close_all()

    def test_declined_and_cancelled_requests_cannot_be_resent_immediately(self):
        actor, owner = self.users[0], self.users[3]
        cid = execute(actor, 'open', {'userId': str(owner.pk)})[0]['conversation']['id']
        execute(actor, 'contactRequest', {'conversationId': cid})
        execute(owner, 'contactRespond', {'conversationId': cid, 'accept': False})
        self.assertFalse(execute(owner, 'inbox', {})[0]['hasUnread'])
        with self.assertRaises(ChatError) as denied:
            execute(actor, 'contactRequest', {'conversationId': cid})
        self.assertEqual(denied.exception.code, 'request_cooldown')

        DirectConversation.objects.filter(pk=cid).update(requested_at=timezone.now() - timedelta(days=2))
        execute(actor, 'contactRequest', {'conversationId': cid})
        execute(actor, 'deleteConversation', {'conversationId': cid, 'forEveryone': False})
        self.assertEqual(execute(owner, 'inbox', {})[0]['conversations'], [])
        with self.assertRaises(ChatError) as denied:
            execute(actor, 'contactRequest', {'conversationId': cid})
        self.assertEqual(denied.exception.code, 'request_cooldown')

    def test_both_private_accounts_require_consent_and_approved_peers_remain_connected(self):
        actor, public_peer, owner = self.users[0], self.users[1], self.users[3]
        Profile.objects.filter(user=actor).update(is_public=False)
        cid = execute(actor, 'open', {'userId': str(owner.pk)})[0]['conversation']['id']
        for user in (actor, owner):
            self.assertFalse(execute(user, 'history', {'conversationId': cid})[0]['conversation']['canSend'])
        with self.assertRaises(ChatError) as blocked:
            execute(actor, 'clearHistory', {'conversationId': cid, 'forEveryone': True})
        self.assertEqual(blocked.exception.code, 'request_required')
        execute(actor, 'contactRequest', {'conversationId': cid})
        execute(owner, 'contactRespond', {'conversationId': cid, 'accept': True})
        for user in (actor, owner):
            row = execute(user, 'history', {'conversationId': cid})[0]['conversation']
            self.assertTrue(row['canSend'])
            self.assertEqual(row['peer']['name'], '')
            self.assertIsNone(row['peer']['role'])
        other = execute(actor, 'open', {'userId': str(public_peer.pk)})[0]['conversation']['id']
        execute(actor, 'send', {'conversationId': other, 'body': 'I initiated contact', 'clientId': str(uuid4())})
        self.assertTrue(execute(public_peer, 'history', {'conversationId': other})[0]['conversation']['canSend'])
        Profile.objects.filter(user=public_peer).update(is_public=False)
        row = execute(actor, 'history', {'conversationId': other})[0]['conversation']
        self.assertTrue(row['canSend'])
        self.assertEqual(row['peer']['name'], '')

    def test_chat_alias_pin_and_history_settings_are_member_specific(self):
        actor, peer, outsider = self.users[:3]
        cid = execute(actor, 'open', {'userId': str(peer.pk)})[0]['conversation']['id']
        execute(actor, 'send', {'conversationId': cid, 'body': 'Keep on peer', 'clientId': str(uuid4())})
        changed, events = execute(actor, 'chatPreferences', {'conversationId': cid, 'alias': 'My classmate', 'pinned': True})
        self.assertEqual(changed['conversation']['alias'], 'My classmate')
        self.assertTrue(changed['conversation']['pinned'])
        peer_event = next(event for member, event in events if member == peer.pk)
        self.assertEqual(peer_event['conversation']['alias'], '')
        self.assertFalse(peer_event['conversation']['pinned'])
        for data in [{'pinned': 'true'}, {'alias': 'x' * 101}, {}]:
            with self.assertRaises(ChatError):
                execute(actor, 'chatPreferences', {'conversationId': cid, **data})
        with self.assertRaises(ChatError):
            execute(outsider, 'chatPreferences', {'conversationId': cid, 'alias': 'Hack'})
        cleared, _ = execute(actor, 'clearHistory', {'conversationId': cid, 'forEveryone': False})
        self.assertTrue(cleared['conversation']['listed'])
        self.assertEqual(execute(actor, 'history', {'conversationId': cid})[0]['messages'], [])
        self.assertEqual(len(execute(peer, 'history', {'conversationId': cid})[0]['messages']), 1)
        self.assertEqual(len(execute(actor, 'inbox', {})[0]['conversations']), 1)
        execute(actor, 'deleteConversation', {'conversationId': cid, 'forEveryone': False})
        self.assertEqual(execute(actor, 'inbox', {})[0]['conversations'], [])

    def test_pinned_inbox_pagination_has_no_missing_or_duplicate_threads(self):
        actor = self.users[0]
        ids = []
        for index in range(4):
            peer = get_user_model().objects.create_user(username=f'pin-page-{index}')
            Profile.objects.create(user=peer, nickname=f'pin-page-{index}', name='Peer')
            SavedContact.objects.create(owner=peer, person=actor)
            cid = execute(actor, 'open', {'userId': str(peer.pk)})[0]['conversation']['id']
            execute(actor, 'send', {'conversationId': cid, 'body': 'Hello', 'clientId': str(uuid4())})
            ids.append(cid)
        execute(actor, 'chatPreferences', {'conversationId': ids[0], 'pinned': True})
        with patch('messaging.services.PAGE', 1):
            cursor, seen = None, []
            for _ in range(5):
                page, _ = execute(actor, 'inbox', {'before': cursor} if cursor else {})
                seen.extend(row['id'] for row in page['conversations'])
                cursor = page['next']
                if not cursor:
                    break
        self.assertEqual(seen, [ids[0], ids[3], ids[2], ids[1]])

    async def test_disabled_account_is_rejected_on_existing_connection(self):
        socket = await self.connect(self.users[0])
        await database_sync_to_async(Profile.objects.filter(user=self.users[0]).update)(is_deleted=True)
        response = await self.request(socket, 'inbox')
        self.assertEqual(response['code'], 'unauthorized')
        self.assertEqual((await socket.receive_output())['code'], 4401)
        await self.close_all()

    def test_pagination_and_idempotency_conflicts(self):
        alice, bob = self.users[:2]
        opened, _ = execute(alice, 'open', {'userId': str(bob.pk)})
        cid = opened['conversation']['id']
        for index in range(45):
            execute(alice, 'send', {'conversationId': cid, 'body': str(index), 'clientId': str(uuid4())})
        first, _ = execute(bob, 'history', {'conversationId': cid})
        self.assertEqual(len(first['messages']), 40)
        self.assertTrue(first['hasMore'])
        second, _ = execute(bob, 'history', {'conversationId': cid, 'before': first['messages'][0]['id']})
        self.assertEqual(len(second['messages']), 5)
        self.assertFalse(second['hasMore'])
        key = str(uuid4())
        execute(alice, 'send', {'conversationId': cid, 'body': 'original', 'clientId': key})
        with self.assertRaises(ChatError) as failure:
            execute(alice, 'send', {'conversationId': cid, 'body': 'different', 'clientId': key})
        self.assertEqual(failure.exception.code, 'conflict')
        self.assertEqual(DirectConversation.objects.count(), 1)

    async def test_broadcast_from_an_independent_process_uses_shared_redis(self):
        if connection.vendor != 'postgresql':
            self.skipTest('Cross-process DB integration requires PostgreSQL')
        socket = await self.connect(self.users[1])
        code = """
import os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'
django.setup()
from django.db import connection
connection.settings_dict['NAME'] = os.environ['MESSENGER_TEST_DB_NAME']
from django.contrib.auth import get_user_model
from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from messaging.services import execute
from uuid import uuid4
user = get_user_model().objects.get(pk=os.environ['MESSENGER_TEST_SENDER'])
opened, _ = execute(user, 'open', {'userId': os.environ['MESSENGER_TEST_PEER']})
_, events = execute(user, 'send', {'conversationId': opened['conversation']['id'], 'body': 'From another process', 'clientId': str(uuid4())})
for user_id, event in events:
    async_to_sync(get_channel_layer().group_send)(f'messenger.user.{user_id}', {'type': 'chat.event', 'payload': event})
"""
        try:
            # The subprocess shares the isolated Django test DB, never a production DB.
            environment = {**os.environ, 'MESSENGER_TEST_DB_NAME': connection.settings_dict['NAME'],
                           'MESSENGER_TEST_SENDER': str(self.users[0].pk), 'MESSENGER_TEST_PEER': str(self.users[1].pk)}
            process = await asyncio.to_thread(subprocess.run, [sys.executable, '-c', code],
                                              cwd=settings.BASE_DIR, env=environment, capture_output=True, text=True, timeout=15)
            self.assertEqual(process.returncode, 0, process.stderr)
            event = await self.event(socket)
            self.assertEqual(event['message']['body'], 'From another process')
        finally:
            await self.close_all()

    def test_concurrent_retries_create_one_message(self):
        if connection.vendor != 'postgresql':
            self.skipTest('Row-lock concurrency requires PostgreSQL')
        alice, bob = self.users[:2]
        opened, _ = execute(alice, 'open', {'userId': str(bob.pk)})
        key = str(uuid4())
        gate = Barrier(2)
        def send_once():
            close_old_connections()
            try:
                actor = get_user_model().objects.get(pk=alice.pk)
                gate.wait(timeout=5)
                result, _ = execute(actor, 'send', {'conversationId': opened['conversation']['id'], 'clientId': key, 'body': 'Only once'})
                return result['message']['id']
            finally:
                close_old_connections()
        with ThreadPoolExecutor(max_workers=2) as pool:
            one, two = pool.submit(send_once), pool.submit(send_once)
            self.assertEqual(one.result(timeout=10), two.result(timeout=10))
        self.assertEqual(Message.objects.count(), 1)

    async def test_broker_restart_closes_socket_for_authoritative_resync(self):
        socket = await self.connect(self.users[0])
        await database_sync_to_async(caches['messenger'].delete)('messenger:broker-epoch')
        await socket.send_json_to({'action': 'ping', 'id': str(uuid4())})
        self.assertEqual((await socket.receive_output())['code'], 1012)
        await self.close_all()

    async def test_revoking_a_device_closes_its_live_socket(self):
        from core.devices import revoke_device
        socket = await self.connect(self.users[0])
        def revoke():
            revoke_device(AccountDevice.objects.get(pk=self.device_ids[self.users[0].pk]))
        await database_sync_to_async(revoke)()
        output = await socket.receive_output(timeout=3)
        self.assertEqual(output['type'], 'websocket.close')
        self.assertEqual(output['code'], 4401)
        await self.close_all()

    async def test_revoked_session_cannot_receive_events_when_notification_is_lost(self):
        socket = await self.connect(self.users[0])
        await database_sync_to_async(AccountDevice.objects.filter(pk=self.device_ids[self.users[0].pk]).update)(revoked_at=timezone.now())
        from channels.layers import get_channel_layer
        await get_channel_layer().group_send(f'messenger.user.{self.users[0].pk}', {'type': 'chat.event', 'payload': {'type': 'message', 'body': 'Must not leak'}})
        output = await socket.receive_output(timeout=3)
        self.assertEqual(output['type'], 'websocket.close')
        self.assertEqual(output['code'], 4401)
        await self.close_all()

    async def test_revoked_session_cannot_send_when_notification_is_lost(self):
        socket = await self.connect(self.users[0])
        await database_sync_to_async(AccountDevice.objects.filter(pk=self.device_ids[self.users[0].pk]).update)(revoked_at=timezone.now())
        await socket.send_json_to({'action': 'inbox', 'id': 'revoked-operation'})
        self.assertEqual((await socket.receive_json_from())['code'], 'unauthorized')
        self.assertEqual((await socket.receive_output())['code'], 4401)
        await self.close_all()
