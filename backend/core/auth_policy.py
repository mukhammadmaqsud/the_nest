from django.conf import settings
from rest_framework.exceptions import AuthenticationFailed
from .models import GoogleIdentity, Profile
from .account_email import quarantined


def password_allowed(user):
    # Linking a verified Google identity must never retain an earlier,
    # unverified password as an alternative credential for that identity.
    return not quarantined(user) and not GoogleIdentity.objects.filter(user_id=user.pk).exists()


class TeacherModePaused(AuthenticationFailed):
    default_detail = {'code': 'teacher_mode_paused', 'detail': 'Teacher mode is temporarily paused. Only student access is open.'}


def teacher_paused(user):
    return not settings.TEACHER_MODE_ENABLED and Profile.objects.filter(user=user, role='TEACHER').exists()
