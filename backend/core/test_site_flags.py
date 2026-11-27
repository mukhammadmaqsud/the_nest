from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Profile


def profile_with(nickname, **fields):
    user = get_user_model().objects.create_user(username=nickname, email=f'{nickname}@example.test')
    for name, value in fields.items():
        setattr(user, name, value)
    if fields:
        user.save()
    return Profile.objects.create(user=user, nickname=nickname, name=nickname, role='STUDENT')


@override_settings(BUILD_NOTICE=True, BUILD_NOTICE_NICKNAMES={'mukhammadmaqsud', 'muhammadmaqsud'})
class BuildNoticeGateTests(TestCase):
    def flag_for(self, user):
        client = APIClient()
        if user:
            client.force_authenticate(user)
        return client.get('/api/site/flags/').data['buildNotice']

    def test_anonymous_visitors_see_the_construction_screen(self):
        self.assertIs(self.flag_for(None), True)

    def test_every_regular_account_sees_the_construction_screen(self):
        self.assertIs(self.flag_for(profile_with('curious-student').user), True)

    def test_owner_nicknames_keep_full_access(self):
        for nickname in ('mukhammadmaqsud', 'muhammadmaqsud'):
            self.assertIs(self.flag_for(profile_with(nickname).user), False, nickname)

    def test_owner_match_ignores_case(self):
        self.assertIs(self.flag_for(profile_with('Mukhammadmaqsud').user), False)

    def test_staff_keep_full_access(self):
        self.assertIs(self.flag_for(profile_with('someone-else', is_staff=True).user), False)

    @override_settings(BUILD_NOTICE=False)
    def test_flag_off_opens_the_pages_for_everyone(self):
        self.assertIs(self.flag_for(None), False)
        self.assertIs(self.flag_for(profile_with('curious-student').user), False)
