from decimal import Decimal
import secrets
import string

from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVector
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxLengthValidator, MinValueValidator, RegexValidator, URLValidator
from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from core.models import TimestampedModel


HTTPS_URL = URLValidator(schemes=['https'])
CURRENCY_CODE = RegexValidator(r'^[A-Z]{3}$', 'Use a three-letter uppercase currency code.')
TEACHER_CHOICES = {'profile__role': 'TEACHER', 'profile__is_deleted': False}


class CourseCategory(TimestampedModel):
    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=100, unique=True)

    class Meta:
        ordering = ['name', 'id']

    def __str__(self):
        return self.name


class CourseQuerySet(models.QuerySet):
    def published(self):
        """Public catalog metadata; this query never grants lesson access."""
        return self.filter(status='PUBLISHED', published_at__lte=timezone.now())


def generate_course_access_code():
    alphabet = string.ascii_uppercase + string.digits
    clean_alphabet = ''.join(c for c in alphabet if c not in 'OI01')
    return ''.join(secrets.choice(clean_alphabet) for _ in range(8))


class Course(TimestampedModel):
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        PUBLISHED = 'PUBLISHED', 'Published'
        ARCHIVED = 'ARCHIVED', 'Archived'

    class Visibility(models.TextChoices):
        PUBLIC = 'PUBLIC', 'Public'
        PRIVATE = 'PRIVATE', 'Private'

    class JoinMode(models.TextChoices):
        IMMEDIATE = 'IMMEDIATE', 'Immediate enrollment'
        REQUEST = 'REQUEST', 'Teacher approval required'

    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='authored_courses',
        limit_choices_to=TEACHER_CHOICES, db_index=False,
    )
    organization = models.ForeignKey(
        'core.Organization', null=True, blank=True, on_delete=models.PROTECT, related_name='courses',
    )
    category = models.ForeignKey(
        CourseCategory, null=True, blank=True, on_delete=models.SET_NULL, related_name='courses',
    )
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=160, unique=True)
    summary = models.CharField(max_length=500, blank=True)
    description = models.TextField(max_length=20_000, blank=True, validators=[MaxLengthValidator(20_000)])
    cover_url = models.URLField(max_length=2048, blank=True, validators=[HTTPS_URL])
    price = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0'), validators=[MinValueValidator(0)])
    currency = models.CharField(max_length=3, default='UZS', validators=[CURRENCY_CODE])
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.DRAFT)
    # Private courses never appear in the catalog; the access code opens them directly.
    visibility = models.CharField(max_length=7, choices=Visibility.choices, default=Visibility.PUBLIC, db_index=True)
    join_mode = models.CharField(max_length=9, choices=JoinMode.choices, default=JoinMode.IMMEDIATE)
    access_code = models.CharField(max_length=16, blank=True, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True)

    objects = CourseQuerySet.as_manager()

    def save(self, *args, **kwargs):
        if not self.access_code:
            code = generate_course_access_code()
            while Course.objects.filter(access_code=code).exists():
                code = generate_course_access_code()
            self.access_code = code
        super().save(*args, **kwargs)

    class Meta:
        indexes = [
            models.Index(fields=['status', '-published_at', '-id'], name='course_catalog_idx'),
            models.Index(fields=['teacher', '-updated_at', '-id'], name='course_teacher_idx'),
            GinIndex(
                SearchVector('title', 'summary', config='simple'),
                condition=Q(status='PUBLISHED'), name='course_search_idx',
            ),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(price__gte=0), name='course_price_nonnegative'),
            models.UniqueConstraint(fields=['access_code'], name='course_access_code_uniq'),
            models.CheckConstraint(condition=Q(currency__regex=r'^[A-Z]{3}$'), name='course_currency_code'),
            models.CheckConstraint(condition=Q(status__in=['DRAFT', 'PUBLISHED', 'ARCHIVED']), name='course_status_valid'),
            models.CheckConstraint(condition=Q(visibility__in=['PUBLIC', 'PRIVATE']), name='course_visibility_valid'),
            models.CheckConstraint(condition=Q(join_mode__in=['IMMEDIATE', 'REQUEST']), name='course_join_mode_valid'),
            models.CheckConstraint(
                condition=~Q(status='PUBLISHED') | Q(published_at__isnull=False),
                name='course_published_has_date',
            ),
        ]

    def __str__(self):
        return self.title


