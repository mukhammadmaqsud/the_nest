"""Wordless everyday stickers, with readable fallbacks for older app releases."""

EVERYDAY_STICKERS = {
    'hello': '👋', 'goodbye': '👋', 'thanks': '🙏', 'okay': '👍',
    'laugh': '😂', 'surprised': '😮', 'sad': '😢', 'sorry': '🥺', 'love': '❤️',
}
STICKER_SET = 'everyday-v1'


def supports_everyday(request):
    return request.headers.get('X-Messenger-Sticker-Set') == STICKER_SET


def sticker_payload(value, everyday=False):
    # Do not mutate canonical broadcasts: recipients can run different releases.
    if everyday:
        return value
    if isinstance(value, list):
        return [sticker_payload(item) for item in value]
    if isinstance(value, dict):
        result = {key: sticker_payload(item) for key, item in value.items()}
        if isinstance(value.get('sticker'), str) and value['sticker'] in EVERYDAY_STICKERS:
            result.update(sticker='', body=EVERYDAY_STICKERS[value['sticker']], stickerData={})
        return result
    return value
