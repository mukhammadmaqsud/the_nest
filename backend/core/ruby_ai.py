"""RuddyAI's assistant workflow. No workspace, profile or Messenger content is read here."""
import json
import logging
import re
from datetime import datetime, timezone, timedelta

import requests
from django.conf import settings
from django.core.cache import caches
from django.db import transaction
from django.db.utils import DatabaseError
from rest_framework import serializers
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .views import require_csrf
from .ruddy_prompts import MODES, LEGACY_MODES, MODE_INSTRUCTIONS, SYSTEM, normalize_mode
from .models import RubyDailyUsage, RubyServiceUsage

logger = logging.getLogger(__name__)
MAX_PROMPT = 4000


class StrictSerializer(serializers.Serializer):
    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - set(self.fields):
            raise serializers.ValidationError('Unsupported request fields.')
        return super().to_internal_value(data)


class HistoryMessage(StrictSerializer):
    role = serializers.ChoiceField(choices=('user', 'model'))
    text = serializers.CharField(max_length=7000)


class StudyRequest(StrictSerializer):
    mode = serializers.ChoiceField(choices=(*MODES, *LEGACY_MODES))
    language = serializers.ChoiceField(choices=('uz', 'en'))
    prompt = serializers.CharField(max_length=MAX_PROMPT)
    history = HistoryMessage(many=True, max_length=6, required=False, default=list)
    conversationId = serializers.UUIDField(required=False)
    requestId = serializers.UUIDField(required=False)

    def validate(self, data):
        if ('conversationId' in data) != ('requestId' in data) or ('conversationId' in data and data['history']):
            raise serializers.ValidationError('Use a conversation ID and request ID together, without browser history.')
        return data

    def validate_mode(self, mode):
        return normalize_mode(mode)

    def validate_history(self, messages):
        if len(messages) % 2 or any(item['role'] != ('user' if i % 2 == 0 else 'model') for i, item in enumerate(messages)):
            raise serializers.ValidationError('Use complete user/model turns.')
        if sum(len(item['text']) for item in messages) > 18000:
            raise serializers.ValidationError('Conversation context is too long.')
        return messages


class Section(StrictSerializer):
    heading = serializers.CharField(max_length=120, allow_blank=True)
    body = serializers.CharField(max_length=4000)


class StudyReply(StrictSerializer):
    title = serializers.CharField(max_length=120, allow_blank=True)
    sections = Section(many=True, min_length=1, max_length=6)
    question = serializers.CharField(max_length=300, allow_blank=True)

    def validate(self, data):
        if sum(len(item['heading']) + len(item['body']) for item in data['sections']) + len(data['title']) + len(data['question']) > 6000:
            raise serializers.ValidationError('Answer is too long.')
        return data


SCHEMA = {
    'type': 'OBJECT',
    'properties': {
        'title': {'type': 'STRING'},
        'sections': {'type': 'ARRAY', 'items': {'type': 'OBJECT', 'properties': {
            'heading': {'type': 'STRING'}, 'body': {'type': 'STRING'},
        }, 'required': ['heading', 'body']}},
        'question': {'type': 'STRING'},
    },
    'required': ['title', 'sections', 'question'],
}



class RubyError(Exception):
    def __init__(self, code, status=503):
        self.code, self.status = code, status


def usage(user_id):
    now = datetime.now(timezone.utc)
    row = RubyDailyUsage.objects.filter(user_id=user_id, day=now.date()).first()
    if row is None:
        # Import exhausted legacy counters too, in an independent transaction
        # before generation: a rejected request must not roll the import back.
        try:
            cache = caches['messenger']
            previous_user = int(cache.get(f'ruby:v1:day:{user_id}:{now:%Y%m%d}') or 0)
            previous_global = int(cache.get(f'ruby:v1:global:{now:%Y%m%d}') or 0)
        except Exception:
            raise RubyError('ruby_unavailable') from None
        with transaction.atomic():
            RubyServiceUsage.objects.get_or_create(day=now.date(), defaults={'used': previous_global})
            row, _ = RubyDailyUsage.objects.get_or_create(user_id=user_id, day=now.date(), defaults={'used': previous_user})
    used = row.used
    limit = min(10, max(0, settings.RUBY_AI_DAILY_LIMIT))
    reset = datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), timezone.utc)
    return {'dailyLimit': limit, 'used': used, 'remaining': max(0, limit - used), 'resetsAt': reset.isoformat()}


def enabled(personal_key=None):
    return bool(settings.RUBY_AI_ENABLED and (personal_key or settings.GEMINI_API_KEY)
                and re.fullmatch(r'gemini-[a-z0-9.-]{1,80}', settings.GEMINI_MODEL)
                and (personal_key or (settings.RUBY_AI_DAILY_LIMIT > 0 and settings.RUBY_AI_GLOBAL_DAILY_LIMIT > 0)))


def personal_key_for(request):
    key = request.headers.get('X-Ruddy-API-Key')
    if key is not None and not re.fullmatch(r'AIza[A-Za-z0-9_-]{35}', key):
        raise RubyError('ruby_personal_key_invalid', 400)
    return key


