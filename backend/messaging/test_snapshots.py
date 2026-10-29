from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.cache.backends.redis import RedisCache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from core.models import AccountDevice, GoogleIdentity, Profile
from core import request_limits
from .models import Message
from .services import execute
from .views import MessengerReadThrottle


@override_settings(GOOGLE_AUTH_ONLY=False)
class MessengerSnapshotTests(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)
        self.alice, self.bob, self.other = [get_user_model().objects.create_user(username=f'snapshot-{n}') for n in range(3)]
        for user in (self.alice, self.bob, self.other):
            Profile.objects.create(user=user, nickname=user.username, is_public=True)
        conversation = execute(self.alice, 'open', {'userId': self.bob.pk})[0]['conversation']
        self.cid = conversation['id']
        execute(self.alice, 'contactRequest', {'conversationId': self.cid})
        execute(self.bob, 'contactRespond', {'conversationId': self.cid, 'accept': True})
        self.first = execute(self.alice, 'send', {'conversationId': self.cid, 'clientId': str(uuid4()), 'body': 'Old conversation'})[0]['message']
        self.api = APIClient()
        self.api.force_authenticate(self.alice)
        self.history_url = f'/api/messenger/conversations/{self.cid}/history/'

    @override_settings(REDIS_URL='', CHANNEL_LAYERS={})
    def test_existing_chats_and_paginated_history_load_without_live_transport(self):
        self.assertEqual(self.api.get('/api/messenger/config/').status_code, 503)
        for number in range(42):
            execute(self.bob, 'send', {'conversationId': self.cid, 'clientId': str(uuid4()), 'body': f'Past message {number}'})
        before_count = Message.objects.count()
        inbox = self.api.get('/api/messenger/inbox/')
        self.assertEqual(inbox.status_code, 200)
        self.assertEqual([row['id'] for row in inbox.data['conversations']], [self.cid])
        newest = self.api.get(self.history_url)
        self.assertEqual(newest.status_code, 200)
        self.assertTrue(newest.data['hasMore'])
        self.assertEqual(len(newest.data['messages']), 40)
        older = self.api.get(self.history_url, {'before': newest.data['messages'][0]['id']})
        self.assertEqual(older.status_code, 200)
        self.assertEqual(len(older.data['messages']), 3)
        self.assertEqual(older.data['messages'][0]['body'], 'Old conversation')
        for response in (inbox, newest, older):
            self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.assertEqual(Message.objects.count(), before_count)
        self.assertEqual(newest.data['conversation']['readId'], '0', 'reading a snapshot must not send a read receipt')

    def test_snapshots_require_authentication_and_membership(self):
        self.assertEqual(APIClient().get('/api/messenger/inbox/').status_code, 401)
        self.assertEqual(APIClient().get(self.history_url).status_code, 401)
        self.api.force_authenticate(self.other)
        self.assertEqual(self.api.get('/api/messenger/inbox/').data['conversations'], [])
        self.assertEqual(self.api.get(self.history_url).status_code, 404)
        self.api.force_authenticate(self.alice)
        self.alice.profile.delete()
        self.assertEqual(self.api.get('/api/messenger/inbox/').status_code, 403)
        self.assertEqual(self.api.get(self.history_url).status_code, 403)

    @override_settings(REQUEST_LIMITS_ENABLED=True)
    def test_cache_outage_does_not_block_database_reads(self):
        unavailable = RedisCache('redis://127.0.0.1:1/0', {'KEY_PREFIX': 'snapshot-outage'})
        request_limits._offline_until.clear()
        request_limits._fallback.clear()
        self.addCleanup(request_limits._offline_until.clear)
        self.addCleanup(request_limits._fallback.clear)
        with patch('core.request_limits.caches', {'default': unavailable}), \
             patch.object(unavailable._cache, 'get_client', side_effect=ConnectionError('synthetic failure')), \
             self.assertLogs('core.request_limits', level='WARNING'):
            self.assertEqual(self.api.get('/api/messenger/inbox/').status_code, 200)
            self.assertEqual(self.api.get(self.history_url).data['messages'][0]['body'], 'Old conversation')

    def test_private_peer_and_locally_deleted_history_follow_socket_rules(self):
        Profile.objects.filter(user=self.bob).update(is_public=False)
        inbox = self.api.get('/api/messenger/inbox/')
        peer = inbox.data['conversations'][0]['peer']
        self.assertEqual(peer['name'], '')
        self.assertNotIn('avatar', peer)
        self.assertEqual(self.api.get(self.history_url).data['messages'][0]['body'], 'Old conversation')
        execute(self.alice, 'clearHistory', {'conversationId': self.cid})
        self.assertEqual(self.api.get(self.history_url).data['messages'], [])
        self.api.force_authenticate(self.bob)
        self.assertEqual(self.api.get(self.history_url).data['messages'][0]['body'], 'Old conversation')

    def test_endpoints_reject_writes_and_invalid_cursors(self):
        for url in ('/api/messenger/inbox/', self.history_url):
            self.assertEqual(self.api.post(url, {'action': 'deleteConversation'}).status_code, 405)
        for cursor in ('bad json', 'null', '[]', '{}', '{"at":"invalid","id":"1"}'):
            self.assertEqual(self.api.get('/api/messenger/inbox/', {'before': cursor}).status_code, 400)
        self.assertEqual(self.api.get(self.history_url, {'before': 'invalid'}).status_code, 400)
        self.assertEqual(self.api.get('/api/messenger/inbox/', {'action': 'deleteConversation'}).status_code, 200)
        self.assertEqual(Message.objects.count(), 1)

    def test_inbox_and_history_share_a_bounded_read_quota(self):
        with patch.object(MessengerReadThrottle, 'rate', '2/min'):
            self.assertEqual(self.api.get('/api/messenger/inbox/').status_code, 200)
            self.assertEqual(self.api.get(self.history_url).status_code, 200)
            response = self.api.get('/api/messenger/inbox/')
            self.assertEqual(response.status_code, 429)
            self.assertGreater(int(response['Retry-After']), 0)

    @override_settings(GOOGLE_AUTH_ONLY=True)
    def test_google_policy_and_revoked_device_are_enforced_for_snapshots(self):
        api = APIClient()
        device = AccountDevice.objects.create(user=self.alice, slot=1, browser_key='snapshot-test', name='Snapshot test')
        token = AccessToken.for_user(self.alice)
        token['sid'] = str(device.pk)
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        self.assertEqual(api.get(self.history_url).status_code, 401)
        GoogleIdentity.objects.create(user=self.alice, subject='snapshot-test-google')
        token['provider'] = 'google'
        api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        self.assertEqual(api.get(self.history_url).status_code, 200)
        AccountDevice.objects.filter(pk=device.pk).update(revoked_at=timezone.now())
        self.assertEqual(api.get('/api/messenger/inbox/').status_code, 401)
