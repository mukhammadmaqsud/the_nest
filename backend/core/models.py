from django.conf import settings
from django.db import models
from django.utils import timezone
import uuid


class SoftDeleteQuerySet(models.QuerySet):
    def delete(self):
        active = self.filter(is_deleted=False)
        count = active.update(is_deleted=True, deleted_at=timezone.now())
        return count, {self.model._meta.label: count}

    def restore(self):
        return self.update(is_deleted=False, deleted_at=None)

    def hard_delete(self):
        return super().delete()


class SoftDeleteManager(models.Manager.from_queryset(SoftDeleteQuerySet)):
    def get_queryset(self):
        return super().get_queryset().filter(is_deleted=False)

    def all_with_deleted(self):
        return super().get_queryset()


class SoftDeleteModel(models.Model):
    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = SoftDeleteManager()

    class Meta:
        abstract = True

    def delete(self, using=None, keep_parents=False):
        if self.is_deleted:
            return 0, {self._meta.label: 0}
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.save(using=using, update_fields=['is_deleted', 'deleted_at'])
        return 1, {self._meta.label: 1}

    def restore(self, using=None):
        self.is_deleted = False
        self.deleted_at = None
        self.save(using=using, update_fields=['is_deleted', 'deleted_at'])

    def hard_delete(self, using=None, keep_parents=False):
        return super().delete(using=using, keep_parents=keep_parents)


class Profile(SoftDeleteModel):
    class Role(models.TextChoices):
        STUDENT = 'STUDENT', 'Student'
        TEACHER = 'TEACHER', 'Teacher'
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    role = models.CharField(max_length=7, choices=Role.choices, default=Role.STUDENT)
    nickname = models.SlugField(max_length=40, unique=True)
    name = models.CharField(max_length=100)
    bio = models.TextField(max_length=1000, blank=True)
    avatar = models.ImageField(upload_to='avatars/', blank=True, max_length=300)
    interests = models.JSONField(default=list)
    socials = models.JSONField(default=dict)
    current_goal = models.CharField(max_length=240, blank=True)
    is_public = models.BooleanField(default=True)
    onboarding_complete = models.BooleanField(default=False)
    phone_number = models.CharField(max_length=16, blank=True)
    phone_visibility = models.CharField(max_length=8, default='nobody', choices=[(value, value) for value in ('nobody', 'contacts', 'everyone')])
    message_policy = models.CharField(max_length=8, default='requests', choices=[(value, value) for value in ('requests', 'contacts')])

