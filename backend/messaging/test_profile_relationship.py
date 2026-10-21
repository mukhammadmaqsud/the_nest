from datetime import timedelta
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Profile
from .models import DirectConversation, Message, SavedContact, UserBlock
from .services import execute


@override_settings(GOOGLE_AUTH_ONLY=False)
class ProfileRelationshipTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.viewer, cls.owner, cls.stranger = [get_user_model().objects.create_user(username=f'relationship-{i}') for i in range(3)]
        for user in (cls.viewer, cls.owner, cls.stranger):
            Profile.objects.create(user=user, nickname=user.username, name='Hidden name', bio='Hidden bio',
                                   is_public=False, phone_number='+998901234567', phone_visibility='everyone')

    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(self.viewer)
        self.url = f'/api/messenger/relationship/{self.owner.pk}/'

    def approve(self):
        opened, _ = execute(self.viewer, 'open', {'userId': self.owner.pk})
        identifier = opened['conversation']['id']
        execute(self.viewer, 'contactRequest', {'conversationId': identifier})
        execute(self.owner, 'contactRespond', {'conversationId': identifier, 'accept': True})
        return identifier

    def test_new_private_relationship_is_read_only_and_works_without_broker(self):
        with override_settings(REDIS_URL='', CHANNEL_LAYERS={}):
            response = self.api.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, {'version': 0, 'canSend': False, 'requestStatus': 'none',
                                         'canRequest': True, 'blocked': False, 'blockedByMe': False})
        self.assertEqual(response['Cache-Control'], 'private, no-store')
        self.assertFalse(DirectConversation.objects.exists())
        self.assertFalse(Message.objects.exists())
        self.assertEqual(self.api.post(self.url, {}).status_code, 405)

    def test_pending_direction_and_acceptance_match_websocket_permissions(self):
        opened, _ = execute(self.viewer, 'open', {'userId': self.owner.pk})
        identifier = opened['conversation']['id']
        execute(self.viewer, 'contactRequest', {'conversationId': identifier})
        self.assertEqual(self.api.get(self.url).data['requestStatus'], 'outgoing')
        self.api.force_authenticate(self.owner)
        incoming = self.api.get(f'/api/messenger/relationship/{self.viewer.pk}/')
        self.assertEqual(incoming.data['requestStatus'], 'incoming')
        self.assertFalse(incoming.data['canSend'])
        execute(self.owner, 'contactRespond', {'conversationId': identifier, 'accept': True})
        for viewer, peer in ((self.viewer, self.owner), (self.owner, self.viewer)):
            self.api.force_authenticate(viewer)
            relation = self.api.get(f'/api/messenger/relationship/{peer.pk}/').data
            current, _ = execute(viewer, 'history', {'conversationId': identifier})
            self.assertEqual(relation, {key: current['conversation'][key] for key in relation})
            self.assertTrue(relation['canSend'])
            self.assertEqual(relation['requestStatus'], 'accepted')

    def test_accepted_relationship_survives_clearing_and_removing_inbox_entry(self):
        identifier = self.approve()
        execute(self.viewer, 'send', {'conversationId': identifier, 'clientId': str(uuid4()), 'body': 'Hello'})
        for action in ('clearHistory', 'deleteConversation'):
            execute(self.viewer, action, {'conversationId': identifier, 'forEveryone': True})
            self.assertTrue(self.api.get(self.url).data['canSend'])
        self.assertFalse(execute(self.viewer, 'inbox', {})[0]['conversations'])
        self.assertEqual(self.api.get(self.url).data['requestStatus'], 'accepted')

    def test_private_profile_stays_redacted_and_another_viewer_gets_no_access(self):
        self.approve()
        self.assertEqual(self.api.get('/api/profiles/relationship-1/').data,
                         {'id': str(self.owner.pk), 'nickname': 'relationship-1', 'isPublic': False})
        self.api.force_authenticate(self.stranger)
        stranger = self.api.get(self.url, {'viewerId': self.viewer.pk})
        self.assertEqual(stranger.data['requestStatus'], 'none')
        self.assertFalse(stranger.data['canSend'])
        self.assertEqual(DirectConversation.objects.count(), 1)

    def test_old_accepted_chat_outside_first_inbox_page_is_found(self):
        identifier = self.approve()
        DirectConversation.objects.filter(pk=identifier).update(last_activity_at=timezone.now() - timedelta(days=1))
        others = get_user_model().objects.bulk_create([get_user_model()(username=f'relationship-page-{i}') for i in range(41)])
        Profile.objects.bulk_create([Profile(user=user, nickname=user.username, is_public=True) for user in others])
        DirectConversation.objects.bulk_create([DirectConversation(member_one=self.viewer, member_two=user, kept_one=True) for user in others])
        inbox, _ = execute(self.viewer, 'inbox', {})
        self.assertEqual(len(inbox['conversations']), 40)
        self.assertNotIn(identifier, [row['id'] for row in inbox['conversations']])
        self.assertTrue(self.api.get(self.url).data['canSend'])

    def test_blocks_and_contacts_only_policy_still_override_acceptance(self):
        self.approve()
        for blocker, person in ((self.owner, self.viewer), (self.viewer, self.owner)):
            block = UserBlock.objects.create(owner=blocker, person=person)
            relation = self.api.get(self.url).data
            self.assertFalse(relation['canSend'])
            self.assertFalse(relation['canRequest'])
            self.assertTrue(relation['blocked'])
            self.assertEqual(relation['blockedByMe'], blocker == self.viewer)
            block.delete()
        Profile.objects.filter(user=self.owner).update(message_policy='contacts')
        self.assertFalse(self.api.get(self.url).data['canSend'])
        SavedContact.objects.create(owner=self.viewer, person=self.owner)
        self.assertFalse(self.api.get(self.url).data['canSend'])
        SavedContact.objects.create(owner=self.owner, person=self.viewer)
        self.assertTrue(self.api.get(self.url).data['canSend'])

    def test_unknown_inactive_deleted_self_and_unauthenticated_requests(self):
        self.assertEqual(APIClient().get(self.url).status_code, 401)
        for peer_id, status in ((self.viewer.pk, 404), (999999, 404), (2**64, 400)):
            self.assertEqual(self.api.get(f'/api/messenger/relationship/{peer_id}/').status_code, status)
        self.owner.is_active = False
        self.owner.save()
        self.assertEqual(self.api.get(self.url).status_code, 404)
        self.owner.is_active = True
        self.owner.save()
        self.owner.profile.delete()
        self.assertEqual(self.api.get(self.url).status_code, 404)
        self.viewer.profile.delete()
        self.assertEqual(self.api.get(self.url).status_code, 403)