class CourseSection(TimestampedModel):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='sections', db_index=False)
    title = models.CharField(max_length=200)
    position = models.PositiveIntegerField(validators=[MinValueValidator(1)])

    class Meta:
        ordering = ['position', 'id']
        constraints = [
            models.UniqueConstraint(fields=['course', 'position'], name='section_course_position_uniq'),
            models.CheckConstraint(condition=Q(position__gte=1), name='section_position_positive'),
        ]

    def __str__(self):
        return self.title


class Lesson(TimestampedModel):
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        PUBLISHED = 'PUBLISHED', 'Published'
        ARCHIVED = 'ARCHIVED', 'Archived'

    section = models.ForeignKey(CourseSection, on_delete=models.CASCADE, related_name='lessons', db_index=False)
    title = models.CharField(max_length=200)
    description = models.TextField(max_length=10_000, blank=True, validators=[MaxLengthValidator(10_000)])
    position = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    video_url = models.URLField(max_length=2048, blank=True, validators=[HTTPS_URL])
    duration_seconds = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.DRAFT)

    class Meta:
        ordering = ['position', 'id']
        constraints = [
            models.UniqueConstraint(fields=['section', 'position'], name='lesson_section_position_uniq'),
            models.CheckConstraint(condition=Q(position__gte=1), name='lesson_position_positive'),
            models.CheckConstraint(condition=Q(status__in=['DRAFT', 'PUBLISHED', 'ARCHIVED']), name='lesson_status_valid'),
            models.CheckConstraint(
                condition=~Q(status='PUBLISHED') | ~Q(video_url=''), name='published_lesson_has_video',
            ),
        ]

    def __str__(self):
        return self.title


class CoursePurchase(TimestampedModel):
    """Checkout attempt; services treat amount/currency as a frozen snapshot."""

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        PAID = 'PAID', 'Paid'
        FAILED = 'FAILED', 'Failed'
        CANCELLED = 'CANCELLED', 'Cancelled'
        REFUNDED = 'REFUNDED', 'Refunded'

    buyer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='course_purchases', db_index=False)
    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name='purchases')
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(0)])
    currency = models.CharField(max_length=3, default='UZS', validators=[CURRENCY_CODE])
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.PENDING)
    provider = models.CharField(max_length=32, blank=True)
    provider_reference = models.CharField(max_length=160, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=['buyer', '-id'], name='purchase_buyer_idx')]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gte=0), name='purchase_amount_nonnegative'),
            models.CheckConstraint(condition=Q(currency__regex=r'^[A-Z]{3}$'), name='purchase_currency_code'),
            models.CheckConstraint(
                condition=Q(status__in=['PAID', 'REFUNDED'], paid_at__isnull=False)
                | Q(status__in=['PENDING', 'FAILED', 'CANCELLED'], paid_at__isnull=True),
                name='purchase_status_paid_date',
            ),
            models.CheckConstraint(
                condition=~Q(status__in=['PAID', 'REFUNDED']) | (~Q(provider='') & ~Q(provider_reference='')),
                name='purchase_paid_has_receipt',
            ),
            models.UniqueConstraint(
                fields=['provider', 'provider_reference'], condition=~Q(provider_reference=''),
                name='purchase_provider_ref_uniq',
            ),
        ]


class EnrollmentQuerySet(models.QuerySet):
    def accessible_to(self, user):
        if not user.is_authenticated:
            return self.none()
        # Free access has no purchase. Purchased access still checks both receipt
        # relationships, even when model validation was bypassed by a bulk write.
        return self.filter(learner=user, status='ACTIVE').filter(
            Q(access_source__in=('FREE', 'CODE', 'APPROVAL'), purchase__isnull=True)
            | Q(access_source='PURCHASE', purchase__status='PAID',
                purchase__buyer=F('learner'), purchase__course=F('course')),
        )


class CourseApplication(TimestampedModel):
    """Join request for a REQUEST-mode public course; teacher decides."""

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'

    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='applications', db_index=False)
    applicant = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='course_applications', db_index=False,
    )
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.PENDING, db_index=True)
    note = models.CharField(max_length=500, blank=True)
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL,
        related_name='reviewed_course_applications',
    )
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-id']
        constraints = [
            models.UniqueConstraint(
                fields=['course', 'applicant'], condition=Q(status='PENDING'),
                name='application_course_applicant_pending_uniq',
            ),
            models.CheckConstraint(condition=Q(status__in=['PENDING', 'APPROVED', 'REJECTED']), name='application_status_valid'),
        ]

    def __str__(self):
        return f'{self.applicant_id} -> {self.course_id} ({self.status})'


