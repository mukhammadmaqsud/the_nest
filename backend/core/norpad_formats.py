"""Keep old clients readable without letting them erase newer rich-text nodes."""
import json
import re
from rest_framework.exceptions import ValidationError

CAPABILITY = 'rich-v1'
RICH = re.compile(r'"type"\s*:\s*"(?:textColor|details|detailsSummary|detailsContent)"')


def readable_content(raw):
    if not isinstance(raw, str) or not RICH.search(raw):
        return raw
    def convert(node, depth=0):
        if depth > 100:
            raise ValueError()
        if not isinstance(node, dict):
            return node
        result = dict(node)
        if 'marks' in result:
            result['marks'] = [mark for mark in result['marks'] if mark.get('type') != 'textColor']
            if not result['marks']:
                del result['marks']
        if isinstance(result.get('content'), list):
            result['content'] = [convert(child, depth + 1) for child in result['content']]
        kind = result.get('type')
        if kind == 'details':
            result = {'type': 'blockquote', 'content': [result['content'][0], *result['content'][1].get('content', [])]}
        elif kind == 'detailsSummary':
            result = {'type': 'paragraph', 'content': result.get('content', [])}
        return result
    try:
        return json.dumps(convert(json.loads(raw)), ensure_ascii=False, separators=(',', ':'))
    except (ValueError, TypeError, KeyError, IndexError, AttributeError, RecursionError):
        # Never attempt a lossy conversion of an unknown document.
        raise ValidationError({'code': 'norpad_update_required'}) from None


def readable_workspace(data):
    pad = data.get('norpad')
    if not isinstance(pad, dict):
        return data
    return {**data, 'norpad': {**pad, 'notes': [{**note, **({'content': readable_content(note['content'])} if 'content' in note else {})} for note in pad.get('notes', [])]}}


def protect_rich_content(previous, incoming):
    before = {note['id']: note for note in previous.get('norpad', {}).get('notes', [])}
    for note in incoming.get('norpad', {}).get('notes', []):
        original = before.get(note['id'], {}).get('content', '')
        if not isinstance(original, str) or not RICH.search(original) or note.get('content') == original:
            continue
        try:
            unchanged = json.loads(note.get('content', '')) == json.loads(readable_content(original))
        except (ValueError, TypeError, RecursionError):
            unchanged = False
        if unchanged:
            note['content'] = original
        else:
            raise ValidationError({'code': 'norpad_update_required'})
