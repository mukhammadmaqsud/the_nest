"""Public-handle policy shared by registration and profile editing."""
import re
import unicodedata


class UsernamePolicyError(ValueError):
    def __init__(self, code, message):
        self.code = code
        super().__init__(message)


def normalize_username(value):
    return unicodedata.normalize('NFKC', value).strip().casefold()


# The migration freezes this initial policy. Owners can maintain it in the
# private console. Ambiguous roots use EXACT to avoid names such as Dickens,
# Huygens, Essex, or ordinary words such as class and analysis being rejected.
DEFAULT_RULES = [
    *[(term, 'RESERVED', 'PREFIX') for term in ('anordesk', 'norpad', 'ruddyai', 'rubyai')],
    *[(term, 'RESERVED', 'EXACT') for term in (
        'google', 'gmail', 'youtube', 'openai', 'chatgpt', 'microsoft', 'apple',
        'telegram', 'instagram', 'facebook', 'whatsapp', 'tiktok', 'discord',
        'admin', 'administrator', 'moderator', 'support', 'helpdesk', 'security',
        'official', 'system', 'root', 'owner', 'staff', 'anordesksupport',
        'api', 'auth', 'login', 'logout', 'register', 'signup', 'settings',
        'profile', 'account', 'accounts', 'billing', 'payment', 'payments',
    )],
    *[(term, 'PROHIBITED', 'CONTAINS') for term in (
        'fuck', 'bitch', 'asshole', 'shithead', 'dickhead', 'porn', 'pussy',
        'cunt', 'blyat', 'blyad', 'pizd', 'qotoq', 'qutaq', 'jalab', 'jallab',
        'gandon', 'siktir', 'sikish', 'sikaman', 'sikdim', 'onangni', 'haromi',
    )],
    *[(term, 'PROHIBITED', 'EXACT') for term in ('shit', 'dick', 'sex', 'sexy', 'xxx', 'suka', 'xuy', 'huy', 'kotak')],
]


def comparison_keys(value):
    compact = re.sub(r'[_-]', '', value)
    # Both interpretations of 1 are useful: sh1t and g00g1e must not bypass
    # moderation. Separators, case, and common digit substitutions are ignored.
    keys = {compact, compact.rstrip('0123456789')}
    for base in tuple(keys):
        for one in ('i', 'l'):
            keys.add(base.translate(str.maketrans({'0': 'o', '1': one, '3': 'e', '4': 'a', '5': 's', '7': 't'})))
    return keys


def validate_username(value):
    from .models import UsernameRule
    value = normalize_username(value)
    if not re.fullmatch(r'[a-z0-9_-]{3,40}', value) or not re.search(r'[a-z0-9]', value):
        raise UsernamePolicyError('username_invalid', 'Use 3 to 40 Latin letters, numbers, underscores or hyphens.')
    keys = comparison_keys(value)
    for rule in UsernameRule.objects.filter(active=True).only('term', 'kind', 'match'):
        term = rule.term
        matches = any(
            key == term or
            (rule.match == 'PREFIX' and key.startswith(term)) or
            (rule.match == 'CONTAINS' and term in key) or
            (rule.kind == 'RESERVED' and key in {f'{term}{suffix}' for suffix in ('official', 'support', 'admin', 'team', 'uz', 'app', 'help')})
            for key in keys
        )
        if matches:
            code = 'username_reserved' if rule.kind == 'RESERVED' else 'username_inappropriate'
            message = 'Username is reserved.' if rule.kind == 'RESERVED' else 'Username contains prohibited language.'
            raise UsernamePolicyError(code, message)
    return value
