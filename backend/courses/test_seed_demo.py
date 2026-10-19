import os
from io import StringIO
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import GoogleIdentity, Profile, Workspace
from .demo_data import COURSES, TEACHERS
from .management.commands.seed_demo import DEMO_GROUP
from .models import Course, CourseSection, Enrollment, Lesson, LessonProgress


class SeedDemoTests(TestCase):
    def seed(self, **kwargs):
        output = StringIO()
        call_command('seed_demo', stdout=output, **kwargs)
        return output.getvalue()

    @override_settings(GOOGLE_AUTH_ONLY=True)
    def test_published_free_fixtures_and_protected_teacher_student_views(self):
        self.seed()
        self.assertEqual(get_user_model().objects.count(), 2)
        self.assertEqual(Profile.objects.filter(role='TEACHER', onboarding_complete=True).count(), 2)
        self.assertEqual(Course.objects.published().filter(price=0).count(), 3)
        self.assertEqual(CourseSection.objects.count(), 6)
        self.assertEqual(Lesson.objects.filter(status='PUBLISHED').count(), 12)
        self.assertEqual(Workspace.objects.count(), 2)
        self.assertFalse(GoogleIdentity.objects.exists())
        for user in get_user_model().objects.all():
            self.assertFalse(user.has_usable_password())
            self.assertFalse(user.is_staff or user.is_superuser)
        for course in Course.objects.all():
            course.full_clean()
            self.assertEqual(list(course.sections.values_list('position', flat=True)), [1, 2])
            self.assertTrue(course.cover_url.startswith('https://i.ytimg.com/'))
        for lesson in Lesson.objects.all():
            lesson.full_clean()
            url = urlsplit(lesson.video_url)
            self.assertEqual((url.scheme, url.hostname), ('https', 'www.youtube.com'))
            self.assertRegex(parse_qs(url.query)['v'][0], r'^[A-Za-z0-9_-]{11}$')
            self.assertEqual(lesson.duration_seconds, 0, 'the player discovers real duration')

        client = APIClient()
        catalog = client.get('/api/catalog/courses/')
        self.assertEqual(len(catalog.data['items']), 3)
        self.assertNotIn('videoUrl', str(catalog.data))
        teacher = get_user_model().objects.get(username=TEACHERS[0]['email'])
        client.force_authenticate(teacher)
        self.assertEqual(len(client.get('/api/teacher/courses/').data['items']), 2)
        course = Course.objects.get(slug=COURSES[0]['slug'])
        lesson = Lesson.objects.filter(section__course=course).first()
        self.assertTrue(client.get(f'/api/learning/courses/{course.pk}/lessons/{lesson.pk}/').data['preview'])

        student = get_user_model().objects.create_user(username='seed-test-student')
        Profile.objects.create(user=student, nickname='seed-test-student')
        client.force_authenticate(student)
        self.assertEqual(client.post(f'/api/catalog/courses/{course.pk}/enroll/', {}, format='json').status_code, 201)
        self.assertEqual(len(client.get('/api/learning/courses/').data['items']), 1)
        video = client.get(f'/api/learning/courses/{course.pk}/lessons/{lesson.pk}/')
        self.assertEqual(video.status_code, 200)
        self.assertEqual(video.data['videoUrl'], lesson.video_url)

    def test_rerun_preserves_edits_ids_passwords_enrollments_and_progress(self):
        self.seed()
        original_ids = list(Lesson.objects.values_list('pk', flat=True))
        course = Course.objects.get(slug=COURSES[0]['slug'])
        Course.objects.filter(pk=course.pk).update(title='My edited course', status='ARCHIVED')
        section = course.sections.first()
        CourseSection.objects.filter(pk=section.pk).update(title='My edited section')
        lesson = section.lessons.first()
        Lesson.objects.filter(pk=lesson.pk).update(title='My edited lesson', status='DRAFT')
        Profile.objects.filter(user=course.teacher).update(name='My edited name')
        student = get_user_model().objects.create_user(username='seed-progress-student')
        Profile.objects.create(user=student, nickname='seed-progress-student')
        enrollment = Enrollment.objects.create(learner=student, course=course, access_source='FREE')
        progress = LessonProgress.objects.create(enrollment=enrollment, lesson=lesson, last_position_seconds=120, revision=7, completed_at=timezone.now())
        password = course.teacher.password
        output = self.seed()
        self.assertIn('Created this run: 0 teachers, 0 courses, 0 sections, 0 lessons.', output)
        self.assertEqual(list(Lesson.objects.values_list('pk', flat=True)), original_ids)
        course.refresh_from_db(); lesson.refresh_from_db(); section.refresh_from_db(); progress.refresh_from_db()
        self.assertEqual((course.title, course.status), ('My edited course', 'ARCHIVED'))
        self.assertEqual((lesson.title, lesson.status), ('My edited lesson', 'DRAFT'))
        self.assertEqual(section.title, 'My edited section')
        self.assertEqual(course.teacher.profile.name, 'My edited name')
        self.assertEqual(course.teacher.password, password)
        self.assertEqual((progress.last_position_seconds, progress.revision), (120, 7))
        self.assertIsNotNone(progress.completed_at)
        self.assertEqual(Enrollment.objects.count(), 1)
        self.assertEqual(get_user_model().objects.count(), 3)

    def test_existing_username_is_not_promoted_or_overwritten_and_rolls_back(self):
        user = get_user_model().objects.create_user(username=TEACHERS[1]['email'], email=TEACHERS[1]['email'])
        Profile.objects.create(user=user, nickname='existing-student', name='Existing student')
        with self.assertRaisesMessage(CommandError, 'already in use'):
            self.seed()
        user.refresh_from_db()
        self.assertEqual(user.profile.role, 'STUDENT')
        self.assertEqual(get_user_model().objects.count(), 1)
        self.assertEqual(Workspace.objects.count(), 1)
        self.assertFalse(Course.objects.exists())
        self.assertFalse(Group.objects.filter(name=DEMO_GROUP).exists())

    def test_nickname_collision_rolls_back_the_entire_seed(self):
        user = get_user_model().objects.create_user(username='existing-profile-owner')
        Profile.objects.create(user=user, nickname=TEACHERS[1]['nickname'], name='Existing profile')
        with self.assertRaises(CommandError):
            self.seed()
        self.assertEqual(get_user_model().objects.count(), 1)
        self.assertEqual(Profile.objects.get(user=user).name, 'Existing profile')
        self.assertFalse(Course.objects.exists())
        self.assertFalse(Group.objects.filter(name=DEMO_GROUP).exists())

    def test_existing_course_slug_is_not_reassigned_and_rolls_back(self):
        owner = get_user_model().objects.create_user(username='existing-course-owner')
        Profile.objects.create(user=owner, role='TEACHER', nickname='existing-course-owner')
        original = Course.objects.create(teacher=owner, slug=COURSES[-1]['slug'], title='Existing content')
        with self.assertRaisesMessage(CommandError, 'slug is already in use'):
            self.seed()
        original.refresh_from_db()
        self.assertEqual(original.teacher_id, owner.pk)
        self.assertEqual(original.title, 'Existing content')
        self.assertEqual(get_user_model().objects.count(), 1)
        self.assertEqual(Course.objects.count(), 1)
        self.assertFalse(CourseSection.objects.exists())

    @override_settings(DEBUG=True, IS_RENDER=False, GOOGLE_AUTH_ONLY=False)
    def test_local_login_uses_environment_password_without_disclosing_it(self):
        password = 'Only-for-demo-command-tests-739!'
        with patch.dict(os.environ, {'ANORDESK_DEMO_PASSWORD': password}):
            output = self.seed(local_login=True)
        self.assertNotIn(password, output)
        for data in TEACHERS:
            user = authenticate(username=data['email'], password=password)
            self.assertIsNotNone(user)
            self.assertEqual(user.profile.role, 'TEACHER')
            self.assertFalse(user.is_staff or user.is_superuser)
        self.assertFalse(GoogleIdentity.objects.exists())

    def test_local_login_is_not_available_in_production_or_google_only_mode(self):
        for settings in [
            {'DEBUG': False, 'IS_RENDER': False, 'GOOGLE_AUTH_ONLY': False},
            {'DEBUG': True, 'IS_RENDER': True, 'GOOGLE_AUTH_ONLY': False},
            {'DEBUG': True, 'IS_RENDER': False, 'GOOGLE_AUTH_ONLY': True},
        ]:
            with self.subTest(settings=settings), override_settings(**settings):
                with self.assertRaisesMessage(CommandError, '--local-login requires'):
                    self.seed(local_login=True)
        self.assertFalse(get_user_model().objects.exists())

    @override_settings(DEBUG=True, IS_RENDER=False, GOOGLE_AUTH_ONLY=False)
    def test_missing_or_weak_local_password_cannot_leave_partial_data(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaisesMessage(CommandError, 'Set ANORDESK_DEMO_PASSWORD'):
                self.seed(local_login=True)
        with patch.dict(os.environ, {'ANORDESK_DEMO_PASSWORD': '123'}):
            with self.assertRaises(CommandError):
                self.seed(local_login=True)
        self.assertFalse(get_user_model().objects.exists())
        self.assertFalse(Group.objects.exists())
