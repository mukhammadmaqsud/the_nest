from uuid import uuid4
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxLengthValidator
from django.db import models
from django.db.models import F, Q
from django.utils import timezone
from core.models import TimestampedModel
from .sticker_compat import EVERYDAY_STICKERS

STICKERS = ('anor-wave', 'study-star', 'coffee-break', 'well-done', 'lock-in', 'brain-loading', 'deadline', 'big-win', 'focus-score', 'busy', 'gone', 'stone', 'later', *EVERYDAY_STICKERS)


class SavedContact(TimestampedModel):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='saved_contacts')
    person = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='saved_by_contacts')
    label = models.CharField(max_length=100, blank=True)
    favorite = models.BooleanField(default=False)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['owner', 'person'], name='contact_owner_person_uniq'),
                       models.CheckConstraint(condition=~Q(owner=F('person')), name='contact_not_self')]


class UserBlock(TimestampedModel):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='user_blocks')
    person = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='blocked_by_users')

    class Meta:
        constraints = [models.UniqueConstraint(fields=['owner', 'person'], name='block_owner_person_uniq'),
                       models.CheckConstraint(condition=~Q(owner=F('person')), name='block_not_self')]


class DirectConversationQuerySet(models.QuerySet):
    def for_member(self, user):
        if not user.is_authenticated:
            return self.none()
        return self.filter(Q(member_one=user) | Q(member_two=user))


class DirectConversation(TimestampedModel):
    # Canonical ordering supports any two accounts without duplicate threads.
    member_one = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
                                  related_name='first_conversations', db_index=False)
    member_two = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT,
                                  related_name='second_conversations', db_index=False)
    last_activity_at = models.DateTimeField(default=timezone.now)
    version = models.PositiveBigIntegerField(default=0)
    read_one = models.PositiveBigIntegerField(default=0)
    read_two = models.PositiveBigIntegerField(default=0)
    pinned_message = models.ForeignKey('Message', null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    last_message = models.ForeignKey('Message', null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    last_one = models.ForeignKey('Message', null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    last_two = models.ForeignKey('Message', null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    cleared_one = models.PositiveBigIntegerField(default=0)
    cleared_two = models.PositiveBigIntegerField(default=0)
    kept_one = models.BooleanField(default=False)
    kept_two = models.BooleanField(default=False)
    pinned_one = models.BooleanField(default=False)
    pinned_two = models.BooleanField(default=False)
    alias_one = models.CharField(max_length=100, blank=True)
    alias_two = models.CharField(max_length=100, blank=True)
    contact_state = models.CharField(max_length=8, default='none', choices=[(value, value) for value in ('none', 'pending', 'accepted', 'declined')])
    requester = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.PROTECT, related_name='+')
    requested_at = models.DateTimeField(null=True, blank=True)
    objects = DirectConversationQuerySet.as_manager()

    class Meta:
        indexes = [
            models.Index(fields=['member_one', '-last_activity_at', '-id'], name='dm_first_inbox_idx'),
            models.Index(fields=['member_two', '-last_activity_at', '-id'], name='dm_second_inbox_idx'),
        ]
        constraints = [
            models.UniqueConstraint(fields=['member_one', 'member_two'], name='dm_members_uniq'),
            models.CheckConstraint(condition=Q(member_one__lt=F('member_two')), name='dm_ordered_members'),
        ]


class MessageQuerySet(models.QuerySet):
    def for_member(self, user):
        if not user.is_authenticated:
            return self.none()
        return self.filter(Q(conversation__member_one=user) | Q(conversation__member_two=user))


class Message(models.Model):
    conversation = models.ForeignKey(DirectConversation, on_delete=models.CASCADE, related_name='messages', db_index=False)
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='direct_messages')
    client_id = models.UUIDField(default=uuid4)
    body = models.TextField(max_length=4000, blank=True, validators=[MaxLengthValidator(4000)])
    sticker = models.CharField(max_length=24, blank=True, choices=[(value, value) for value in STICKERS])
    sticker_data = models.JSONField(default=dict, blank=True)
    revision = models.PositiveBigIntegerField(default=0)
    edited_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    hidden_one = models.BooleanField(default=False)
    hidden_two = models.BooleanField(default=False)
    objects = MessageQuerySet.as_manager()

    class Meta:
        indexes = [models.Index(fields=['conversation', 'id'], name='dm_message_cursor_idx')]
        constraints = [
            models.UniqueConstraint(fields=['conversation', 'sender', 'client_id'], name='dm_message_retry_uniq'),
            models.CheckConstraint(condition=(
                Q(deleted_at__isnull=False, body='', sticker='') |
                (Q(deleted_at__isnull=True) & (
                    (Q(sticker='') & ~Q(body='')) | (Q(body='') & Q(sticker__in=STICKERS))
                ))
            ), name='dm_message_content'),
        ]

    def clean(self):
        super().clean()
        if not self.deleted_at and not (bool(self.body.strip()) != bool(self.sticker)):
            raise ValidationError('Send either text or a sticker.')
        if self.sticker and self.sticker not in STICKERS:
            raise ValidationError({'sticker': 'Unknown sticker.'})
        if self.conversation_id and self.sender_id:
            if self.sender_id not in (self.conversation.member_one_id, self.conversation.member_two_id):
                raise ValidationError({'sender': 'Only conversation members can send messages.'})