class AccountDevice(models.Model):
    """A revocable browser session; a URL or a browser label is never a credential."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='account_devices')
    browser_key = models.CharField(max_length=64)
    slot = models.PositiveSmallIntegerField()
    name = models.CharField(max_length=100)
    is_primary = models.BooleanField(default=False)
    connected_at = models.DateTimeField(default=timezone.now)
    last_seen_at = models.DateTimeField(default=timezone.now)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['connected_at', 'id']
        constraints = [
            models.CheckConstraint(condition=models.Q(slot__in=[1, 2]), name='account_device_valid_slot'),
            models.UniqueConstraint(fields=['user', 'slot'], condition=models.Q(revoked_at__isnull=True), name='account_device_active_slot'),
            models.UniqueConstraint(fields=['user', 'browser_key'], condition=models.Q(revoked_at__isnull=True), name='account_device_active_browser'),
            models.UniqueConstraint(fields=['user'], condition=models.Q(revoked_at__isnull=True, is_primary=True), name='account_device_one_primary'),
        ]
        indexes = [models.Index(fields=['user', 'revoked_at'])]


class RubyDailyUsage(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ruby_daily_usage')
    day = models.DateField()
    used = models.PositiveIntegerField(default=0)
    minute_started_at = models.DateTimeField(null=True)
    minute_used = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'day'], name='ruby_user_day_unique')]


class RubyServiceUsage(models.Model):
    day = models.DateField(unique=True)
    used = models.PositiveIntegerField(default=0)


class AccountDeletion(models.Model):
    deleted_user_id = models.PositiveBigIntegerField(db_index=True)
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name='account_deletions')
    created_at = models.DateTimeField(default=timezone.now)
    completed_at = models.DateTimeField(null=True, blank=True)
    summary = models.JSONField(default=dict)
    avatar_name = models.CharField(max_length=300, blank=True)
    file_error = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ['-created_at', '-pk']
        verbose_name = 'hisobni o‘chirish amali'
        verbose_name_plural = 'Hisoblarni o‘chirish tarixi'


class EmailQuarantine(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='email_quarantine_records')
    original_email = models.CharField(max_length=254)
    canonical_email = models.CharField(max_length=254, db_index=True)
    primary_user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name='duplicate_email_records')
    created_at = models.DateTimeField(default=timezone.now)
    resolved_at = models.DateTimeField(null=True, blank=True)


class UsernameRule(models.Model):
    term = models.SlugField(max_length=40, unique=True)
    kind = models.CharField(max_length=12, choices=[('RESERVED', 'Band nom'), ('PROHIBITED', 'Taqiqlangan so‘z')])
    match = models.CharField(max_length=8, choices=[('EXACT', 'Aynan nom'), ('PREFIX', 'Nom boshida'), ('CONTAINS', 'Nom ichida')], default='EXACT')
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ['kind', 'term']
        verbose_name = 'username qoidasi'
        verbose_name_plural = 'Username qoidalari'

    def __str__(self):
        return self.term


class PasswordResetGrant(models.Model):
    token_hash = models.CharField(max_length=64, unique=True, editable=False)
    password_fingerprint = models.CharField(max_length=64, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='support_password_resets')
    issued_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='issued_password_resets')
    reason = models.CharField(max_length=500)
    created_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField(db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)


class Workspace(SoftDeleteModel):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    data = models.JSONField(default=dict)
    revision = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    def archive_removed_content(self, next_data):
        from .workspace_schema import canonical_workspace
        previous_pad = canonical_workspace(self.data).get('norpad', {})
        next_pad = next_data.get('norpad', {})
        previous_timer = self.data.get('timer', {})
        next_timer = next_data.get('timer', {})
        archived = []

        def archive_removed(kind, previous_items, next_items):
            next_ids = {item.get('id') for item in next_items}
            for index, item in enumerate(previous_items):
                item_id = item.get('id') or f'revision-{self.revision}-{index}'
                if item_id not in next_ids:
                    archived.append(WorkspaceArchive(workspace=self, kind=kind, object_id=str(item_id), payload=item, source_revision=self.revision))

        archive_removed(WorkspaceArchive.Kind.NOTE, previous_pad.get('notes', []), next_pad.get('notes', []))
        archive_removed(WorkspaceArchive.Kind.NOTEBOOK, previous_pad.get('notebooks', []), next_pad.get('notebooks', []))
        archive_removed(WorkspaceArchive.Kind.TIMER_SESSION, previous_timer.get('history', []), next_timer.get('history', []))

        previous_task = previous_timer.get('task')
        if previous_task and previous_task != next_timer.get('task'):
            archived.append(WorkspaceArchive(workspace=self, kind=WorkspaceArchive.Kind.TIMER_TASK, object_id=f'task-{self.revision}', payload={'task': previous_task}, source_revision=self.revision))

        next_days = set(next_timer.get('dailyTotals', {}))
        for day, total in previous_timer.get('dailyTotals', {}).items():
            if day not in next_days:
                archived.append(WorkspaceArchive(workspace=self, kind=WorkspaceArchive.Kind.DAILY_TOTAL, object_id=day, payload=total, source_revision=self.revision))

        if archived:
            WorkspaceArchive.objects.bulk_create(archived)


class WorkspaceArchive(SoftDeleteModel):
    class Kind(models.TextChoices):
        NOTE = 'NOTE', 'Note'
        NOTEBOOK = 'NOTEBOOK', 'Notebook'
        TIMER_SESSION = 'TIMER_SESSION', 'Timer session'
        TIMER_TASK = 'TIMER_TASK', 'Timer task'
        DAILY_TOTAL = 'DAILY_TOTAL', 'Daily total'

    workspace = models.ForeignKey(Workspace, on_delete=models.PROTECT, related_name='archive')
    kind = models.CharField(max_length=20, choices=Kind.choices)
    object_id = models.CharField(max_length=200)
    payload = models.JSONField()
    source_revision = models.PositiveIntegerField()
    archived_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['workspace', 'kind', 'object_id'])]
        ordering = ['-archived_at']


class RubyConversation(SoftDeleteModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT)
    title = models.CharField(max_length=120)
    pinned_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [models.Index(fields=['user', '-updated_at'])]


class RubyStudyTurn(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(RubyConversation, on_delete=models.PROTECT, related_name='turns')
    mode = models.CharField(max_length=12)
    language = models.CharField(max_length=2)
    prompt = models.TextField()
    # Only material explicitly attached by the learner, never a workspace lookup.
    note_context = models.JSONField(null=True, blank=True, default=None)
    reply = models.JSONField(null=True)
    status = models.CharField(max_length=8, default='PENDING')
    error_code = models.CharField(max_length=40, blank=True)
    attempt = models.UUIDField(default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['created_at', 'id']
        indexes = [models.Index(fields=['conversation', 'status', 'created_at'])]


class GoogleIdentity(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='google_identity')
    subject = models.CharField(max_length=255, unique=True)


class TimestampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Organization(TimestampedModel):
    """Ownership anchor for future centers; no tenant/billing behavior yet."""

    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=100, unique=True)

    def __str__(self):
        return self.name


class DatabaseBackupState(models.Model):
    """Singleton scheduling/verification receipt, without credentials or user data."""
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    last_attempt = models.DateTimeField(null=True)
    last_success = models.DateTimeField(null=True)
    object_name = models.CharField(max_length=180, blank=True)
    sha256 = models.CharField(max_length=64, blank=True)
    size = models.PositiveBigIntegerField(default=0)
    error = models.CharField(max_length=40, blank=True)
    cleanup_error = models.CharField(max_length=40, blank=True)
    lease_until = models.DateTimeField(null=True)
    lease_token = models.UUIDField(null=True)


class UserAgreement(models.Model):
    """Versioned consent receipt; bumping settings.CONSENT_REQUIREMENTS re-prompts users."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='agreements')
    key = models.CharField(max_length=32)
    version = models.CharField(max_length=32)
    accepted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-accepted_at', '-id']
        constraints = [models.UniqueConstraint(fields=['user', 'key', 'version'], name='agreement_user_key_version_uniq')]

    def __str__(self):
        return f'{self.user_id}:{self.key}@{self.version}'
