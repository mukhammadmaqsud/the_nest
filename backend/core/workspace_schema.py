"""Compatibility at the API boundary for previously deployed clients."""
LEGACY_PAD_KEY = 'nestpad'
LEGACY_REFRESH_COOKIE = 'nest_refresh'


def canonical_workspace(data):
    result = dict(data or {})
    if LEGACY_PAD_KEY in result:
        old = result.pop(LEGACY_PAD_KEY)
        if 'norpad' not in result:
            result['norpad'] = old
    return result


def legacy_workspace(data):
    result = dict(data or {})
    if 'norpad' in result:
        result[LEGACY_PAD_KEY] = result.pop('norpad')
    return result

LEGACY_GUIDE_ID = 'nest-guide-v1'
