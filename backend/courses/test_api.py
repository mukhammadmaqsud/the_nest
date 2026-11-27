from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from unittest import skipUnless

from django.contrib.auth import get_user_model
from django.db import connection, connections
from django.test import TransactionTestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from core.models import Profile
from .models import Course, CourseApplication, CoursePurchase, CourseSection, Enrollment, Lesson, LessonProgress, LessonQuestion


def account(name, role='STUDENT'):
    user = get_user_model().objects.create_user(username=name)
    Profile.objects.create(user=user, nickname=name, name=name, role=role)
    return user


class LearningLoopTests(APITestCase):
    def setUp(self):
        self.teacher = account('beta-teacher', 'TEACHER')
        self.teacher2 = account('beta-teacher-two', 'TEACHER')
        self.student = account('beta-student')
        self.other = account('beta-other')
        self.client.force_authenticate(self.teacher)
        result = self.client.post('/api/teacher/courses/', {'title': 'Python asoslari', 'summary': 'Birinchi qadam'}, format='json')
        self.assertEqual(result.status_code, 201)
        self.course = Course.objects.get(pk=result.data['id'])
        self.base = f'/api/teacher/courses/{self.course.pk}/'
        section = self.client.post(f'{self.base}sections/', {'title': 'Kirish'}, format='json')
        self.section = CourseSection.objects.get(pk=section.data['sections'][0]['id'])
        self.section_base = f'{self.base}sections/{self.section.pk}/'
        result = self.client.post(f'{self.section_base}lessons/', {
            'title': 'Birinchi dars', 'videoUrl': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            'status': 'PUBLISHED', 'description': 'Dars izohi',
        }, format='json')
        self.assertEqual(result.status_code, 201)
        self.lesson = Lesson.objects.get(section=self.section)
        self.lesson_base = f'/api/learning/courses/{self.course.pk}/lessons/{self.lesson.pk}/'
        self.enroll_url = f'/api/catalog/courses/{self.course.pk}/enroll/'

    def publish(self):
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.post(f'{self.base}publication/', {'published': True}, format='json').status_code, 200)

    def enroll(self, user=None):
        self.publish()
        self.client.force_authenticate(user or self.student)
        response = self.client.post(self.enroll_url, {}, format='json')
        self.assertIn(response.status_code, (200, 201))
        return Enrollment.objects.get(learner=user or self.student, course=self.course)

    def test_teacher_to_student_learning_loop(self):
        self.enroll()
        library = self.client.get('/api/learning/courses/').data
        self.assertEqual(library['items'][0]['id'], str(self.course.pk))
        self.assertEqual(library['items'][0]['completedLessons'], 0)
        outline = self.client.get(f'/api/learning/courses/{self.course.pk}/').data
        self.assertEqual(outline['sections'][0]['lessons'][0]['title'], self.lesson.title)
        self.assertEqual(self.client.get(self.lesson_base).data['videoUrl'], self.lesson.video_url)
        result = self.client.put(f'{self.lesson_base}progress/', {'revision': 0, 'positionSeconds': 42, 'durationSeconds': 600}, format='json')
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data['revision'], 1)
        self.assertEqual(self.client.get('/api/learning/recent/').data['items'][0]['positionSeconds'], 42)
        self.assertEqual(self.client.get(f'/api/learning/courses/{self.course.pk}/').data['resumeLessonId'], str(self.lesson.pk))
        result = self.client.post(f'{self.lesson_base}questions/', {'body': 'Bu qanday ishlaydi?'}, format='json')
        self.assertEqual(result.status_code, 201)
        root_id = result.data['id']
        self.client.force_authenticate(self.teacher)
        reply = self.client.post(f'{self.lesson_base}questions/', {'body': 'Mana shunday.', 'parentId': root_id}, format='json')
        self.assertEqual(reply.status_code, 201)
        self.assertTrue(reply.data['isTeacher'])
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f'{self.lesson_base}questions/').data['items'][0]['replyCount'], 1)
        self.assertEqual(self.client.get(f'{self.lesson_base}questions/{root_id}/replies/').data['items'][0]['body'], 'Mana shunday.')

    def test_free_enrollment_is_idempotent_and_creates_no_purchase(self):
        # Even legacy non-zero prices do not become a checkout in this beta.
        Course.objects.filter(pk=self.course.pk).update(price=123000)
        enrollment = self.enroll()
        self.assertEqual(enrollment.access_source, 'FREE')
        self.assertIsNone(enrollment.purchase_id)
        self.assertEqual(self.client.post(self.enroll_url, {}, format='json').status_code, 200)
        self.assertEqual(Enrollment.objects.count(), 1)
        self.assertEqual(CoursePurchase.objects.count(), 0)
        self.assertTrue(self.client.get(f'/api/catalog/courses/{self.course.pk}/').data['free'])
        enrollment.full_clean()

    def test_public_catalog_contains_only_metadata_and_published_courses(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/catalog/courses/').data['items'], [])
        self.assertEqual(self.client.get(f'/api/catalog/courses/{self.course.pk}/').status_code, 404)
        self.publish()
        self.client.force_authenticate(None)
        response = self.client.get(f'/api/catalog/courses/{self.course.pk}/')
        self.assertEqual(response.status_code, 200)
        self.assertNotIn(self.lesson.video_url, str(response.data))
        self.assertNotIn('videoUrl', str(response.data))
        self.assertEqual(self.client.get(self.lesson_base).status_code, 401)
        self.assertEqual(self.client.post(self.enroll_url, {}, format='json').status_code, 401)
        self.assertEqual(len(self.client.get('/api/catalog/courses/?q=Python').data['items']), 1)
        self.assertEqual(self.client.get('/api/catalog/courses/?q=Other').data['items'], [])
        self.assertEqual(self.client.get('/api/catalog/courses/?q=' + 'x' * 101).status_code, 400)
        self.assertEqual(self.client.get('/api/catalog/courses/?page=0').status_code, 400)
        self.assertEqual(self.client.get('/api/catalog/courses/?page=999999999999').status_code, 400)

    def test_catalog_pagination_and_query_count_remain_bounded(self):
        self.publish()
        for number in range(14):
            Course.objects.create(teacher=self.teacher, title=f'Other {number}', slug=f'other-{number}', status='PUBLISHED', published_at=timezone.now())
        self.client.force_authenticate(None)
        with CaptureQueriesContext(connection) as queries:
            response = self.client.get('/api/catalog/courses/')
        self.assertEqual(len(response.data['items']), 12)
        self.assertEqual(response.data['nextPage'], 2)
        self.assertLessEqual(len(queries), 2)
        self.assertEqual(len(self.client.get('/api/catalog/courses/?page=2').data['items']), 3)

    def test_permissions_and_course_ownership_cannot_be_forged(self):
        for role in [self.student, self.teacher2]:
            self.client.force_authenticate(role)
            for path, payload in [(self.base, {'title': 'Stolen'}), (self.section_base, {'title': 'Stolen'})]:
                result = self.client.patch(path, payload, format='json')
                self.assertIn(result.status_code, (403, 404))
            self.assertIn(self.client.post(f'{self.base}publication/', {'published': True}, format='json').status_code, (403, 404))
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post('/api/teacher/courses/', {'title': 'No'}, format='json').status_code, 403)
        self.client.force_authenticate(self.teacher)
        for extra in [{'teacher': self.teacher2.pk}, {'organization': 5}, {'price': 1}, {'status': 'PUBLISHED'}]:
            self.assertEqual(self.client.patch(self.base, extra, format='json').status_code, 400)
        self.course.refresh_from_db()
        self.assertEqual(self.course.teacher_id, self.teacher.pk)
        self.assertEqual(self.course.price, 0)

    def test_external_media_only_and_no_multipart_uploads(self):
        endpoint = f'{self.section_base}lessons/{self.lesson.pk}/'
        for url in ['http://example.com/v.mp4', 'data:video/mp4;base64,AAA', 'javascript:alert(1)', 'https://www.youtube.com/watch?v=bad', 'https://name:password@example.com/video.mp4']:
            self.assertEqual(self.client.patch(endpoint, {'videoUrl': url}, format='json').status_code, 400, url)
        self.assertEqual(self.client.patch(endpoint, {'videoUrl': 'https://cdn.example.com/video.mp4'}, format='json').status_code, 200)
        self.assertEqual(self.client.patch(endpoint, {'file': 'video'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(endpoint, {'title': 'Upload'}, format='multipart').status_code, 415)
        self.assertEqual(self.client.patch(self.base, {'coverUrl': 'http://example.com/image.jpg'}, format='json').status_code, 400)

    def test_publishing_requires_visible_video_and_protects_last_lesson(self):
        self.assertEqual(self.client.patch(f'{self.section_base}lessons/{self.lesson.pk}/', {'status': 'DRAFT'}, format='json').status_code, 200)
        self.assertEqual(self.client.post(f'{self.base}publication/', {'published': True}, format='json').data['code'], 'publish_empty')
        self.client.patch(f'{self.section_base}lessons/{self.lesson.pk}/', {'status': 'PUBLISHED'}, format='json')
        self.publish()
        result = self.client.patch(f'{self.section_base}lessons/{self.lesson.pk}/', {'status': 'DRAFT'}, format='json')
        self.assertEqual(result.data['code'], 'last_published_lesson')
        self.assertEqual(self.client.post(f'{self.base}publication/', {'published': False}, format='json').status_code, 200)
        self.course.refresh_from_db()
        self.assertEqual(self.course.status, 'ARCHIVED')

    def test_sections_lessons_are_sequential_and_nested_ids_are_checked(self):
        self.client.post(f'{self.base}sections/', {'title': 'Second'}, format='json')
        self.client.post(f'{self.section_base}lessons/', {'title': 'Second lesson', 'status': 'DRAFT'}, format='json')
        data = self.client.get(self.base).data
        self.assertEqual([s['position'] for s in data['sections']], [1, 2])
        self.assertEqual([l['position'] for l in data['sections'][0]['lessons']], [1, 2])
        self.assertEqual(self.client.post(f'{self.base}sections/99999/lessons/', {'title': 'Wrong'}, format='json').status_code, 404)
        self.assertEqual(self.client.get('/api/teacher/courses/999999999999999999999999/').status_code, 404)
        self.assertEqual(self.client.patch(f'{self.base}sections/', {'title': 'Wrong verb'}, format='json').status_code, 404)

    def test_unenrolled_other_accounts_cannot_access_video_progress_or_questions(self):
        self.enroll()
        self.client.force_authenticate(self.other)
        for suffix in ['', 'questions/']:
            self.assertEqual(self.client.get(self.lesson_base + suffix).status_code, 404)
        self.assertEqual(self.client.get('/api/learning/courses/').data['items'], [])
        self.assertEqual(self.client.put(f'{self.lesson_base}progress/', {'revision': 0, 'positionSeconds': 1}, format='json').status_code, 404)
        self.assertEqual(self.client.post(f'{self.lesson_base}questions/', {'body': 'No'}, format='json').status_code, 404)

    def test_draft_lessons_are_excluded_but_teacher_can_preview(self):
        draft = Lesson.objects.create(section=self.section, title='Draft', position=2, video_url='https://example.com/draft.mp4')
        self.enroll()
        self.assertEqual(len(self.client.get(f'/api/learning/courses/{self.course.pk}/').data['sections'][0]['lessons']), 1)
        self.assertEqual(self.client.get(f'/api/learning/courses/{self.course.pk}/lessons/{draft.pk}/').status_code, 404)
        self.client.force_authenticate(self.teacher)
        response = self.client.get(f'/api/learning/courses/{self.course.pk}/lessons/{draft.pk}/')
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data['preview'])
        self.assertEqual(self.client.put(f'{self.lesson_base}progress/', {'revision': 0, 'positionSeconds': 1}, format='json').status_code, 403)

    def test_cross_device_progress_revisions_and_sticky_completion(self):
        self.enroll()
        endpoint = f'{self.lesson_base}progress/'
        first = self.client.put(endpoint, {'revision': 0, 'positionSeconds': 120, 'durationSeconds': 600, 'completed': True}, format='json')
        self.assertEqual(first.status_code, 200)
        stale = self.client.put(endpoint, {'revision': 0, 'positionSeconds': 60}, format='json')
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data['progress']['positionSeconds'], 120)
        self.assertTrue(stale.data['progress']['completed'])
        self.assertEqual(self.client.put(endpoint, {'revision': 1, 'positionSeconds': 50, 'completed': False}, format='json').status_code, 200)
        self.assertTrue(LessonProgress.objects.get().completed_at)
        self.assertEqual(self.client.get('/api/learning/courses/').data['items'][0]['completedLessons'], 1)
        self.assertEqual(self.client.get(self.lesson_base).data['positionSeconds'], 50)

    def test_progress_validation_and_cross_course_access(self):
        self.enroll()
        endpoint = f'{self.lesson_base}progress/'
        for data in [{'revision': 0, 'positionSeconds': -1}, {'revision': 0, 'positionSeconds': 86401}, {'positionSeconds': 1}, {'revision': 0, 'positionSeconds': 601, 'durationSeconds': 600}]:
            self.assertEqual(self.client.put(endpoint, data, format='json').status_code, 400)
        Lesson.objects.filter(pk=self.lesson.pk).update(duration_seconds=600)
        self.assertEqual(self.client.put(endpoint, {'revision': 0, 'positionSeconds': 601}, format='json').status_code, 400)
        self.assertEqual(self.client.get(f'/api/learning/courses/99999/lessons/{self.lesson.pk}/').status_code, 404)

    def test_archiving_preserves_enrolled_access_but_revocation_denies_reenrollment(self):
        enrollment = self.enroll()
        self.client.force_authenticate(self.teacher)
        self.client.post(f'{self.base}publication/', {'published': False}, format='json')
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(self.lesson_base).status_code, 200)
        self.assertEqual(self.client.post(self.enroll_url, {}, format='json').status_code, 404)
        self.publish()
        Enrollment.objects.filter(pk=enrollment.pk).update(status='REVOKED')
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post(self.enroll_url, {}, format='json').status_code, 403)
        self.assertEqual(self.client.get(self.lesson_base).status_code, 404)

    def test_enrollment_rejects_teacher_and_client_controlled_access_fields(self):
        self.publish()
        self.assertEqual(self.client.post(self.enroll_url, {}, format='json').status_code, 403)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post(self.enroll_url, {'learner': self.other.pk, 'status': 'ACTIVE'}, format='json').status_code, 400)
        self.assertEqual(Enrollment.objects.count(), 0)

    def test_questions_reject_blank_cross_lesson_nested_and_hidden_threads(self):
        self.enroll()
        path = f'{self.lesson_base}questions/'
        root = self.client.post(path, {'body': 'Question'}, format='json').data['id']
        reply = self.client.post(path, {'body': 'Reply', 'parentId': root}, format='json').data['id']
        self.assertEqual(self.client.post(path, {'body': '   '}, format='json').status_code, 400)
        self.assertEqual(self.client.post(path, {'body': 'x' * 4001}, format='json').status_code, 400)
        self.assertEqual(self.client.post(path, {'body': 'Nested', 'parentId': reply}, format='json').status_code, 404)
        other_lesson = Lesson.objects.create(section=self.section, title='Second', position=2, status='PUBLISHED', video_url='https://example.com/2.mp4')
        self.assertEqual(self.client.post(f'/api/learning/courses/{self.course.pk}/lessons/{other_lesson.pk}/questions/', {'body': 'Wrong lesson', 'parentId': root}, format='json').status_code, 404)
        LessonQuestion.objects.filter(pk=root).update(is_hidden=True)
        self.assertEqual(self.client.get(path).data['items'], [])
        self.assertEqual(self.client.get(f'{path}{root}/replies/').status_code, 404)
        self.assertEqual(self.client.post(path, {'body': 'Hidden', 'parentId': root}, format='json').status_code, 404)

    def test_questions_and_replies_have_separate_bounded_cursor_pages(self):
        self.enroll()
        path = f'{self.lesson_base}questions/'
        roots = [LessonQuestion.objects.create(lesson=self.lesson, author=self.student, body=f'Question {n}') for n in range(25)]
        LessonQuestion.objects.bulk_create([LessonQuestion(lesson=self.lesson, author=self.teacher, parent=roots[-1], body=f'Reply {n}') for n in range(25)])
        first = self.client.get(path).data
        self.assertEqual(len(first['items']), 20)
        self.assertEqual(first['items'][0]['replyCount'], 25)
        second = self.client.get(path, {'after': first['nextCursor']}).data
        self.assertEqual(len(second['items']), 5)
        self.assertIsNone(second['nextCursor'])
        replies = self.client.get(f'{path}{roots[-1].pk}/replies/').data
        self.assertEqual(len(replies['items']), 20)
        self.assertEqual(len(self.client.get(f'{path}{roots[-1].pk}/replies/', {'after': replies['nextCursor']}).data['items']), 5)
        self.assertEqual(self.client.get(path, {'after': '-1'}).status_code, 400)
        self.assertEqual(self.client.get(path, {'after': str(2**64)}).status_code, 400)

    def test_future_publication_and_deleted_teachers_are_not_catalog_enrollment_targets(self):
        self.publish()
        Course.objects.filter(pk=self.course.pk).update(published_at=timezone.now() + timedelta(days=1))
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post(self.enroll_url, {}, format='json').status_code, 404)
        Course.objects.filter(pk=self.course.pk).update(published_at=timezone.now())
        Profile.objects.filter(user=self.teacher).update(is_deleted=True)
        self.assertEqual(self.client.get('/api/catalog/courses/').data['items'], [])
        self.assertEqual(self.client.post(self.enroll_url, {}, format='json').status_code, 404)


