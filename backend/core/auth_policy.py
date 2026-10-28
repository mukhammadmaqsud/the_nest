from .models import GoogleIdentity
from .account_email import quarantined


def password_allowed(user):
    # Linking a verified Google identity must never retain an earlier,
    # unverified password as an alternative credential for that identity.
    return not quarantined(user) and not GoogleIdentity.objects.filter(user_id=user.pk).exists()
