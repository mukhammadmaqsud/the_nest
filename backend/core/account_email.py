"""One mailbox per account, including Gmail's equivalent address spellings."""
from django.contrib.auth import get_user_model


def canonical_email(value):
    value = value.strip().lower()
    local, separator, domain = value.rpartition('@')
    if separator and domain in ('gmail.com', 'googlemail.com'):
        return local.split('+', 1)[0].replace('.', '') + '@gmail.com'
    return value


def quarantined(user):
    return user.email_quarantine_records.filter(resolved_at__isnull=True).exists()


def mailbox_reserved(email):
    from .models import EmailQuarantine
    return EmailQuarantine.objects.filter(canonical_email=canonical_email(email), resolved_at__isnull=True).exists()


def mailbox_accounts(email):
    # The functional unique index uses the same expression, including aliases.
    return get_user_model().objects.exclude(email='').alias(mailbox=email_expression()).filter(mailbox=canonical_email(email))


def email_expression():
    from django.db.models import Case, CharField, Value, When
    from django.db.models.functions import Concat, Lower, Replace, StrIndex, Substr, Trim
    from django.db.models.lookups import Exact, GreaterThan
    email = Lower(Trim('email'))
    at = StrIndex(email, Value('@'))
    local = Substr(email, 1, at - 1)
    domain = Substr(email, at + 1)
    base = Substr(local, 1, StrIndex(Concat(local, Value('+')), Value('+')) - 1)
    return Case(When(GreaterThan(at, Value(0)) & (Exact(domain, Value('gmail.com')) | Exact(domain, Value('googlemail.com'))),
        then=Concat(Replace(base, Value('.'), Value('')), Value('@gmail.com'))),
        default=email, output_field=CharField(max_length=254))
