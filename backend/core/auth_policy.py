from .models import GoogleIdentity


def password_allowed(user):
    # Linking a verified Google identity must never retain an earlier,
    # unverified password as an alternative credential for that identity.
    return not GoogleIdentity.objects.filter(user_id=user.pk).exists()
