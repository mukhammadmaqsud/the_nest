import secrets
import string
from django.conf import settings
from django.db import models
from core.models import SoftDeleteModel


def generate_unique_invite_code():
    alphabet = string.ascii_uppercase + string.digits
    # Exclude ambiguous characters like O, 0, I, 1
    clean_alphabet = ''.join(c for c in alphabet if c not in 'OI01')
    return ''.join(secrets.choice(clean_alphabet) for _ in range(8))


class StudyGroup(SoftDeleteModel):
    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Faol'
        ARCHIVED = 'ARCHIVED', 'Arxivlangan'

    class Visibility(models.TextChoices):
        PUBLIC = 'PUBLIC', 'Ochiq'
        PRIVATE = 'PRIVATE', 'Yopiq'

    class JoinMode(models.TextChoices):
        IMMEDIATE = 'IMMEDIATE', 'Darhol'
        REQUEST = 'REQUEST', 'Tasdiq talab qilinadi'

    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='teaching_groups',
    )
    name = models.CharField(max_length=150)
    description = models.TextField(blank=True, default='')
    invite_code = models.CharField(max_length=16, unique=True, db_index=True)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    # Private groups stay out of marketplace discovery; the invite code is the key.
    visibility = models.CharField(
        max_length=16,
        choices=Visibility.choices,
        default=Visibility.PRIVATE,
        db_index=True,
    )
    join_mode = models.CharField(max_length=16, choices=JoinMode.choices, default=JoinMode.IMMEDIATE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['teacher', 'status', 'is_deleted']),
        ]

    def save(self, *args, **kwargs):
        if not self.invite_code:
            code = generate_unique_invite_code()
            while StudyGroup.objects.filter(invite_code=code).exists():
                code = generate_unique_invite_code()
            self.invite_code = code
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.invite_code})"


class GroupMembership(SoftDeleteModel):
    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Faol'
        REMOVED = 'REMOVED', 'Chetlatilgan'
        PENDING = 'PENDING', 'Ariza kutilmoqda'
        REJECTED = 'REJECTED', 'Rad etilgan'

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name='memberships',
    )
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='group_enrollments',
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.ACTIVE,
        db_index=True,
    )
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-joined_at']
        constraints = [
            models.UniqueConstraint(fields=['group', 'student'], name='unique_group_student'),
        ]
        indexes = [
            models.Index(fields=['group', 'status', 'is_deleted']),
            models.Index(fields=['student', 'status', 'is_deleted']),
        ]

    def __str__(self):
        return f"{self.student} in {self.group.name}"


class Assignment(SoftDeleteModel):
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Qoralama'
        PUBLISHED = 'PUBLISHED', 'E’lon qilingan'
        ARCHIVED = 'ARCHIVED', 'Arxivlangan'

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name='assignments',
    )
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='classroom_assignments',
    )
    title = models.CharField(max_length=255)
    instructions = models.TextField(blank=True, default='')
    deadline = models.DateTimeField(null=True, blank=True)
    max_score = models.PositiveIntegerField(default=100)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PUBLISHED,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['group', 'status', 'is_deleted']),
        ]

    def __str__(self):
        return f"{self.title} - {self.group.name}"


class Submission(SoftDeleteModel):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Kutilmoqda'
        GRADED = 'GRADED', 'Baholangan'
        REJECTED = 'REJECTED', 'Qaytarilgan'

    assignment = models.ForeignKey(
        Assignment,
        on_delete=models.CASCADE,
        related_name='submissions',
    )
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='classroom_submissions',
    )
    content = models.TextField(blank=True, default='')
    file_url = models.URLField(max_length=500, blank=True, default='')
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    score = models.PositiveIntegerField(null=True, blank=True)
    feedback = models.TextField(blank=True, default='')
    submitted_at = models.DateTimeField(auto_now_add=True)
    graded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-submitted_at']
        constraints = [
            models.UniqueConstraint(fields=['assignment', 'student'], name='unique_assignment_student'),
        ]
        indexes = [
            models.Index(fields=['assignment', 'status', 'is_deleted']),
            models.Index(fields=['student', 'status', 'is_deleted']),
        ]

    def __str__(self):
        return f"Submission by {self.student} for {self.assignment.title}"


class GroupLesson(SoftDeleteModel):
    """A lesson is one step of the class feed: text notes, a video, or both."""

    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Qoralama'
        PUBLISHED = 'PUBLISHED', 'E’lon qilingan'

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name='lessons',
    )
    title = models.CharField(max_length=200)
    content = models.TextField(blank=True, default='')
    video_url = models.URLField(max_length=500, blank=True, default='')
    position = models.PositiveIntegerField(default=0)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PUBLISHED,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['position', 'id']
        indexes = [
            models.Index(fields=['group', 'status', 'is_deleted']),
        ]

    def __str__(self):
        return f"{self.title} - {self.group.name}"


class GroupHandout(SoftDeleteModel):
    """Reference material a teacher drops in the class feed (books, word lists)."""

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name='handouts',
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default='')
    file_url = models.URLField(max_length=500, blank=True, default='')
    position = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['position', 'id']
        indexes = [
            models.Index(fields=['group', 'is_deleted']),
        ]

    def __str__(self):
        return f"{self.title} - {self.group.name}"


class GroupTodoDay(SoftDeleteModel):
    """A daily to-do board: one day holds many small point-scored items."""

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name='todo_days',
    )
    day = models.DateField()
    title = models.CharField(max_length=200, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-day', '-id']
        constraints = [
            models.UniqueConstraint(
                fields=['group', 'day'],
                condition=models.Q(is_deleted=False),
                name='unique_group_todo_day',
            ),
        ]
        indexes = [
            models.Index(fields=['group', 'day', 'is_deleted']),
        ]

    def __str__(self):
        return f"{self.day} - {self.group.name}"


class GroupTodoItem(SoftDeleteModel):
    day = models.ForeignKey(
        GroupTodoDay,
        on_delete=models.CASCADE,
        related_name='items',
    )
    text = models.CharField(max_length=300)
    points = models.PositiveIntegerField(default=1)
    position = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['position', 'id']

    def __str__(self):
        return f"{self.text} ({self.points})"


class GroupTodoCompletion(SoftDeleteModel):
    """One row per (item, student); un-ticking toggles is_deleted, the row stays."""

    item = models.ForeignKey(
        GroupTodoItem,
        on_delete=models.CASCADE,
        related_name='completions',
    )
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='todo_completions',
    )
    completed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['item', 'student'], name='unique_todo_item_student'),
        ]
        indexes = [
            models.Index(fields=['student', 'is_deleted']),
            models.Index(fields=['item', 'is_deleted']),
        ]

    def __str__(self):
        return f"{self.student} -> {self.item_id}"


class GroupMessage(SoftDeleteModel):
    """Class-internal chat until it graduates into messenger group conversations."""

    group = models.ForeignKey(
        StudyGroup,
        on_delete=models.CASCADE,
        related_name='messages',
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='classroom_messages',
    )
    body = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['created_at', 'id']
        indexes = [
            models.Index(fields=['group', 'id']),
        ]

    def __str__(self):
        return f"{self.sender} @ {self.group.name}"
