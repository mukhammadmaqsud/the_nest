from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from core.models import Profile
from .models import Course, CoursePurchase, CourseSection, Enrollment, Lesson, LessonProgress


class LearningAPITests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.teacher = get_user_model().objects.create_user(username='learning-teacher')
        Profile.objects.create(user=cls.teacher, nickname='learning-teacher', role='TEACHER')
        cls.student = get_user_model().objects.create_user(username='learning-student')
        Profile.objects.create(user=cls.student, nickname='learning-student')
        cls.other = get_user_model().objects.create_user(username='learning-other')
        Profile.objects.create(user=cls.other, nickname='learning-other')

    def make_course(self, number=1, learner=None):
        course = Course.objects.create(
            teacher=self.teacher, title=f'Course {number}', slug=f'learning-{number}',
            status='PUBLISHED', published_at=timezone.now() - timedelta(days=1),
        )
        section = CourseSection.objects.create(course=course, title='Section', position=1)
        lesson = Lesson.objects.create(
            section=section, title='Lesson one', position=1, status='PUBLISHED',
            video_url='https://video.example.com/lesson', duration_seconds=600,
        )
        buyer = learner or self.student
        purchase = CoursePurchase.objects.create(
            buyer=buyer, course=course, amount=0, status='PAID',
            paid_at=timezone.now(), provider='test', provider_reference=f'learning-{number}',
        )
        enrollment = Enrollment.objects.create(learner=buyer, course=course, purchase=purchase)
        progress = LessonProgress.objects.create(enrollment=enrollment, lesson=lesson, last_position_seconds=120)
        return course, lesson, enrollment, progress

    def test_authentication_and_account_isolation(self):
        course, lesson, _, _ = self.make_course()
        detail = f'/api/learning/courses/{course.pk}/lessons/{lesson.pk}/'
        self.assertEqual(self.client.get('/api/learning/recent/').status_code, 401)
        self.assertEqual(self.client.get(detail).status_code, 401)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get('/api/learning/recent/').data, {'items': []})
        self.assertEqual(self.client.get(detail).status_code, 404)
        self.client.force_authenticate(self.student)
        response = self.client.get(detail)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['contentId'], str(course.pk))
        self.assertEqual(response.data['lessonId'], str(lesson.pk))
        self.assertEqual(response.data['positionSeconds'], 120)
        self.assertEqual(response.data['videoUrl'], lesson.video_url)
        self.assertEqual(response['Cache-Control'], 'private, no-store')

    def test_one_latest_lesson_per_course_bounded_and_no_n_plus_one(self):
        course, lesson, enrollment, older = self.make_course()
        latest_lesson = Lesson.objects.create(
            section=lesson.section, title='Next lesson', position=2, status='PUBLISHED',
            video_url='https://video.example.com/next',
        )
        latest = LessonProgress.objects.create(enrollment=enrollment, lesson=latest_lesson)
        timestamp = timezone.now() - timedelta(hours=1)
        LessonProgress.objects.filter(pk=older.pk).update(updated_at=timestamp - timedelta(hours=1))
        LessonProgress.objects.filter(pk=latest.pk).update(updated_at=timestamp)
        for number in range(2, 7):
            self.make_course(number)
        self.client.force_authenticate(self.student)
        with self.assertNumQueries(1):
            response = self.client.get('/api/learning/recent/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['items']), 4)
        self.assertEqual(len({item['contentId'] for item in response.data['items']}), 4)
        self.assertEqual(response.data['items'][0]['title'], 'Course 6')
        LessonProgress.objects.filter(pk=latest.pk).update(updated_at=timezone.now() + timedelta(seconds=1))
        item = self.client.get('/api/learning/recent/').data['items'][0]
        self.assertEqual(item['contentId'], str(course.pk))
        self.assertEqual(item['lessonId'], str(latest_lesson.pk))
        self.assertNotIn('videoUrl', item, 'list responses carry only resume metadata')

    def test_revoked_refunded_draft_and_future_content_are_hidden(self):
        course, lesson, enrollment, _ = self.make_course()
        detail = f'/api/learning/courses/{course.pk}/lessons/{lesson.pk}/'
        self.client.force_authenticate(self.student)
        for model, pk, changes, reset in [
            (Enrollment, enrollment.pk, {'status': 'REVOKED'}, {'status': 'ACTIVE'}),
            (CoursePurchase, enrollment.purchase_id, {'status': 'REFUNDED'}, {'status': 'PAID'}),
            (Course, course.pk, {'status': 'DRAFT'}, {'status': 'PUBLISHED'}),
            (Course, course.pk, {'published_at': timezone.now() + timedelta(days=1)}, {'published_at': timezone.now() - timedelta(days=1)}),
            (Lesson, lesson.pk, {'status': 'DRAFT'}, {'status': 'PUBLISHED'}),
        ]:
            with self.subTest(changes=changes):
                model.objects.filter(pk=pk).update(**changes)
                self.assertEqual(self.client.get('/api/learning/recent/').data['items'], [])
                self.assertEqual(self.client.get(detail).status_code, 404)
                model.objects.filter(pk=pk).update(**reset)
        Course.objects.filter(pk=course.pk).update(status='ARCHIVED')
        self.assertEqual(self.client.get(detail).status_code, 200, 'existing paid access survives catalog archiving')

    def test_mismatched_progress_purchase_and_lesson_never_grant_access(self):
        course, lesson, enrollment, progress = self.make_course()
        other_course, other_lesson, _, _ = self.make_course(2, learner=self.other)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f'/api/learning/courses/{course.pk}/lessons/{other_lesson.pk}/').status_code, 404)
        LessonProgress.objects.filter(pk=progress.pk).update(lesson=other_lesson)
        self.assertEqual(self.client.get('/api/learning/recent/').data['items'], [])
        CoursePurchase.objects.filter(pk=enrollment.purchase_id).update(buyer=self.other)
        self.assertEqual(self.client.get(f'/api/learning/courses/{course.pk}/lessons/{lesson.pk}/').status_code, 404)
        self.assertEqual(self.client.get(f'/api/learning/courses/{other_course.pk}/lessons/{other_lesson.pk}/').status_code, 404)
        self.assertEqual(self.client.get('/api/learning/courses/999999999999999999999999/lessons/1/').status_code, 404)
