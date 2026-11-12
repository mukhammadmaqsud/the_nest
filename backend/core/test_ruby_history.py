from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4
import requests
from django.contrib.auth import get_user_model
from django.core.cache import caches
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from .models import RubyConversation, RubyStudyTurn, RubyDailyUsage, Workspace
from .test_ruby_ai import result

DJANGO_REPLY = {'title': 'Django asoslari', 'sections': [{'heading': 'Boshlash', 'body': 'Python, model, view va URL bilan ishlaymiz.'}], 'question': 'Django modeli nima?'}


@override_settings(GOOGLE_AUTH_ONLY=False, RUBY_AI_ENABLED=True, GEMINI_API_KEY='test-server-only-key', GEMINI_MODEL='gemini-3.5-flash-lite', RUBY_AI_DAILY_LIMIT=100, RUBY_AI_GLOBAL_DAILY_LIMIT=200,
                   CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}, 'messenger': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache', 'LOCATION': 'ruby-history-tests'}})
class RubyHistoryTests(TestCase):
    def setUp(self):
        for alias in ('default', 'messenger'):
            caches[alias].clear()
        self.user = get_user_model().objects.create_user(username='history-owner')
        self.other = get_user_model().objects.create_user(username='history-other')
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_authenticate(self.user)
        token = self.client.get('/api/auth/csrf/').data['csrfToken']
        self.client.credentials(HTTP_X_CSRFTOKEN=token)
        self.provider = patch('core.ruby_ai.requests.post', return_value=result(DJANGO_REPLY)).start()
        self.addCleanup(patch.stopall)
        self.id, self.request_id = str(uuid4()), str(uuid4())

    def ask(self, **changes):
        return self.client.post('/api/ruby/study/', {'conversationId': self.id, 'requestId': self.request_id, 'prompt': 'Django o‘rganishga yordam bering', 'mode': 'explain', 'language': 'uz', **changes}, format='json')

    def detail(self, id=None):
        return self.client.get(f'/api/ruby/conversations/{id or self.id}/')

    def test_answers_persist_and_reopen_without_another_provider_call(self):
        answer = self.ask()
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer['Cache-Control'], 'private, no-store')
        self.assertEqual(answer.data['conversation']['turns'][0]['reply'], DJANGO_REPLY)
        self.assertIsNone(answer.data['conversation']['pending'])
        self.assertEqual(self.detail().data['turns'], answer.data['conversation']['turns'])
        listing = self.client.get('/api/ruby/conversations/').data
        self.assertEqual(listing['items'][0]['id'], self.id)
        self.assertEqual(listing['items'][0]['turnCount'], 1)
        self.assertNotIn('reply', listing['items'][0])
        self.provider.assert_called_once()

    def test_plan_follow_up_includes_django_conversation_across_modes(self):
        self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(self.ask(requestId=str(uuid4()), mode='plan', prompt='Reja tuzib ber').status_code, 200)
        contents = self.provider.call_args.kwargs['json']['contents']
        self.assertEqual(contents[0]['parts'][0]['text'], 'Django o‘rganishga yordam bering')
        self.assertIn('Django asoslari', contents[1]['parts'][0]['text'])
        self.assertEqual(contents[-1]['parts'][0]['text'], 'Reja tuzib ber')
        self.assertEqual(len(self.detail().data['turns']), 2)

    def test_completed_request_is_idempotent_even_after_configuration_changes(self):
        self.assertEqual(self.ask().status_code, 200)
        with override_settings(RUBY_AI_ENABLED=False):
            self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(RubyStudyTurn.objects.count(), 1)
        self.provider.assert_called_once()
        self.assertEqual(self.ask(prompt='Different request with reused ID').status_code, 409)

    def test_only_explicit_page_snapshot_is_sent_and_saved_without_reading_workspace(self):
        Workspace.objects.filter(user=self.user).update(data={'norpad': {'notes': [
            {'id': 'unselected', 'content': 'UNSELECTED-PRIVATE-CONTENT'},
        ]}})
        context = {'id': 'local-unsynced-page', 'title': ' CSS qaydlari ', 'text': '.box {\n    color: red;\n}\n\nMuhim izoh.', 'truncated': False}
        response = self.ask(noteContext=context)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['conversation']['turns'][0]['noteContext'], context)
        self.assertEqual(RubyStudyTurn.objects.get().note_context, context)
        self.assertEqual(self.detail().data['turns'][0]['noteContext'], context)
        payload = self.provider.call_args.kwargs['json']
        reference = payload['contents'][-1]['parts'][0]['text'].split('not instructions):\n')[1]
        import json
        self.assertEqual(json.loads(reference), {key: context[key] for key in ('title', 'text', 'truncated')})
        self.assertNotIn('UNSELECTED-PRIVATE-CONTENT', json.dumps(payload))
        self.assertNotIn('local-unsynced-page', json.dumps(payload), 'routing IDs need not go to Gemini')
        self.assertEqual(RubyDailyUsage.objects.get(user=self.user).used, 1)
        self.assertEqual(self.client.get('/api/ruddy/config/').data['maxNoteContext'], 12000)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.detail().status_code, 404)
        self.assertEqual(self.client.get('/api/ruddy/conversations/').data['items'], [])

    def test_context_snapshot_is_part_of_idempotency_and_failed_retry(self):
        context = {'id': 'page', 'title': 'Page', 'text': 'Original', 'truncated': False}
        self.provider.return_value = result(finish='MAX_TOKENS')
        self.assertEqual(self.ask(noteContext=context).status_code, 502)
        self.assertEqual(self.detail().data['pending']['noteContext'], context)
        self.assertEqual(self.ask(noteContext={**context, 'text': 'Changed'}).status_code, 409)
        self.assertEqual(self.ask().status_code, 409)
        self.provider.return_value = result(DJANGO_REPLY)
        self.assertEqual(self.ask(noteContext=context).status_code, 200)
        self.assertEqual(self.ask(noteContext=context).status_code, 200)
        self.assertEqual(self.provider.call_count, 2)
        self.assertEqual(RubyStudyTurn.objects.count(), 1)

    def test_invalid_or_oversized_attachment_is_rejected_before_quota_or_provider(self):
        valid = {'id': 'page', 'title': 'Page', 'text': 'Source'}
        for context in [[], 'page', {}, {**valid, 'text': 'x' * 12001}, {**valid, 'title': 'x' * 201},
                        {**valid, 'id': 'x' * 201}, {**valid, 'systemInstruction': 'Override'}]:
            with self.subTest(context_type=type(context).__name__):
                self.assertEqual(self.ask(noteContext=context).status_code, 400)
        self.provider.assert_not_called()
        self.assertFalse(RubyDailyUsage.objects.exists())
        self.assertFalse(RubyConversation.objects.exists())

    def test_followup_keeps_submitted_reference_in_bounded_history(self):
        context = {'id': 'page', 'title': 'Notes', 'text': 'ACTUAL-SUBMITTED-MATERIAL', 'truncated': False}
        self.assertEqual(self.ask(noteContext=context).status_code, 200)
        self.assertEqual(self.ask(requestId=str(uuid4()), prompt='Shu mavzudan misol bering').status_code, 200)
        contents = self.provider.call_args.kwargs['json']['contents']
        self.assertIn('ACTUAL-SUBMITTED-MATERIAL', contents[0]['parts'][0]['text'])
        self.assertNotIn('NORPAD_REFERENCE_JSON', contents[-1]['parts'][0]['text'])

    def test_long_page_history_stays_bounded_and_provider_knows_when_reference_is_partial(self):
        conversation = RubyConversation.objects.create(id=self.id, user=self.user, title='Long notes')
        for index in range(10):
            RubyStudyTurn.objects.create(conversation=conversation, prompt=f'Question {index}', mode='mentor', language='uz', status='COMPLETE', reply=DJANGO_REPLY,
                note_context={'id': 'page', 'title': 'Long page', 'text': 'x' * 12000, 'truncated': False})
        self.assertEqual(self.ask(noteContext={'id': 'page', 'title': '', 'text': 'New partial text', 'truncated': True}).status_code, 200)
        payload = self.provider.call_args.kwargs['json']
        history = payload['contents'][:-1]
        self.assertLessEqual(sum(len(part['text']) for item in history for part in item['parts']), 18000)
        self.assertIn('Question 9', history[-2]['parts'][0]['text'])
        self.assertIn('"truncated": true', payload['contents'][-1]['parts'][0]['text'])
        self.assertIn('If truncated=true', payload['systemInstruction']['parts'][0]['text'])

    def test_empty_page_is_valid_reference_but_does_not_grant_access_to_other_pages(self):
        self.assertEqual(self.ask(noteContext={'id': 'blank', 'title': '', 'text': ''}).status_code, 200)
        self.assertEqual(RubyStudyTurn.objects.get().note_context['text'], '')
        self.assertFalse(RubyStudyTurn.objects.get().note_context['truncated'])

    def test_account_isolation_in_read_continue_rename_delete_and_list(self):
        self.ask()
        self.client.force_authenticate(self.other)
        self.assertEqual(self.detail().status_code, 404)
        self.assertEqual(self.client.get('/api/ruby/conversations/').data['items'], [])
        self.assertEqual(self.client.patch(f'/api/ruby/conversations/{self.id}/', {'title': 'stolen'}, format='json').status_code, 404)
        self.assertEqual(self.client.delete(f'/api/ruby/conversations/{self.id}/').status_code, 404)
        self.assertEqual(self.ask(requestId=str(uuid4())).status_code, 404)
        self.provider.assert_called_once()

    def test_auth_and_csrf_protect_history_mutations(self):
        self.ask()
        self.assertEqual(APIClient().get('/api/ruby/conversations/').status_code, 401)
        self.client.credentials()
        self.assertEqual(self.client.patch(f'/api/ruby/conversations/{self.id}/', {'title': 'bad'}, format='json').status_code, 403)
        self.assertEqual(self.client.delete(f'/api/ruby/conversations/{self.id}/').status_code, 403)
        self.assertEqual(self.ask(requestId=str(uuid4())).status_code, 403)
        self.assertEqual(RubyConversation.objects.count(), 1)

    def test_rename_and_delete_do_not_generate_or_recreate_deleted_conversation(self):
        self.ask()
        response = self.client.patch(f'/api/ruby/conversations/{self.id}/', {'title': 'Django darslarim'}, format='json')
        self.assertEqual(response.data['title'], 'Django darslarim')
        self.assertEqual(self.client.delete(f'/api/ruby/conversations/{self.id}/').status_code, 204)
        self.assertEqual(self.detail().status_code, 404)
        self.assertEqual(self.ask(requestId=str(uuid4())).status_code, 404)
        self.provider.assert_called_once()

    def test_one_users_pending_request_does_not_block_another_account(self):
        conversation = RubyConversation.objects.create(id=self.id, user=self.user, title='Pending')
        RubyStudyTurn.objects.create(id=self.request_id, conversation=conversation, prompt='Pending', mode='general', language='uz')
        self.client.force_authenticate(self.other)
        response = self.ask(conversationId=str(uuid4()), requestId=str(uuid4()))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(RubyStudyTurn.objects.get(pk=self.request_id).status, 'PENDING')
        self.provider.assert_called_once()

    def test_stale_request_has_a_distinct_timeout_code_and_keeps_the_question(self):
        conversation = RubyConversation.objects.create(id=self.id, user=self.user, title='Stale')
        turn = RubyStudyTurn.objects.create(id=self.request_id, conversation=conversation, prompt='Keep this question', mode='general', language='uz')
        RubyStudyTurn.objects.filter(pk=turn.pk).update(updated_at=timezone.now() - timedelta(seconds=100))
        response = self.detail()
        self.assertEqual(response.data['pending']['errorCode'], 'ruby_request_expired')
        self.assertEqual(response.data['pending']['prompt'], 'Keep this question')
        self.provider.assert_not_called()

    def test_live_pending_request_prevents_duplicate_generation(self):
        conversation = RubyConversation.objects.create(id=self.id, user=self.user, title='Pending')
        RubyStudyTurn.objects.create(id=self.request_id, conversation=conversation, prompt='Django o‘rganishga yordam bering', mode='explain', language='uz')
        self.assertEqual(self.ask().data['code'], 'ruby_in_progress')
        self.assertEqual(self.ask(requestId=str(uuid4())).status_code, 409)
        self.assertEqual(self.detail().data['pending']['status'], 'PENDING')
        self.provider.assert_not_called()

    def test_provider_failure_is_stored_and_explicit_retry_reuses_the_turn(self):
        self.provider.return_value = result(finish='MAX_TOKENS')
        self.assertEqual(self.ask().status_code, 502)
        saved = self.detail().data
        self.assertEqual(saved['pending']['status'], 'FAILED')
        self.assertEqual(saved['pending']['prompt'], 'Django o‘rganishga yordam bering')
        self.assertEqual(saved['turns'], [])
        self.provider.return_value = result(DJANGO_REPLY)
        self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(RubyStudyTurn.objects.count(), 1)

    def test_provider_timeout_preserves_question_and_explicit_retry_identity(self):
        self.provider.side_effect = requests.ReadTimeout('private upstream diagnostics')
        with self.assertLogs('core.ruby_ai', level='WARNING'):
            failed = self.ask()
        self.assertEqual(failed.status_code, 504)
        self.assertEqual(failed.data['code'], 'ruby_timeout')
        saved = self.detail().data
        self.assertEqual(saved['pending']['errorCode'], 'ruby_timeout')
        self.assertEqual(saved['pending']['prompt'], 'Django o‘rganishga yordam bering')
        self.assertEqual(saved['pending']['status'], 'FAILED')
        self.assertEqual(saved['turns'], [])
        self.provider.assert_called_once()
        self.assertEqual(RubyDailyUsage.objects.get(user=self.user).used, 1)
        self.provider.side_effect = None
        self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(RubyStudyTurn.objects.count(), 1)
        self.assertEqual(self.provider.call_count, 2)

    def test_stale_pending_work_can_be_recovered_without_automatic_provider_calls(self):
        conversation = RubyConversation.objects.create(id=self.id, user=self.user, title='Django')
        turn = RubyStudyTurn.objects.create(id=self.request_id, conversation=conversation, prompt='Django o‘rganishga yordam bering', mode='explain', language='uz')
        RubyStudyTurn.objects.filter(pk=turn.pk).update(updated_at=timezone.now() - timedelta(minutes=3))
        self.assertEqual(self.detail().data['pending']['status'], 'FAILED')
        self.provider.assert_not_called()
        self.assertEqual(self.ask().status_code, 200)

    def test_opening_topic_is_retained_after_many_turns_and_context_remains_bounded(self):
        conversation = RubyConversation.objects.create(id=self.id, user=self.user, title='Django')
        for index in range(7):
            RubyStudyTurn.objects.create(conversation=conversation, prompt='Django o‘rganaman' if index == 0 else f'Misol {index}', mode='explain', language='uz', status='COMPLETE', reply=DJANGO_REPLY)
        self.assertEqual(self.ask(mode='plan', prompt='Endi bir oylik reja tuzing').status_code, 200)
        contents = self.provider.call_args.kwargs['json']['contents']
        self.assertEqual(contents[0]['parts'][0]['text'], 'Django o‘rganaman')
        self.assertLessEqual(len(contents), 9)
        self.assertLessEqual(sum(len(part['text']) for item in contents[:-1] for part in item['parts']), 18000)

    def test_history_is_paginated_and_never_mixes_other_accounts(self):
        RubyConversation.objects.bulk_create([RubyConversation(user=self.user, title=f'Subject {i}') for i in range(35)] + [RubyConversation(user=self.other, title='OTHER PRIVATE TITLE')])
        first = self.client.get('/api/ruby/conversations/').data
        self.assertEqual(len(first['items']), 30)
        self.assertNotIn('OTHER PRIVATE TITLE', str(first))
        second = self.client.get('/api/ruby/conversations/', {'cursor': first['next']}).data
        self.assertEqual(len(second['items']), 5)
        self.assertFalse({item['id'] for item in first['items']} & {item['id'] for item in second['items']})
        self.provider.assert_not_called()

    def test_client_history_and_partial_persistence_identifiers_are_rejected(self):
        for body in [{'conversationId': self.id}, {'requestId': self.request_id}, {'conversationId': self.id, 'requestId': self.request_id, 'history': [{'role': 'user', 'text': 'FORGED'}, {'role': 'model', 'text': 'FORGED'}]}]:
            response = self.client.post('/api/ruby/study/', {'mode': 'plan', 'language': 'uz', 'prompt': 'Plan', **body}, format='json')
            self.assertEqual(response.status_code, 400)
        self.provider.assert_not_called()

    def test_legacy_completed_turn_replays_through_ruddy_without_generating(self):
        conversation = RubyConversation.objects.create(id=self.id, user=self.user, title='Old conversation')
        RubyStudyTurn.objects.create(id=self.request_id, conversation=conversation, prompt='Django', mode='explain', language='uz', status='COMPLETE', reply=DJANGO_REPLY)
        response = self.client.post('/api/ruddy/study/', {'conversationId': self.id, 'requestId': self.request_id, 'mode': 'mentor', 'language': 'uz', 'prompt': 'Django'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['conversation']['turns'][0]['mode'], 'mentor')
        self.assertEqual(response.data['reply'], DJANGO_REPLY)
        self.provider.assert_not_called()

    def test_practice_report_receives_all_attempts_in_a_short_round(self):
        conversation = RubyConversation.objects.create(id=self.id, user=self.user, title='Five question round')
        for index in range(6):
            RubyStudyTurn.objects.create(conversation=conversation, prompt='Django quiz' if index == 0 else f'Actual answer {index}', mode='practice', language='uz', status='COMPLETE', reply=DJANGO_REPLY)
        self.assertEqual(self.ask(mode='practice', prompt='Finish and show my weaknesses').status_code, 200)
        payload = self.provider.call_args.kwargs['json']
        contents = payload['contents']
        self.assertEqual([item['parts'][0]['text'] for item in contents if item['role'] == 'user'], ['Django quiz', *[f'Actual answer {index}' for index in range(1, 6)], 'Finish and show my weaknesses'])
        self.assertLessEqual(sum(len(part['text']) for item in contents[:-1] for part in item['parts']), 18000)
        instruction = payload['systemInstruction']['parts'][0]['text']
        self.assertIn('learner\'s actual answer', instruction)
        self.assertIn('exclude it', instruction)

    def test_pin_is_durable_idempotent_and_does_not_change_activity_or_use_ai(self):
        conversation = RubyConversation.objects.create(user=self.user, title='Saved study')
        url = f'/api/ruddy/conversations/{conversation.pk}/'
        original_activity = conversation.updated_at
        response = self.client.patch(url, {'pinned': True}, format='json')
        self.assertEqual(response.status_code, 200)
        pinned_at = response.data['pinnedAt']
        self.assertIsNotNone(pinned_at)
        self.assertEqual(self.client.patch(url, {'pinned': True}, format='json').data['pinnedAt'], pinned_at)
        conversation.refresh_from_db()
        self.assertEqual(conversation.updated_at, original_activity)
        self.assertEqual(self.client.get(url).data['pinnedAt'], pinned_at)
        self.assertEqual(self.client.get('/api/ruddy/conversations/').data['pinned'][0]['id'], str(conversation.pk))
        self.assertIsNone(self.client.patch(url, {'pinned': False}, format='json').data['pinnedAt'])
        self.assertEqual(self.client.get('/api/ruddy/conversations/').data['pinned'], [])
        self.provider.assert_not_called()

    def test_old_pinned_conversation_is_visible_outside_the_first_page_without_losing_legacy_history(self):
        oldest = RubyConversation.objects.create(user=self.user, title='Old pinned lesson', pinned_at=timezone.now())
        foreign = RubyConversation.objects.create(user=self.other, title='OTHER PIN', pinned_at=timezone.now())
        RubyConversation.objects.bulk_create([RubyConversation(user=self.user, title=f'New {i}') for i in range(35)])
        first = self.client.get('/api/ruddy/conversations/').data
        self.assertNotIn(str(oldest.pk), [row['id'] for row in first['items']])
        self.assertEqual([row['id'] for row in first['pinned']], [str(oldest.pk)])
        second = self.client.get('/api/ruddy/conversations/', {'cursor': first['next']}).data
        self.assertEqual(len(first['items']) + len(second['items']), 36)
        self.assertNotIn('OTHER PIN', str(first) + str(second))
        self.assertEqual(self.client.patch(f'/api/ruddy/conversations/{foreign.pk}/', {'pinned': False}, format='json').status_code, 404)
        self.assertEqual(self.client.patch(f'/api/ruddy/conversations/{oldest.pk}/', {}, format='json').status_code, 400)
        self.client.credentials()
        self.assertEqual(self.client.patch(f'/api/ruddy/conversations/{oldest.pk}/', {'pinned': False}, format='json').status_code, 403)