class Enrollment(TimestampedModel):
    class AccessSource(models.TextChoices):
        PURCHASE = 'PURCHASE', 'Purchase'
        FREE = 'FREE', 'Free beta enrollment'
        CODE = 'CODE', 'Access code join'
        APPROVAL = 'APPROVAL', 'Teacher-approved application'

    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        REVOKED = 'REVOKED', 'Revoked'

    learner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='course_enrollments', db_index=False)
    course = models.ForeignKey(Course, on_delete=models.PROTECT, related_name='enrollments')
    purchase = models.OneToOneField(CoursePurchase, null=True, blank=True, on_delete=models.PROTECT, related_name='enrollment')
    access_source = models.CharField(max_length=8, choices=AccessSource.choices, default=AccessSource.PURCHASE)
    status = models.CharField(max_length=7, choices=Status.choices, default=Status.ACTIVE)

    objects = EnrollmentQuerySet.as_manager()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['learner', 'course'], name='enrollment_learner_course_uniq'),
            models.CheckConstraint(condition=Q(status__in=['ACTIVE', 'REVOKED']), name='enrollment_status_valid'),
            models.CheckConstraint(
                condition=(Q(access_source__in=('FREE', 'CODE', 'APPROVAL'), purchase__isnull=True)
                           | Q(access_source='PURCHASE', purchase__isnull=False)),
                name='enrollment_access_source_valid',
            ),
        ]

    def clean(self):
        super().clean()
        if self.access_source in (self.AccessSource.FREE, self.AccessSource.CODE, self.AccessSource.APPROVAL):
            if self.purchase_id:
                raise ValidationError({'purchase': 'Free access cannot carry a purchase.'})
            return
        if not self.purchase_id:
            raise ValidationError({'purchase': 'Purchased access requires a purchase.'})
        errors = {}
        if self.purchase.buyer_id != self.learner_id or self.purchase.course_id != self.course_id:
            errors['purchase'] = 'Purchase must belong to this learner and course.'
        elif self.status == self.Status.ACTIVE and self.purchase.status != CoursePurchase.Status.PAID:
            errors['purchase'] = 'An active enrollment requires a confirmed purchase.'
        if errors:
            raise ValidationError(errors)


class LessonProgress(TimestampedModel):
    enrollment = models.ForeignKey(Enrollment, on_delete=models.CASCADE, related_name='lesson_progress', db_index=False)
    lesson = models.ForeignKey(Lesson, on_delete=models.PROTECT, related_name='progress')
    last_position_seconds = models.PositiveIntegerField(default=0)
    completed_at = models.DateTimeField(null=True, blank=True)
    revision = models.PositiveIntegerField(default=0)
    observed_duration_seconds = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['enrollment', 'lesson'], name='progress_enrollment_lesson_uniq')]

    def clean(self):
        super().clean()
        if self.enrollment_id and self.lesson_id:
            if self.enrollment.course_id != self.lesson.section.course_id:
                raise ValidationError({'lesson': 'Lesson must belong to the enrolled course.'})
            if self.lesson.duration_seconds and self.last_position_seconds > self.lesson.duration_seconds:
                raise ValidationError({'last_position_seconds': 'Position exceeds the lesson duration.'})


class LessonQuestion(TimestampedModel):
    """Lesson-specific Q&A; one reply level and no reactions/likes."""

    lesson = models.ForeignKey(Lesson, on_delete=models.PROTECT, related_name='questions', db_index=False)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='lesson_questions')
    parent = models.ForeignKey('self', null=True, blank=True, on_delete=models.PROTECT, related_name='replies', db_index=False)
    body = models.TextField(max_length=4000, validators=[MaxLengthValidator(4000)])
    is_hidden = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=['lesson', 'parent', 'id'], name='question_thread_idx')]
        constraints = [
            models.CheckConstraint(condition=~Q(body=''), name='question_body_nonempty'),
            models.CheckConstraint(condition=~Q(parent=F('id')), name='question_not_own_parent'),
        ]

    def clean(self):
        super().clean()
        if not self.body.strip():
            raise ValidationError({'body': 'Question cannot be empty.'})
        if self.parent_id and self.lesson_id:
            if self.parent_id == self.pk or self.parent.lesson_id != self.lesson_id or self.parent.parent_id:
                raise ValidationError({'parent': 'Replies must reference a root question in the same lesson.'})
