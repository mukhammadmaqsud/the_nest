from uuid import uuid4
from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from core.models import Profile
from .models import DirectConversation, Message, SavedContact
from .services import ChatError, execute


@override_settings(GOOGLE_AUTH_ONLY=False)
class PublicRequestsTests(TestCase):
    def setUp(self):
        cache.clear()
        self.sender, self.owner, self.other = [get_user_model().objects.create_user(username=f'public-request-{i}') for i in range(3)]
        for user in (self.sender, self.owner, self.other):
            Profile.objects.create(user=user, name='Public person', nickname=user.username, is_public=True)
        self.api = APIClient(); self.api.force_authenticate(self.owner)
        self.cid = execute(self.sender, 'open', {'userId': self.owner.pk})[0]['conversation']['id']

    def test_public_visibility_and_forged_send_fields_do_not_grant_write_access(self):
        self.assertEqual(self.owner.profile.message_policy, 'requests')
        with self.assertRaises(ChatError) as denied:
            execute(self.sender, 'send', {'conversationId': self.cid, 'body': 'Bypass', 'clientId': str(uuid4()), 'senderId': self.owner.pk, 'canSend': True})
        self.assertEqual(denied.exception.code, 'request_required')
        self.assertFalse(Message.objects.exists())
        execute(self.sender, 'contactRequest', {'conversationId': self.cid})
        with self.assertRaises(ChatError): execute(self.sender, 'send', {'conversationId': self.cid, 'body': 'Pending', 'clientId': str(uuid4())})
        execute(self.owner, 'contactRespond', {'conversationId': self.cid, 'accept': True})
        sent, _ = execute(self.sender, 'send', {'conversationId': self.cid, 'body': 'Accepted', 'clientId': str(uuid4())})
        self.assertEqual(sent['message']['body'], 'Accepted')

    def test_only_the_recipient_saving_the_sender_allows_direct_contact(self):
        SavedContact.objects.create(owner=self.sender, person=self.owner)
        self.assertFalse(execute(self.sender, 'history', {'conversationId': self.cid})[0]['conversation']['canSend'])
        SavedContact.objects.create(owner=self.owner, person=self.sender)
        self.assertTrue(execute(self.sender, 'history', {'conversationId': self.cid})[0]['conversation']['canSend'])
        Profile.objects.filter(user=self.owner).update(is_public=False)
        self.assertFalse(execute(self.sender, 'history', {'conversationId': self.cid})[0]['conversation']['canSend'], 'private profiles still require consent')

    def test_legacy_everyone_value_cannot_disable_requests(self):
        response = self.api.patch('/api/me/', {'messagePolicy': 'everyone'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['profile']['messagePolicy'], 'requests')
        Profile.objects.filter(user=self.owner).update(message_policy='everyone')
        self.assertFalse(execute(self.sender, 'history', {'conversationId': self.cid})[0]['conversation']['canSend'])
        self.assertEqual(self.api.get('/api/me/').data['profile']['messagePolicy'], 'requests')

    def test_settings_changes_version_only_the_owners_threads_and_publish_after_commit(self):
        unrelated = DirectConversation.objects.create(member_one=self.sender, member_two=self.other, contact_state='accepted')
        old = DirectConversation.objects.get(pk=self.cid).version
        with patch('messaging.contacts.publish_profile_change') as publish, self.captureOnCommitCallbacks(execute=True):
            response = self.api.patch('/api/me/', {'messagePolicy': 'contacts'}, format='json')
            self.assertEqual(response.status_code, 200)
            publish.assert_not_called()
        publish.assert_called_once_with(self.owner.pk)
        self.assertEqual(DirectConversation.objects.get(pk=self.cid).version, old + 1)
        unrelated.refresh_from_db(); self.assertEqual(unrelated.version, 0)
        with patch('messaging.contacts.publish_profile_change') as publish, self.captureOnCommitCallbacks(execute=True):
            self.api.patch('/api/me/', {'messagePolicy': 'contacts'}, format='json')
        publish.assert_not_called()
