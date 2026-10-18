from decimal import Decimal
from datetime import timedelta
from unittest import skipUnless

from django.contrib.postgres.search import SearchQuery, SearchVector
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction, connection
from django.db.models.deletion import ProtectedError
from django.test import TestCase
from django.utils import timezone

from core.models import Organization, Profile
from .models import Course, CourseCategory, CourseSection, Lesson, CoursePurchase, Enrollment, LessonProgress, LessonQuestion


class CourseModelTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.teacher = get_user_model().objects.create_user(username='course-teacher', email='teacher@example.com')
        Profile.objects.create(user=cls.teacher, nickname='course-teacher', name='Teacher', role='TEACHER')
        cls.student = get_user_model().objects.create_user(username='course-student', email='student@example.com')
        Profile.objects.create(user=cls.student, nickname='course-student', name='Student', role='STUDENT')
        cls.other = get_user_model().objects.create_user(username='course-other')
        Profile.objects.create(user=cls.other, nickname='course-other', name='Other')
        cls.category = CourseCategory.objects.create(name='Dasturlash', slug='programming')
        cls.course = Course.objects.create(
            teacher=cls.teacher, category=cls.category, title='Python', slug='python',
            price=Decimal('99000'), status='PUBLISHED', published_at=timezone.now(),
        )
        cls.section = CourseSection.objects.create(course=cls.course, title='Introduction', position=1)
        cls.lesson = Lesson.objects.create(
            section=cls.section, title='First lesson', position=1, status='PUBLISHED',
            video_url='https://video.example.com/first', duration_seconds=600,
        )
        cls.purchase = CoursePurchase.objects.create(
            buyer=cls.student, course=cls.course, amount=cls.course.price, currency='UZS',
            status='PAID', provider='test', provider_reference='paid-1', paid_at=timezone.now(),
        )
        cls.enrollment = Enrollment.objects.create(learner=cls.student, course=cls.course, purchase=cls.purchase)

    def test_public_marketplace_and_owned_workspace_are_distinct(self):
        draft = Course.objects.create(teacher=self.teacher, title='Draft', slug='draft')
        archived = Course.objects.create(teacher=self.teacher, title='Archived', slug='archived', status='ARCHIVED')
        Course.objects.create(teacher=self.teacher, title='Later', slug='later', status='PUBLISHED', published_at=timezone.now() + timedelta(days=1))
        self.assertEqual(list(Course.objects.published()), [self.course])
        self.assertEqual(list(Enrollment.objects.accessible_to(self.student)), [self.enrollment])
        self.assertFalse(Enrollment.objects.accessible_to(self.other).exists())
        self.assertFalse(Enrollment.objects.accessible_to(AnonymousUser()).exists())
        self.course.status = 'ARCHIVED'
        self.course.save(update_fields=['status'])
        self.assertFalse(Course.objects.published().exists())
        self.assertTrue(Enrollment.objects.accessible_to(self.student).exists(), 'archiving stops sales without deleting paid access')
        self.assertNotEqual(draft.pk, archived.pk)

    def test_pending_refunded_and_revoked_access_are_denied(self):
        for status, paid_at in [('PENDING', None), ('REFUNDED', timezone.now())]:
            CoursePurchase.objects.filter(pk=self.purchase.pk).update(status=status, paid_at=paid_at)
            self.assertFalse(Enrollment.objects.accessible_to(self.student).exists())
        CoursePurchase.objects.filter(pk=self.purchase.pk).update(status='PAID', paid_at=timezone.now())
        Enrollment.objects.filter(pk=self.enrollment.pk).update(status='REVOKED')
        self.assertFalse(Enrollment.objects.accessible_to(self.student).exists())

    def test_mismatched_purchase_never_grants_course_access(self):
        self.enrollment.learner = self.other
        with self.assertRaises(ValidationError):
            self.enrollment.full_clean()
        Enrollment.objects.filter(pk=self.enrollment.pk).update(learner=self.other)
        self.assertFalse(Enrollment.objects.accessible_to(self.other).exists(), 'even bulk writes cannot turn another user receipt into access')
        Enrollment.objects.filter(pk=self.enrollment.pk).update(learner=self.student)
        other_course = Course.objects.create(teacher=self.teacher, title='Other', slug='other')
        Enrollment.objects.filter(pk=self.enrollment.pk).update(course=other_course)
        self.assertFalse(Enrollment.objects.accessible_to(self.student).exists())

    def test_model_validation_requires_paid_purchase_for_active_enrollment(self):
        CoursePurchase.objects.filter(pk=self.purchase.pk).update(status='PENDING', paid_at=None)
        enrollment = Enrollment.objects.get(pk=self.enrollment.pk)
        with self.assertRaises(ValidationError):
            enrollment.full_clean()

    def test_database_rejects_invalid_prices_currency_and_publication(self):
        for values in [{'price': -1}, {'currency': 'usd'}, {'status': 'UNKNOWN'}, {'published_at': None}]:
            with self.subTest(values=values), self.assertRaises(IntegrityError), transaction.atomic():
                Course.objects.filter(pk=self.course.pk).update(**values)
        for values in [{'amount': -1}, {'currency': 'xx'}, {'status': 'UNKNOWN'}, {'paid_at': None}, {'provider_reference': ''}]:
            with self.subTest(values=values), self.assertRaises(IntegrityError), transaction.atomic():
                CoursePurchase.objects.filter(pk=self.purchase.pk).update(**values)

    def test_payment_reference_and_learner_course_are_unique(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            CoursePurchase.objects.create(
                buyer=self.student, course=self.course, amount=1, provider='test', provider_reference='paid-1',
            )
        second_purchase = CoursePurchase.objects.create(
            buyer=self.student, course=self.course, amount=2, status='PAID',
            provider='test', provider_reference='paid-2', paid_at=timezone.now(),
        )
        with self.assertRaises(IntegrityError), transaction.atomic():
            Enrollment.objects.create(learner=self.student, course=self.course, purchase=second_purchase)
        self.assertEqual(self.purchase.amount, Decimal('99000'))
        Course.objects.filter(pk=self.course.pk).update(price=Decimal('120000'))
        self.purchase.refresh_from_db()
        self.assertEqual(self.purchase.amount, Decimal('99000'), 'course price changes do not rewrite historical orders')

    def test_sections_and_lessons_have_unique_positive_positions(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            CourseSection.objects.create(course=self.course, title='Duplicate', position=1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Lesson.objects.create(section=self.section, title='Duplicate', position=1)
        with self.assertRaises(IntegrityError), transaction.atomic():
            CourseSection.objects.filter(pk=self.section.pk).update(position=0)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Lesson.objects.filter(pk=self.lesson.pk).update(position=0)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Lesson.objects.filter(pk=self.lesson.pk).update(video_url='')
        Lesson.objects.filter(pk=self.lesson.pk).update(status='DRAFT', video_url='')
        self.assertEqual(Lesson.objects.get(pk=self.lesson.pk).video_url, '', 'teachers can save an unfinished lesson draft')

    def test_external_media_validation_and_teacher_ownership(self):
        for url in ['http://video.example.com/a', 'data:video/mp4;base64,AAAA', 'javascript:alert(1)']:
            self.lesson.video_url = url
            with self.subTest(url=url), self.assertRaises(ValidationError):
                self.lesson.full_clean()
        self.course.teacher = self.student
        with self.assertRaises(ValidationError):
            self.course.full_clean()
        self.course.teacher = self.teacher
        self.course.cover_url = 'http://images.example.com/a.jpg'
        with self.assertRaises(ValidationError):
            self.course.full_clean()

    def test_progress_belongs_to_course_and_is_unique(self):
        progress = LessonProgress.objects.create(enrollment=self.enrollment, lesson=self.lesson, last_position_seconds=100)
        with self.assertRaises(IntegrityError), transaction.atomic():
            LessonProgress.objects.create(enrollment=self.enrollment, lesson=self.lesson)
        other_course = Course.objects.create(teacher=self.teacher, title='Unrelated', slug='unrelated')
        other_section = CourseSection.objects.create(course=other_course, title='Other', position=1)
        other_lesson = Lesson.objects.create(section=other_section, title='Other', position=1)
        progress.lesson = other_lesson
        with self.assertRaises(ValidationError):
            progress.full_clean()
        progress.lesson = self.lesson
        progress.last_position_seconds = 601
        with self.assertRaises(ValidationError):
            progress.full_clean()

    def test_questions_cannot_cross_lessons_or_form_nested_replies(self):
        root = LessonQuestion.objects.create(lesson=self.lesson, author=self.student, body='How does this work?')
        reply = LessonQuestion.objects.create(lesson=self.lesson, author=self.teacher, body='Like this.', parent=root)
        other = Lesson.objects.create(section=self.section, title='Next', position=2)
        for question in [
            LessonQuestion(lesson=other, author=self.student, body='Wrong lesson', parent=root),
            LessonQuestion(lesson=self.lesson, author=self.student, body='Nested', parent=reply),
            LessonQuestion(lesson=self.lesson, author=self.student, body='   '),
        ]:
            with self.assertRaises(ValidationError):
                question.full_clean()
        with self.assertRaises(IntegrityError), transaction.atomic():
            LessonQuestion.objects.filter(pk=root.pk).update(parent=root)

    def test_paid_course_and_progress_records_are_protected(self):
        with self.assertRaises(ProtectedError):
            self.course.delete()
        LessonProgress.objects.create(enrollment=self.enrollment, lesson=self.lesson)
        with self.assertRaises(ProtectedError):
            self.lesson.delete()
        with self.assertRaises(ProtectedError):
            self.purchase.delete()

    def test_optional_organization_preserves_individual_teacher_courses(self):
        self.assertIsNone(self.course.organization_id)
        center = Organization.objects.create(name='Anor Academy', slug='anor-academy')
        self.course.organization = center
        self.course.save(update_fields=['organization'])
        with self.assertRaises(ProtectedError):
            center.delete()

    def test_catalog_teacher_metadata_uses_one_query(self):
        with self.assertNumQueries(1):
            courses = list(Course.objects.published().select_related('teacher__profile', 'category', 'organization'))
            self.assertEqual([(course.title, course.teacher.profile.name, course.category.name) for course in courses], [('Python', 'Teacher', 'Dasturlash')])

    def test_descriptions_and_questions_are_bounded(self):
        self.course.description = 'x' * 20_001
        with self.assertRaises(ValidationError):
            self.course.full_clean()
        self.lesson.description = 'x' * 10_001
        with self.assertRaises(ValidationError):
            self.lesson.full_clean()
        with self.assertRaises(ValidationError):
            LessonQuestion(lesson=self.lesson, author=self.student, body='x' * 4001).full_clean()

    @skipUnless(connection.vendor == 'postgresql', 'PostgreSQL-only catalog search index')
    def test_postgresql_search_index_and_catalog_search(self):
        with connection.cursor() as cursor:
            cursor.execute("SELECT indexdef FROM pg_indexes WHERE indexname = 'course_search_idx'")
            index = cursor.fetchone()[0]
        self.assertIn('USING gin', index)
        self.assertIn('to_tsvector', index)
        self.assertIn('PUBLISHED', index)
        matches = Course.objects.published().alias(
            search_document=SearchVector('title', 'summary', config='simple'),
        ).filter(search_document=SearchQuery('Python', config='simple'))
        self.assertEqual(list(matches), [self.course])
