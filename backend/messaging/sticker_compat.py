"""Wordless everyday stickers, with readable fallbacks for older app releases."""

EVERYDAY_STICKERS = {
    'hello': '👋', 'goodbye': '👋', 'thanks': '🙏', 'okay': '👍',
    'laugh': '😂', 'surprised': '😮', 'sad': '😢', 'sorry': '🥺', 'love': '❤️',
}
V1_STICKERS = frozenset(EVERYDAY_STICKERS)
EVERYDAY_STICKERS.update({
    'studying': '📚', 'eating': '🥪', 'calling': '📞',
    'sleeping': '😴', 'celebrate': '🎉',
})
STICKER_SET = 'everyday-v2'


def supported_set(value):
    return value if value in ('everyday-v1', STICKER_SET) else False


def supports_everyday(request):
    return supported_set(request.headers.get('X-Messenger-Sticker-Set'))


def sticker_payload(value, everyday=False):
    # Do not mutate canonical broadcasts: recipients can run different releases.
    if everyday is True or everyday == STICKER_SET:
        return value
    if isinstance(value, list):
        return [sticker_payload(item, everyday) for item in value]
    if isinstance(value, dict):
        result = {key: sticker_payload(item, everyday) for key, item in value.items()}
        sticker = value.get('sticker')
        known = everyday == 'everyday-v1' and isinstance(sticker, str) and sticker in V1_STICKERS
        if isinstance(sticker, str) and sticker in EVERYDAY_STICKERS and not known:
            result.update(sticker='', body=EVERYDAY_STICKERS[value['sticker']], stickerData={})
        return result
    return value