def reserve_request(user_id, personal=False):
    """Durable daily caps shared by all devices, URLs and conversations."""
    now = datetime.now(timezone.utc)
    day, minute = now.strftime('%Y%m%d'), now.strftime('%Y%m%d%H%M')
    try:
        cache = caches['messenger']
        key = f'ruby:v1:minute:{user_id}:{minute}'
        cache.add(key, 0, timeout=120)
        if cache.incr(key) > 3:
            raise RubyError('ruby_rate_limit', 429)
        if personal:
            return
        # Preserve today's pre-deployment counts. Redis is no longer the daily
        # source of truth; clearing it cannot reset an existing DB allowance.
        previous_user = int(cache.get(f'ruby:v1:day:{user_id}:{day}') or 0)
        previous_global = int(cache.get(f'ruby:v1:global:{day}') or 0)
        with transaction.atomic():
            service, _ = RubyServiceUsage.objects.get_or_create(day=now.date(), defaults={'used': previous_global})
            service = RubyServiceUsage.objects.select_for_update().get(pk=service.pk)
            user, _ = RubyDailyUsage.objects.get_or_create(user_id=user_id, day=now.date(), defaults={'used': previous_user})
            user = RubyDailyUsage.objects.select_for_update().get(pk=user.pk)
            if user.used >= min(10, settings.RUBY_AI_DAILY_LIMIT):
                raise RubyError('ruby_limit', 429)
            if service.used >= settings.RUBY_AI_GLOBAL_DAILY_LIMIT:
                raise RubyError('ruby_global_limit', 429)
            user.used += 1
            service.used += 1
            user.save(update_fields=['used'])
            service.save(update_fields=['used'])
    except RubyError:
        raise
    except Exception:
        raise RubyError('ruby_unavailable') from None


def generate(data, personal_key=None):
    instruction = f"{SYSTEM}\nLanguage: {data['language']}\n{MODE_INSTRUCTIONS[normalize_mode(data['mode'])]}"
    contents = [{'role': item['role'], 'parts': [{'text': item['text']}]} for item in data['history']]
    contents.append({'role': 'user', 'parts': [{'text': data['prompt']}]})
    try:
        response = requests.post(
            f'https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent',
            headers={'x-goog-api-key': personal_key or settings.GEMINI_API_KEY, 'Content-Type': 'application/json'},
            json={'systemInstruction': {'parts': [{'text': instruction}]}, 'contents': contents,
                  'generationConfig': {'maxOutputTokens': 2048, 'responseMimeType': 'application/json', 'responseSchema': SCHEMA}},
            timeout=(3, 12), allow_redirects=False,
        )
        if response.status_code == 429:
            raise RubyError('ruby_busy', 429)
        if personal_key and response.status_code in (400, 401, 403):
            raise RubyError('ruby_personal_key_invalid', 400)
        if response.status_code != 200:
            logger.warning('RuddyAI provider request failed: status=%s', response.status_code)
            raise RubyError('ruby_unavailable')
        # Never reflect provider diagnostics, credentials or unvalidated content.
        if len(response.content) > 100000:
            raise RubyError('ruby_invalid_response', 502)
        result = response.json()
        candidates = result.get('candidates', [])
        if not candidates:
            raise RubyError('ruby_blocked', 422) if result.get('promptFeedback', {}).get('blockReason') else RubyError('ruby_invalid_response', 502)
        candidate = candidates[0]
        if candidate.get('finishReason') in ('SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST'):
            raise RubyError('ruby_blocked', 422)
        if candidate.get('finishReason') != 'STOP':
            raise RubyError('ruby_invalid_response', 502)
        text = ''.join(part.get('text', '') for part in candidate.get('content', {}).get('parts', []) if not part.get('thought'))
        reply = StudyReply(data=json.loads(text))
        if not reply.is_valid():
            raise RubyError('ruby_invalid_response', 502)
        answer = reply.validated_data
        previous_questions = set()
        for message in data['history']:
            if message['role'] == 'model':
                try:
                    previous = json.loads(message['text'])
                    question = previous.get('question', '') if isinstance(previous, dict) else ''
                    if isinstance(question, str):
                        previous_questions.add(' '.join(question.casefold().split()).rstrip('?.!'))
                except ValueError:
                    pass
        if normalize_mode(data['mode']) != 'practice' and ' '.join(answer['question'].casefold().split()).rstrip('?.!') in previous_questions:
            answer['question'] = ''
        return answer
    except RubyError:
        raise
    except requests.RequestException:
        raise RubyError('ruby_unavailable') from None
    except (ValueError, TypeError, KeyError, AttributeError):
        raise RubyError('ruby_invalid_response', 502) from None


@api_view(['GET'])
def config(request):
    try:
        response = Response({'enabled': enabled(), 'personalKeyEnabled': enabled('personal-key-supported'),
            **usage(request.user.pk), 'maxPrompt': MAX_PROMPT, 'beta': True, 'quotaTimezone': 'UTC'})
    except (DatabaseError, RubyError):
        response = Response({'code': 'ruby_unavailable'}, status=503)
    response['Cache-Control'] = 'no-store'
    return response


@api_view(['POST'])
@require_csrf
def study(request):
    serializer = StudyRequest(data=request.data)
    if not serializer.is_valid():
        return Response({'code': 'ruby_invalid_request', 'detail': 'Invalid study request.'}, status=400)
    try:
        personal_key = personal_key_for(request)
        if not personal_key and enabled():
            usage(request.user.pk)
        if 'conversationId' in serializer.validated_data:
            from .ruby_history import persistent_study
            return persistent_study(request.user, serializer.validated_data, personal_key)
        if not enabled(personal_key):
            raise RubyError('ruby_not_configured')
        reserve_request(request.user.pk, personal=bool(personal_key))
        reply = generate(serializer.validated_data, personal_key)
        response = Response({'reply': reply})
    except RubyError as error:
        response = Response({'code': error.code, 'detail': 'RuddyAI could not complete this request.'}, status=error.status)
    response['Cache-Control'] = 'no-store'
    return response
