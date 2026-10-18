from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxLengthValidator
from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from core.models import TimestampedModel


class DirectConversationQuerySet(models.QuerySet):
    def for_member(self, user):
        if not user.is_authenticated:
            return self.none()
        return self.filter(Q(student=user) | Q(teacher=user))


class DirectConversation(TimestampedModel):
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='student_conversations',
        limit_choices_to={'profile__role': 'STUDENT', 'profile__is_deleted': False}, db_index=False,
    )
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='teacher_conversations',
        limit_choices_to={'profile__role': 'TEACHER', 'profile__is_deleted': False}, db_index=False,
    )
    last_activity_at = models.DateTimeField(default=timezone.now)

    objects = DirectConversationQuerySet.as_manager()

    class Meta:
        indexes = [
            models.Index(fields=['student', '-last_activity_at', '-id'], name='dm_student_inbox_idx'),
            models.Index(fields=['teacher', '-last_activity_at', '-id'], name='dm_teacher_inbox_idx'),
        ]
        constraints = [
            models.UniqueConstraint(fields=['student', 'teacher'], name='dm_student_teacher_uniq'),
            models.CheckConstraint(condition=~Q(student=F('teacher')), name='dm_distinct_members'),
        ]


class MessageQuerySet(models.QuerySet):
    def for_member(self, user):
        if not user.is_authenticated:
            return self.none()
        return self.filter(Q(conversation__student=user) | Q(conversation__teacher=user))


class Message(models.Model):
    conversation = models.ForeignKey(DirectConversation, on_delete=models.CASCADE, related_name='messages', db_index=False)
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='direct_messages')
    client_id = models.UUIDField(default=uuid4)
    body = models.TextField(max_length=4000, validators=[MaxLengthValidator(4000)])
    created_at = models.DateTimeField(auto_now_add=True)

    objects = MessageQuerySet.as_manager()

    class Meta:
        indexes = [models.Index(fields=['conversation', 'id'], name='dm_message_cursor_idx')]
        constraints = [
            models.UniqueConstraint(fields=['conversation', 'sender', 'client_id'], name='dm_message_retry_uniq'),
            models.CheckConstraint(condition=~Q(body=''), name='dm_message_body_nonempty'),
        ]

    def clean(self):
        super().clean()
        if not self.body.strip():
            raise ValidationError({'body': 'Message cannot be empty.'})
        if self.conversation_id and self.sender_id:
            if self.sender_id not in (self.conversation.student_id, self.conversation.teacher_id):
                raise ValidationError({'sender': 'Only conversation members can send messages.'})
