from uuid import uuid4

from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from core.models import Profile
from .models import DirectConversation, Message


class MessengerModelTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.teacher = get_user_model().objects.create_user(username='dm-teacher')
        Profile.objects.create(user=cls.teacher, nickname='dm-teacher', name='Teacher', role='TEACHER')
        cls.student = get_user_model().objects.create_user(username='dm-student')
        Profile.objects.create(user=cls.student, nickname='dm-student', name='Student', role='STUDENT')
        cls.other = get_user_model().objects.create_user(username='dm-other')
        Profile.objects.create(user=cls.other, nickname='dm-other', name='Other', role='STUDENT')
        cls.conversation = DirectConversation.objects.create(member_one=cls.teacher, member_two=cls.student)
        cls.message = Message.objects.create(conversation=cls.conversation, sender=cls.student, body='Hello teacher')

    def test_conversation_and_messages_are_member_scoped(self):
        for member in [self.student, self.teacher]:
            self.assertEqual(list(DirectConversation.objects.for_member(member)), [self.conversation])
            self.assertEqual(list(Message.objects.for_member(member)), [self.message])
        for outsider in [self.other, AnonymousUser()]:
            self.assertFalse(DirectConversation.objects.for_member(outsider).exists())
            self.assertFalse(Message.objects.for_member(outsider).exists())

    def test_pair_is_unique_ordered_and_cannot_be_self_chat(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            DirectConversation.objects.create(member_one=self.teacher, member_two=self.student)
        with self.assertRaises(IntegrityError), transaction.atomic():
            DirectConversation.objects.create(member_one=self.student, member_two=self.student)
        invalid = DirectConversation(member_one=self.other, member_two=self.teacher)
        with self.assertRaises(ValidationError):
            invalid.full_clean()

    def test_only_members_can_author_messages(self):
        invalid = Message(conversation=self.conversation, sender=self.other, body='Not allowed')
        with self.assertRaises(ValidationError):
            invalid.full_clean()
        for body in ['', '  ', 'x' * 4001]:
            with self.subTest(body_length=len(body)), self.assertRaises(ValidationError):
                Message(conversation=self.conversation, sender=self.student, body=body).full_clean()

    def test_retry_id_cannot_duplicate_a_message(self):
        key = uuid4()
        Message.objects.create(conversation=self.conversation, sender=self.student, client_id=key, body='Once')
        with self.assertRaises(IntegrityError), transaction.atomic():
            Message.objects.create(conversation=self.conversation, sender=self.student, client_id=key, body='Once')
        with self.assertRaises(IntegrityError), transaction.atomic():
            Message.objects.create(conversation=self.conversation, sender=self.student, body='')

    def test_history_cursor_is_ordered_and_does_not_expose_another_thread(self):
        unrelated = DirectConversation.objects.create(member_one=self.teacher, member_two=self.other)
        Message.objects.create(conversation=unrelated, sender=self.other, body='Private')
        reply = Message.objects.create(conversation=self.conversation, sender=self.teacher, body='Reply')
        with self.assertNumQueries(1):
            page = list(Message.objects.for_member(self.student).filter(conversation=self.conversation, id__gt=self.message.pk).order_by('id')[:25])
        self.assertEqual(page, [reply])