@skipUnless(connection.vendor == 'postgresql', 'PostgreSQL concurrency')
class EnrollmentConcurrencyTests(TransactionTestCase):
    def test_simultaneous_enrollments_create_one_free_access_and_progress_conflicts(self):
        teacher = account('race-teacher', 'TEACHER')
        student = account('race-student')
        course = Course.objects.create(teacher=teacher, title='Concurrency', slug='concurrency', status='PUBLISHED', published_at=timezone.now())
        section = CourseSection.objects.create(course=course, title='One', position=1)
        lesson = Lesson.objects.create(section=section, title='One', position=1, status='PUBLISHED', video_url='https://example.com/one.mp4')
        def send(kind):
            try:
                client = APIClient()
                client.force_authenticate(student)
                if kind == 'enroll':
                    return client.post(f'/api/catalog/courses/{course.pk}/enroll/', {}, format='json').status_code
                return client.put(f'/api/learning/courses/{course.pk}/lessons/{lesson.pk}/progress/', {'revision': 0, 'positionSeconds': 30}, format='json').status_code
            finally:
                connections.close_all()
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(send, ['enroll', 'enroll'])), [200, 201])
            self.assertEqual(sorted(pool.map(send, ['progress', 'progress'])), [200, 409])
        self.assertEqual(Enrollment.objects.filter(learner=student, course=course).count(), 1)
        self.assertEqual(LessonProgress.objects.count(), 1)
        self.assertEqual(CoursePurchase.objects.count(), 0)

