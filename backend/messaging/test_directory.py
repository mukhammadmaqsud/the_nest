from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken
from unittest.mock import patch

from core.models import AccountDevice, GoogleIdentity, Profile
from .models import DirectConversation, Message
from .services import search_people
from .views import PeopleSearchThrottle


@override_settings(GOOGLE_AUTH_ONLY=False)
class PeopleDirectoryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.viewer = get_user_model().objects.create_user(username='directory-viewer')
        Profile.objects.create(user=cls.viewer, nickname='saida-viewer', name='Viewer', is_public=True)
        for suffix, public, active, deleted in [('', True, True, False), ('-private', False, True, False),
                                                ('-inactive', True, False, False), ('-deleted', True, True, True)]:
            user = get_user_model().objects.create_user(username=f'directory-friend{suffix}', is_active=active)
            profile = Profile.objects.create(user=user, nickname=f'saidaxadxon{suffix}', name='Saidaxadxon',
                                             is_public=public, bio='Private bio', socials={'telegram': 'https://example.com'})
            if deleted:
                profile.delete()
            if not suffix:
                cls.friend = user
            elif suffix == '-private':
                cls.private_friend = user

    def setUp(self):
        self.api = APIClient()
        self.api.force_authenticate(self.viewer)

    def test_public_username_search_works_without_redis_or_asgi(self):
        with override_settings(REDIS_URL='', CHANNEL_LAYERS={}):
            self.assertEqual(self.api.get('/api/messenger/config/').status_code, 503)
            for query in ['saidaxadxon', '@SAIDAXADXON', '  @saidaxadxon  ', 'saida']:
                with self.subTest(query=query):
                    response = self.api.get('/api/messenger/people/', {'q': query})
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.data, {'users': [{'id': str(self.friend.pk), 'name': 'Saidaxadxon',
                                                              'username': 'saidaxadxon', 'role': 'STUDENT', 'isPublic': True},
                                                             {'id': str(self.private_friend.pk), 'name': '', 'username': 'saidaxadxon-private', 'role': None, 'isPublic': False}]})
                    self.assertEqual(response['Cache-Control'], 'no-store')
        self.assertFalse(DirectConversation.objects.exists())
        self.assertFalse(Message.objects.exists())

    def test_directory_requires_authentication_and_an_active_profile(self):
        self.assertEqual(APIClient().get('/api/messenger/people/', {'q': 'saida'}).status_code, 401)
        self.viewer.profile.delete()
        self.assertEqual(self.api.get('/api/messenger/people/', {'q': 'saida'}).status_code, 403)

    def test_directory_uses_existing_google_only_authentication(self):
        api = APIClient()
        token = AccessToken.for_user(self.viewer)
        token['sid'] = str(AccountDevice.objects.create(user=self.viewer, slot=1, browser_key='test-directory', name='Test browser').pk)
        with override_settings(GOOGLE_AUTH_ONLY=True):
            api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
            self.assertEqual(api.get('/api/messenger/people/', {'q': 'saida'}).status_code, 401)
            GoogleIdentity.objects.create(user=self.viewer, subject='directory-google-sub')
            token['provider'] = 'google'
            api.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
            self.assertEqual(api.get('/api/messenger/people/', {'q': 'saida'}).status_code, 200)

    def test_empty_invalid_and_full_length_usernames(self):
        for query in ['', ' ', '@']:
            with self.subTest(query=query), self.assertNumQueries(0):
                self.assertEqual(search_people(self.viewer, query), [])
        for query in ['x' * 41, 'x' * 81]:
            self.assertEqual(self.api.get('/api/messenger/people/', {'q': query}).status_code, 400)
        Profile.objects.filter(user=self.friend).update(nickname='x' * 40)
        response = self.api.get('/api/messenger/people/', {'q': '@' + 'X' * 40})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['users'][0]['id'], str(self.friend.pk))

    def test_directory_is_bounded_and_uses_one_query(self):
        users = get_user_model().objects.bulk_create([get_user_model()(username=f'directory-result-{i}') for i in range(26)])
        Profile.objects.bulk_create([Profile(user=user, nickname=f'bounded-{i:02}', name='Result', is_public=True)
                                     for i, user in enumerate(users)])
        with self.assertNumQueries(1):
            people = search_people(self.viewer, 'bounded-')
        self.assertEqual(len(people), 20)
        self.assertEqual(people[0]['username'], 'bounded-00')
        self.assertEqual(people[-1]['username'], 'bounded-19')
        self.assertEqual(set(people[0]), {'id', 'name', 'username', 'role', 'isPublic'})

    def test_directory_rate_limit_does_not_depend_on_chat_redis(self):
        with override_settings(REDIS_URL='', CHANNEL_LAYERS={}), patch.object(
            PeopleSearchThrottle, 'scope', 'directory-rate-test',
        ), patch.object(PeopleSearchThrottle, 'rate', '2/min'):
            self.assertEqual(self.api.get('/api/messenger/people/', {'q': 'saida'}).status_code, 200)
            self.assertEqual(self.api.get('/api/messenger/people/', {'q': 'saida'}).status_code, 200)
            self.assertEqual(self.api.get('/api/messenger/people/', {'q': 'saida'}).status_code, 429)

    def test_directory_is_read_only(self):
        self.assertEqual(self.api.post('/api/messenger/people/', {'q': 'saida'}).status_code, 405)
