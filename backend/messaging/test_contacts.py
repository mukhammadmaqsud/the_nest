from uuid import uuid4
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken
from core.models import Profile
from .models import Message, SavedContact, UserBlock
from .services import ChatError, execute, search_people


@override_settings(GOOGLE_AUTH_ONLY=False)
class ContactsTests(TestCase):
    def setUp(self):
        cache.clear()
        self.users = [get_user_model().objects.create_user(username=f'contact-user-{i}') for i in range(3)]
        self.profiles = [Profile.objects.create(user=user, name=f'Person {i}', nickname=f'contact-user-{i}', is_public=True) for i, user in enumerate(self.users)]
        self.client = APIClient()
        self.client.force_authenticate(self.users[0])

    def test_phone_is_normalized_private_by_default_and_never_a_verified_identity(self):
        result = self.client.patch('/api/me/', {'phoneNumber': '+998 (90) 123-45-67', 'phoneVerified': True, 'role': 'TEACHER'}, format='json')
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data['profile']['phoneNumber'], '+998901234567')
        self.assertFalse(result.data['profile']['phoneVerified'])
        self.assertEqual(result.data['role'], 'STUDENT')
        self.assertEqual(result.data['profile']['phoneVisibility'], 'nobody')
        public = APIClient().get('/api/profiles/contact-user-0/')
        for field in ['phoneNumber', 'phoneVisibility', 'phoneVerified', 'messagePolicy', 'email']:
            self.assertNotIn(field, public.data)
        self.assertFalse(search_people(self.users[1], '+998901234567'))
        for number in ['998901234567', '+0', '+998<script>', '1' * 200, {'phone': '+998901234567'}]:
            self.assertEqual(self.client.patch('/api/me/', {'phoneNumber': number}, format='json').status_code, 400)

    def test_phone_contacts_visibility_requires_the_owners_choice_and_never_overrides_private_profile(self):
        profile = self.profiles[0]
        profile.phone_number, profile.phone_visibility = '+998901234567', 'contacts'
        profile.save()
        viewer = APIClient(); viewer.force_authenticate(self.users[1])
        SavedContact.objects.create(owner=self.users[1], person=self.users[0])
        self.assertNotIn('phoneNumber', viewer.get('/api/profiles/contact-user-0/').data)
        SavedContact.objects.create(owner=self.users[0], person=self.users[1])
        self.assertEqual(viewer.get('/api/profiles/contact-user-0/').data['phoneNumber'], '+998901234567')
        UserBlock.objects.create(owner=self.users[0], person=self.users[1])
        self.assertNotIn('phoneNumber', viewer.get('/api/profiles/contact-user-0/').data)
        profile.is_public, profile.phone_visibility = False, 'everyone'; profile.save()
        result = viewer.get('/api/profiles/contact-user-0/')
        self.assertEqual(result.data, {'id': str(self.users[0].pk), 'nickname': profile.nickname, 'isPublic': False})

    def test_contacts_are_owner_scoped_and_do_not_reveal_private_profile_fields(self):
        private = self.profiles[1]; private.is_public = False; private.phone_number = '+998901234567'; private.save()
        saved = self.client.post('/api/messenger/contacts/', {'userId': self.users[1].pk, 'label': 'My friend', 'favorite': True}, format='json')
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(saved.data['label'], 'My friend')
        self.assertEqual(saved.data['user']['name'], '')
        self.assertIsNone(saved.data['user']['role'])
        self.assertNotIn('phoneNumber', saved.data['user'])
        self.assertEqual(self.client.get('/api/messenger/contacts/')['Cache-Control'], 'private, no-store')
        other = APIClient(); other.force_authenticate(self.users[2])
        self.assertEqual(other.get('/api/messenger/contacts/').data['contacts'], [])
        for method in ['get', 'patch', 'delete']:
            self.assertEqual(getattr(other, method)(f'/api/messenger/contacts/{self.users[1].pk}/', {'label': 'stolen'}, format='json').status_code, 404)
        self.assertEqual(self.client.patch(f'/api/messenger/contacts/{self.users[1].pk}/', {'owner': self.users[2].pk}, format='json').status_code, 400)
        self.assertEqual(SavedContact.objects.get().owner_id, self.users[0].pk)
        opened, _ = execute(self.users[0], 'open', {'userId': self.users[1].pk})
        self.assertFalse(opened['conversation']['canSend'])

    def test_contact_writes_reject_spoofing_self_invalid_ids_and_oversized_values(self):
        for payload in [{'userId': self.users[0].pk}, {'userId': '1 OR 1=1'}, {'userId': True}, {'userId': 2**64}, {'userId': self.users[1].pk, 'label': 'x' * 101}, {'userId': self.users[1].pk, 'owner': self.users[2].pk}, ['not an object']]:
            self.assertIn(self.client.post('/api/messenger/contacts/', payload, format='json').status_code, (400, 404))
        for query in ['?cursor=-1', '?cursor=100000000', '?q=' + 'x' * 81]:
            self.assertEqual(self.client.get('/api/messenger/contacts/' + query).status_code, 400)
        self.assertFalse(SavedContact.objects.exists())

    def test_contact_list_is_bounded_paginated_and_favorites_are_first(self):
        for i in range(45):
            user = get_user_model().objects.create_user(username=f'page-{i:02d}')
            Profile.objects.create(user=user, nickname=f'page-{i:02d}', name='Person')
            SavedContact.objects.create(owner=self.users[0], person=user, favorite=i == 44)
        with self.assertNumQueries(3):
            first = self.client.get('/api/messenger/contacts/')
        self.assertEqual(len(first.data['contacts']), 40)
        self.assertTrue(first.data['contacts'][0]['favorite'])
        second = self.client.get('/api/messenger/contacts/?cursor=40')
        self.assertEqual(len(second.data['contacts']), 5)
        self.assertIsNone(second.data['next'])
        self.assertEqual(len({row['user']['id'] for row in first.data['contacts'] + second.data['contacts']}), 45)

    def test_blocking_stops_both_senders_and_requests_but_preserves_history(self):
        SavedContact.objects.create(owner=self.users[1], person=self.users[0])
        result, _ = execute(self.users[0], 'open', {'userId': self.users[1].pk})
        conversation = result['conversation']['id']
        execute(self.users[0], 'send', {'conversationId': conversation, 'body': 'Earlier', 'clientId': str(uuid4())})
        self.assertEqual(self.client.put(f'/api/messenger/blocks/{self.users[1].pk}/', {}, format='json').status_code, 200)
        for user in self.users[:2]:
            for action, data in [('send', {'body': 'Blocked', 'clientId': str(uuid4())}), ('contactRequest', {})]:
                with self.assertRaises(ChatError): execute(user, action, {'conversationId': conversation, **data})
        self.assertEqual(Message.objects.count(), 1)
        history, _ = execute(self.users[0], 'history', {'conversationId': conversation})
        self.assertTrue(history['conversation']['blockedByMe'])
        self.assertFalse(history['conversation']['canSend'])
        self.assertEqual(history['messages'][0]['body'], 'Earlier')
        reopened, _ = execute(self.users[0], 'open', {'userId': self.users[1].pk})
        self.assertTrue(reopened['conversation']['blockedByMe'])
        self.assertEqual(reopened['messages'][0]['body'], 'Earlier')
        self.client.put(f'/api/messenger/blocks/{self.users[2].pk}/')
        with self.assertRaises(ChatError): execute(self.users[0], 'open', {'userId': self.users[2].pk})
        self.assertTrue(self.client.get(f'/api/messenger/blocks/{self.users[1].pk}/').data['blocked'])
        self.assertFalse(search_people(self.users[1], 'contact-user-0'))
        other = APIClient(); other.force_authenticate(self.users[1])
        self.assertFalse(other.get(f'/api/messenger/blocks/{self.users[0].pk}/').data['blocked'])
        self.assertEqual(other.delete(f'/api/messenger/blocks/{self.users[0].pk}/').status_code, 200)
        self.assertTrue(UserBlock.objects.filter(owner=self.users[0], person=self.users[1]).exists())
        self.client.delete(f'/api/messenger/blocks/{self.users[1].pk}/')
        execute(self.users[1], 'send', {'conversationId': conversation, 'body': 'Allowed again', 'clientId': str(uuid4())})
        self.assertEqual(Message.objects.count(), 2)

    def test_contacts_only_policy_cannot_be_bypassed_by_saving_the_recipient(self):
        peer = self.profiles[1]; peer.message_policy = 'contacts'; peer.save()
        opened, _ = execute(self.users[0], 'open', {'userId': self.users[1].pk})
        conversation = opened['conversation']['id']
        self.client.post('/api/messenger/contacts/', {'userId': self.users[1].pk}, format='json')
        for action in ['send', 'contactRequest']:
            with self.assertRaises(ChatError): execute(self.users[0], action, {'conversationId': conversation, 'body': 'No permission', 'clientId': str(uuid4())})
        SavedContact.objects.create(owner=self.users[1], person=self.users[0])
        execute(self.users[0], 'send', {'conversationId': conversation, 'body': 'Now allowed', 'clientId': str(uuid4())})
        peer_client = APIClient(); peer_client.force_authenticate(self.users[1])
        peer_client.delete(f'/api/messenger/contacts/{self.users[0].pk}/')
        with self.assertRaises(ChatError): execute(self.users[0], 'send', {'conversationId': conversation, 'body': 'Revoked', 'clientId': str(uuid4())})

    def test_anonymous_address_book_access_is_rejected(self):
        anonymous = APIClient()
        for path in ['/api/messenger/contacts/', '/api/messenger/blocks/']:
            self.assertEqual(anonymous.get(path).status_code, 401)

    def test_soft_deleted_profile_cannot_reuse_an_access_token(self):
        token = str(AccessToken.for_user(self.users[0]))
        self.profiles[0].delete()
        client = APIClient(); client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        for path in ['/api/me/', '/api/messenger/contacts/', '/api/messenger/blocks/']:
            self.assertEqual(client.get(path).status_code, 401)

    def test_oversized_and_deeply_nested_contact_json_does_not_crash_or_write(self):
        for body in ['{"label":"' + 'x' * 5000 + '"}', '[' * 1200 + '0' + ']' * 1200]:
            self.assertEqual(self.client.post('/api/messenger/contacts/', body, content_type='application/json').status_code, 400)
        self.assertFalse(SavedContact.objects.exists())