class CatalogAccessModeTests(APITestCase):
    def setUp(self):
        self.teacher = account('mode-teacher', 'TEACHER')
        self.teacher2 = account('mode-teacher-two', 'TEACHER')
        self.student = account('mode-student')
        self.client.force_authenticate(self.teacher)
        result = self.client.post('/api/teacher/courses/', {'title': 'Yopiq malumot', 'summary': 'Test'}, format='json')
        self.course = Course.objects.get(pk=result.data['id'])
        self.base = f'/api/teacher/courses/{self.course.pk}/'
        self.enroll_url = f'/api/catalog/courses/{self.course.pk}/enroll/'
        section = self.client.post(f'{self.base}sections/', {'title': 'Kirish'}, format='json')
        section_id = section.data['sections'][0]['id']
        lesson = self.client.post(f'{self.base}sections/{section_id}/lessons/', {
            'title': 'Dars', 'videoUrl': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'status': 'PUBLISHED',
        }, format='json')
        self.lesson = Lesson.objects.get(pk=lesson.data['sections'][0]['lessons'][0]['id'])
        self.lesson_base = f'/api/learning/courses/{self.course.pk}/lessons/{self.lesson.pk}/'
        self.assertEqual(self.client.post(f'{self.base}publication/', {'published': True}, format='json').status_code, 200)

    def set_modes(self, **fields):
        self.client.force_authenticate(self.teacher)
        response = self.client.patch(self.base, fields, format='json')
        self.assertEqual(response.status_code, 200)
        self.course.refresh_from_db()

    def apply_to_course(self, user=None):
        self.client.force_authenticate(user or self.student)
        return self.client.post(self.enroll_url, {}, format='json')

    def test_immediate_mode_default_keeps_direct_enrollment(self):
        response = self.apply_to_course()
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data['enrolled'])
        self.assertEqual(Enrollment.objects.get(learner=self.student, course=self.course).access_source, 'FREE')
        self.assertEqual(CourseApplication.objects.count(), 0)

    def test_editor_outline_exposes_access_code_but_catalog_hides_it(self):
        outline = self.client.get(self.base).data
        self.assertEqual(len(outline['accessCode']), 8)
        self.assertEqual(outline['joinMode'], 'IMMEDIATE')
        self.client.force_authenticate(None)
        detail = self.client.get(f'/api/catalog/courses/{self.course.pk}/').data
        self.assertNotIn('accessCode', str(detail))
        self.assertEqual(detail['visibility'], 'PUBLIC')
        self.client.force_authenticate(self.student)
        self.assertNotIn('accessCode', self.client.get(f'/api/catalog/courses/{self.course.pk}/').data)

    def test_private_course_is_hidden_but_joinable_by_code(self):
        self.set_modes(visibility='PRIVATE')
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/catalog/courses/').data['items'], [])
        self.assertEqual(self.client.get(f'/api/catalog/courses/{self.course.pk}/').status_code, 404)
        self.assertEqual(self.apply_to_course().status_code, 404)
        self.client.force_authenticate(self.student)
        result = self.client.post('/api/catalog/courses/join-code/', {'code': self.course.access_code.lower()}, format='json')
        self.assertEqual(result.status_code, 201)
        self.assertTrue(result.data['enrolled'])
        enrollment = Enrollment.objects.get(learner=self.student, course=self.course)
        self.assertEqual(enrollment.access_source, 'CODE')
        self.assertEqual(self.client.get(self.lesson_base).status_code, 200)
        # Course code lookups never leak through another teacher's private listing.
        self.client.force_authenticate(self.teacher2)
        self.assertEqual(self.client.get('/api/teacher/courses/').data['items'], [])

    def test_catalog_search_finds_private_course_only_by_exact_code(self):
        self.set_modes(visibility='PRIVATE')
        self.client.force_authenticate(None)
        items = self.client.get('/api/catalog/courses/', {'q': self.course.access_code.lower()}).data['items']
        self.assertEqual([row['id'] for row in items], [str(self.course.pk)])
        self.assertEqual(items[0]['visibility'], 'PRIVATE')
        self.assertNotIn('accessCode', str(items))
        # Partial codes and title searches never disclose private courses.
        self.assertEqual(self.client.get('/api/catalog/courses/', {'q': self.course.access_code[:-1]}).data['items'], [])
        self.assertEqual(self.client.get('/api/catalog/courses/', {'q': 'Yopiq'}).data['items'], [])
        # The enrolled flag is decorated for signed-in searchers too.
        self.client.force_authenticate(self.student)
        items = self.client.get('/api/catalog/courses/', {'q': self.course.access_code}).data['items']
        self.assertFalse(items[0]['enrolled'])

    def test_code_validation_rejects_unknown_and_short_values(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post('/api/catalog/courses/join-code/', {'code': 'AB'}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/catalog/courses/join-code/', {'code': 'ZZZZZZZZ'}, format='json').status_code, 404)
        self.assertEqual(Enrollment.objects.count(), 0)

    def test_request_mode_flow_application_approval_and_access(self):
        self.set_modes(joinMode='REQUEST')
        result = self.apply_to_course()
        self.assertEqual(result.status_code, 201)
        self.assertFalse(result.data['enrolled'])
        self.assertEqual(result.data['status'], 'PENDING')
        self.assertEqual(Enrollment.objects.count(), 0)
        self.assertEqual(self.client.get(self.lesson_base).status_code, 404)
        again = self.apply_to_course()
        self.assertEqual(again.status_code, 200)
        self.assertEqual(CourseApplication.objects.count(), 1)
        self.client.force_authenticate(self.teacher)
        items = self.client.get('/api/teacher/courses/applications/').data['items']
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['applicant']['id'], str(self.student.pk))
        decision = self.client.post(f"/api/teacher/courses/applications/{items[0]['id']}/decide/", {'decision': 'APPROVED'}, format='json')
        self.assertEqual(decision.status_code, 200)
        enrollment = Enrollment.objects.get(learner=self.student, course=self.course)
        self.assertEqual(enrollment.access_source, 'APPROVAL')
        self.assertEqual(self.client.get('/api/teacher/courses/applications/').data['items'], [])
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(self.lesson_base).status_code, 200)

    def test_rejection_blocks_access_then_reapplication_reopens(self):
        self.set_modes(joinMode='REQUEST')
        self.apply_to_course()
        application = CourseApplication.objects.get(course=self.course, applicant=self.student)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.post(f'/api/teacher/courses/applications/{application.pk}/decide/', {'decision': 'REJECTED'}, format='json').status_code, 200)
        self.assertEqual(Enrollment.objects.count(), 0)
        self.client.force_authenticate(self.teacher2)
        self.assertEqual(self.client.post(f'/api/teacher/courses/applications/{application.pk}/decide/', {'decision': 'APPROVED'}, format='json').status_code, 404)
        self.client.force_authenticate(self.student)
        result = self.apply_to_course()
        self.assertEqual(result.status_code, 201)
        application.refresh_from_db()
        self.assertEqual(application.status, 'PENDING')
        self.assertIsNone(application.reviewer_id)
        # A valid access code short-circuits the pending application.
        result = self.client.post('/api/catalog/courses/join-code/', {'code': self.course.access_code}, format='json')
        self.assertEqual(result.status_code, 201)
        application.refresh_from_db()
        self.assertEqual(application.status, 'APPROVED')
        self.assertEqual(Enrollment.objects.get(learner=self.student, course=self.course).access_source, 'CODE')

    def test_replay_of_decision_on_finished_application_cannot_grant_access(self):
        self.set_modes(joinMode='REQUEST')
        self.apply_to_course()
        application = CourseApplication.objects.get(course=self.course, applicant=self.student)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.post(f'/api/teacher/courses/applications/{application.pk}/decide/', {'decision': 'REJECTED'}, format='json').status_code, 200)
        # Replaying APPROVED on the same, already-rejected application must not enroll anyone.
        replay = self.client.post(f'/api/teacher/courses/applications/{application.pk}/decide/', {'decision': 'APPROVED'}, format='json')
        self.assertEqual(replay.status_code, 200)
        self.assertEqual(replay.data['application']['status'], 'REJECTED')
        self.assertEqual(Enrollment.objects.count(), 0)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(self.lesson_base).status_code, 404)

    def test_decision_validation_and_pending_only_scope(self):
        self.set_modes(joinMode='REQUEST')
        self.apply_to_course()
        application = CourseApplication.objects.get(course=self.course, applicant=self.student)
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.post(f'/api/teacher/courses/applications/{application.pk}/decide/', {'decision': 'MAYBE'}, format='json').status_code, 400)
        self.assertEqual(self.client.get('/api/teacher/courses/applications/', {'status': 'BOGUS'}).status_code, 400)
        self.assertEqual(self.client.post(f'/api/teacher/courses/applications/{application.pk}/decide/', {'decision': 'APPROVED'}, format='json').status_code, 200)
        # A finished application is outside the PENDING inbox and cannot be re-decided.
        self.assertEqual(self.client.get('/api/teacher/courses/applications/').data['items'], [])
        self.assertEqual(self.client.get('/api/teacher/courses/applications/', {'status': 'APPROVED'}).data['items'][0]['status'], 'APPROVED')
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get('/api/teacher/courses/applications/').status_code, 403)
