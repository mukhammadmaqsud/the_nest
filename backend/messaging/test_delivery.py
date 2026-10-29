import asyncio
from unittest.mock import patch
from uuid import uuid4

from django.test import TestCase, override_settings
from django.core.cache import cache
from django.core.cache.backends.redis import RedisCache
from rest_framework.test import APIClient

from .test_snapshots import MessengerSnapshotTests
from .limits import action_allowed
from .models import Message, UserBlock
from core import request_limits


@override_settings(GOOGLE_AUTH_ONLY=False)
class MessengerDeliveryTests(TestCase):
    setUp = MessengerSnapshotTests.setUp

    def post(self, action='send', **data):
        return self.api.post('/api/messenger/action/', {'action': action, 'conversationId': self.cid,
                             'clientId': str(uuid4()), 'body': 'Reliable delivery', **data}, format='json')

    @override_settings(REDIS_URL='', CHANNEL_LAYERS={})
    def test_database_delivery_and_open_work_without_a_live_broker(self):
        response = self.post()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.api.force_authenticate(self.bob)
        self.assertEqual(self.api.get(self.history_url).data['messages'][-1]['body'], 'Reliable delivery')
        self.api.force_authenticate(self.other)
        opened = self.post('open', userId=self.alice.pk)
        self.assertEqual(opened.status_code, 200)

    def test_lost_response_retry_and_changed_payload_never_duplicate_a_message(self):
        client_id = str(uuid4())
        first = self.post(clientId=client_id)
        retry = self.post(clientId=client_id)
        self.assertEqual(first.data['message']['id'], retry.data['message']['id'])
        self.assertEqual(Message.objects.filter(client_id=client_id).count(), 1)
        changed = self.post(clientId=client_id, body='Different payload')
        self.assertEqual(changed.status_code, 409)

    def test_committed_send_succeeds_when_live_publication_fails(self):
        with override_settings(REDIS_URL='redis://127.0.0.1:1/0'), patch('messaging.views.publish_events', side_effect=ConnectionError('private broker details')):
            with self.assertLogs('messaging.views', level='WARNING'):
                response = self.post()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Message.objects.filter(body='Reliable delivery').count(), 1)

    def test_membership_blocks_private_requests_and_methods_are_enforced(self):
        self.assertEqual(APIClient().post('/api/messenger/action/', {}, format='json').status_code, 401)
        self.assertEqual(self.api.get('/api/messenger/action/').status_code, 405)
        self.assertEqual(self.post('delete').status_code, 400, 'ambiguous legacy delete is not exposed over HTTP')
        self.api.force_authenticate(self.other)
        self.assertEqual(self.post().status_code, 404)
        self.api.force_authenticate(self.alice)
        UserBlock.objects.create(owner=self.bob, person=self.alice)
        self.assertEqual(self.post().status_code, 403)
        self.assertFalse(Message.objects.filter(body='Reliable delivery').exists())

    def test_csrf_is_required_before_writing(self):
        self.api = APIClient(enforce_csrf_checks=True)
        self.api.force_authenticate(self.alice)
        self.assertEqual(self.post().status_code, 403)
        token = self.api.get('/api/auth/csrf/').data['csrfToken']
        self.api.credentials(HTTP_X_CSRFTOKEN=token)
        self.assertEqual(self.post().status_code, 200)

    def test_http_and_socket_actions_share_the_same_send_quota(self):
        cache.clear()
        self.assertEqual(self.post().status_code, 200)
        for _ in range(59):
            self.assertTrue(action_allowed(self.alice.pk, 'send'))
        self.assertFalse(action_allowed(self.alice.pk, 'send'))
        self.assertEqual(self.post().status_code, 429)

    def test_live_publication_has_a_bounded_deadline(self):
        from asgiref.sync import async_to_sync
        from .views import bounded_publish
        async def unavailable(events):
            await asyncio.Future()
        with patch('messaging.views.publish_events', unavailable), self.assertLogs('messaging.views', level='WARNING'):
            async_to_sync(bounded_publish)([(self.alice.pk, {})])

    @override_settings(REQUEST_LIMITS_ENABLED=True, REDIS_URL='', CHANNEL_LAYERS={})
    def test_shared_limiter_cache_failure_does_not_block_committing_a_send(self):
        unavailable = RedisCache('redis://127.0.0.1:1/0', {'KEY_PREFIX': 'delivery-outage'})
        request_limits._offline_until.clear()
        request_limits._fallback.clear()
        self.addCleanup(request_limits._offline_until.clear)
        self.addCleanup(request_limits._fallback.clear)
        with patch('core.request_limits.caches', {'default': unavailable}), patch.object(unavailable._cache, 'get_client', side_effect=ConnectionError('synthetic outage')):
            with self.assertLogs('core.request_limits', level='WARNING'):
                response = self.post()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Message.objects.filter(body='Reliable delivery').count(), 1)

    @override_settings(REQUEST_LIMITS_ENABLED=True)
    def test_large_action_payload_is_rejected_before_message_work(self):
        with patch('messaging.views.execute') as execute:
            response = self.post(body='x' * 24_001)
        self.assertEqual(response.status_code, 413)
        execute.assert_not_called()
