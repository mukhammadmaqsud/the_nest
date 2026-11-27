from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from core.models import Profile
from .models import (
    StudyGroup,
    GroupMembership,
    Assignment,
    Submission,
    GroupLesson,
    GroupHandout,
    GroupTodoDay,
    GroupTodoItem,
    GroupTodoCompletion,
    GroupMessage,
)

User = get_user_model()


class ClassroomTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

        # Teacher A
        self.teacher_a = User.objects.create_user(
            username='teacher_a',
            email='teacher_a@anordesk.uz',
            password='Password123!',
        )
        Profile.objects.create(
            user=self.teacher_a,
            name='Ustoz Alisher',
            nickname='alisher_teacher',
            role=Profile.Role.TEACHER,
        )

        # Teacher B
        self.teacher_b = User.objects.create_user(
            username='teacher_b',
            email='teacher_b@anordesk.uz',
            password='Password123!',
        )
        Profile.objects.create(
            user=self.teacher_b,
            name='Ustoz Bobur',
            nickname='bobur_teacher',
            role=Profile.Role.TEACHER,
        )

        # Student 1
        self.student_1 = User.objects.create_user(
            username='student_1',
            email='student_1@anordesk.uz',
            password='Password123!',
        )
        Profile.objects.create(
            user=self.student_1,
            name='Olim O’quvchi',
            nickname='olim_dev',
            role=Profile.Role.STUDENT,
        )

    def test_teacher_group_crud_and_isolation(self):
        # Teacher A creates a group
        self.client.force_authenticate(user=self.teacher_a)
        res = self.client.post('/api/teacher/groups/', {
            'name': 'Frontend React #1',
            'description': 'React va Next.js kursi guruhi',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        group_id = res.data['id']
        invite_code = res.data['invite_code']
        self.assertTrue(bool(invite_code))
        self.assertEqual(res.data['name'], 'Frontend React #1')

        # Teacher B tries to view Teacher A's group
        self.client.force_authenticate(user=self.teacher_b)
        res_b = self.client.get(f'/api/teacher/groups/{group_id}/')
        self.assertEqual(res_b.status_code, status.HTTP_403_FORBIDDEN)

        # Teacher B tries to edit Teacher A's group
        res_b_edit = self.client.patch(f'/api/teacher/groups/{group_id}/', {'name': 'Hacked'}, format='json')
        self.assertEqual(res_b_edit.status_code, status.HTTP_403_FORBIDDEN)

        # Teacher B's group list should be empty
        res_b_list = self.client.get('/api/teacher/groups/')
        self.assertEqual(len(res_b_list.data), 0)

    def test_soft_delete_preserves_records(self):
        self.client.force_authenticate(user=self.teacher_a)
        res = self.client.post('/api/teacher/groups/', {'name': 'Python Bootcamp'}, format='json')
        group_id = res.data['id']

        # Create assignment
        task_res = self.client.post(f'/api/teacher/groups/{group_id}/tasks/', {
            'title': '1-topshiriq: Sintaksis',
            'instructions': 'Python asoslari',
            'max_score': 100,
        }, format='json')
        task_id = task_res.data['id']

        # Delete assignment (Soft delete)
        del_task = self.client.delete(f'/api/teacher/groups/{group_id}/tasks/{task_id}/')
        self.assertEqual(del_task.status_code, status.HTTP_200_OK)

        # Verify assignment is soft deleted
        self.assertFalse(Assignment.objects.filter(pk=task_id).exists())
        self.assertTrue(Assignment.objects.all_with_deleted().filter(pk=task_id, is_deleted=True).exists())

        # Delete group (Soft delete)
        del_group = self.client.delete(f'/api/teacher/groups/{group_id}/')
        self.assertEqual(del_group.status_code, status.HTTP_200_OK)

        # Verify group is soft deleted
        self.assertFalse(StudyGroup.objects.filter(pk=group_id).exists())
        self.assertTrue(StudyGroup.objects.all_with_deleted().filter(pk=group_id, is_deleted=True).exists())

    def test_student_cannot_access_teacher_endpoints(self):
        self.client.force_authenticate(user=self.student_1)
        res_dash = self.client.get('/api/teacher/dashboard/')
        self.assertEqual(res_dash.status_code, status.HTTP_403_FORBIDDEN)

        res_groups = self.client.get('/api/teacher/groups/')
        self.assertEqual(res_groups.status_code, status.HTTP_403_FORBIDDEN)

    def test_student_join_group_and_teacher_roster(self):
        # Teacher creates group
        group = StudyGroup.objects.create(teacher=self.teacher_a, name='Algoritmlar')

        # Student joins with invite_code
        self.client.force_authenticate(user=self.student_1)
        res = self.client.post('/api/student/groups/join/', {'invite_code': group.invite_code}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['group_id'], group.id)

        # Teacher checks roster
        self.client.force_authenticate(user=self.teacher_a)
        roster = self.client.get(f'/api/teacher/groups/{group.id}/students/')
        self.assertEqual(roster.status_code, status.HTTP_200_OK)
        self.assertEqual(len(roster.data), 1)
        self.assertEqual(roster.data[0]['name'], 'Olim O’quvchi')

        # Teacher removes student
        remove_res = self.client.delete(f'/api/teacher/groups/{group.id}/students/{self.student_1.id}/')
        self.assertEqual(remove_res.status_code, status.HTTP_200_OK)

        # Student is no longer in active roster
        roster_after = self.client.get(f'/api/teacher/groups/{group.id}/students/')
        self.assertEqual(len(roster_after.data), 0)

    def test_assignment_submission_and_grading(self):
        group = StudyGroup.objects.create(teacher=self.teacher_a, name='Mobile Dev')
        GroupMembership.objects.create(group=group, student=self.student_1)

        assignment = Assignment.objects.create(
            group=group,
            teacher=self.teacher_a,
            title='Flutter Widget yaratish',
            instructions='Stateful widget tayyorlang',
            max_score=100,
        )

        # Student submits
        submission = Submission.objects.create(
            assignment=assignment,
            student=self.student_1,
            content='Github havolasi: https://github.com/olim/hw1',
        )
        self.assertEqual(submission.status, Submission.Status.PENDING)

        # Teacher grades submission
        self.client.force_authenticate(user=self.teacher_a)
        subs_list = self.client.get(f'/api/teacher/groups/{group.id}/tasks/{assignment.id}/submissions/')
        self.assertEqual(subs_list.status_code, status.HTTP_200_OK)
        self.assertEqual(len(subs_list.data), 1)

        grade_res = self.client.patch(
            f'/api/teacher/groups/{group.id}/tasks/{assignment.id}/submissions/{submission.id}/grade/',
            {'score': 95, 'feedback': 'A’lo darajada bajarilgan!'},
            format='json',
        )
        self.assertEqual(grade_res.status_code, status.HTTP_200_OK)
        self.assertEqual(grade_res.data['status'], 'GRADED')
        self.assertEqual(grade_res.data['score'], 95)
        self.assertEqual(grade_res.data['feedback'], 'A’lo darajada bajarilgan!')

        # Check group analytics / leaderboard
        analytics_res = self.client.get(f'/api/teacher/groups/{group.id}/analytics/')
        self.assertEqual(analytics_res.status_code, status.HTTP_200_OK)
        leaderboard = analytics_res.data['leaderboard']
        self.assertEqual(len(leaderboard), 1)
        self.assertEqual(leaderboard[0]['total_score'], 95)
        self.assertEqual(leaderboard[0]['tasks_completed'], 1)

    def _make_student(self, username):
        student = User.objects.create_user(
            username=username,
            email=f'{username}@anordesk.uz',
            password='Password123!',
        )
        Profile.objects.create(
            user=student,
            name=f'O`quvchi {username}',
            nickname=username,
            role=Profile.Role.STUDENT,
        )
        return student

    def test_student_group_list_with_own_progress(self):
        student_2 = self._make_student('student_2')
        group_a = StudyGroup.objects.create(teacher=self.teacher_a, name='Guruh A')
        group_b = StudyGroup.objects.create(teacher=self.teacher_b, name='Guruh B')
        GroupMembership.objects.create(group=group_a, student=self.student_1)
        GroupMembership.objects.create(group=group_b, student=student_2)

        Assignment.objects.create(group=group_a, teacher=self.teacher_a, title='Vazifa 1')
        Assignment.objects.create(group=group_a, teacher=self.teacher_a, title='Qoralama', status=Assignment.Status.DRAFT)
        graded_task = Assignment.objects.create(group=group_a, teacher=self.teacher_a, title='Vazifa 2')
        Submission.objects.create(
            assignment=graded_task, student=self.student_1, content='Javob',
            status=Submission.Status.GRADED, score=80,
        )

        self.client.force_authenticate(user=self.student_1)
        res = self.client.get('/api/student/groups/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        item = res.data[0]
        self.assertEqual(item['group_id'], group_a.id)
        self.assertEqual(item['name'], 'Guruh A')
        self.assertEqual(item['teacher_name'], 'Ustoz Alisher')
        self.assertEqual(item['tasks_count'], 2)
        self.assertEqual(item['submitted_count'], 1)
        self.assertEqual(item['graded_count'], 1)
        self.assertEqual(item['average_score'], 80.0)

    def test_student_group_tasks_own_submission_isolation(self):
        student_2 = self._make_student('student_2')
        group = StudyGroup.objects.create(teacher=self.teacher_a, name='Guruh')
        GroupMembership.objects.create(group=group, student=self.student_1)
        GroupMembership.objects.create(group=group, student=student_2)
        task = Assignment.objects.create(group=group, teacher=self.teacher_a, title='Uy vazifa')
        Assignment.objects.create(group=group, teacher=self.teacher_a, title='Yashirin', status=Assignment.Status.DRAFT)
        Submission.objects.create(assignment=task, student=student_2, content='Boshqa o`quvchi ishi')

        self.client.force_authenticate(user=self.student_1)
        res = self.client.get(f'/api/student/groups/{group.id}/tasks/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]['title'], 'Uy vazifa')
        self.assertIsNone(res.data[0]['own_submission'])

        self.client.force_authenticate(user=student_2)
        res = self.client.get(f'/api/student/groups/{group.id}/tasks/')
        self.assertIsNotNone(res.data[0]['own_submission'])
        self.assertEqual(res.data[0]['own_submission']['content'], 'Boshqa o`quvchi ishi')

    def test_student_submission_upsert_and_grade_lock(self):
        group = StudyGroup.objects.create(teacher=self.teacher_a, name='Guruh')
        GroupMembership.objects.create(group=group, student=self.student_1)
        task = Assignment.objects.create(group=group, teacher=self.teacher_a, title='Loyiha', max_score=100)
        url = f'/api/student/groups/{group.id}/tasks/{task.id}/submit/'

        self.client.force_authenticate(user=self.student_1)
        res = self.client.post(url, {'content': 'Birinchi versiya'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'PENDING')
        submission_id = res.data['id']

        res = self.client.post(url, {'content': 'Yangilangan versiya'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['id'], submission_id)
        self.assertEqual(res.data['content'], 'Yangilangan versiya')
        self.assertEqual(Submission.objects.filter(assignment=task, student=self.student_1).count(), 1)

        empty_res = self.client.post(url, {'content': '  ', 'file_url': ''}, format='json')
        self.assertEqual(empty_res.status_code, status.HTTP_400_BAD_REQUEST)
        http_res = self.client.post(url, {'file_url': 'http://example.com/a.pdf'}, format='json')
        self.assertEqual(http_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Teacher grades → resubmission locked
        self.client.force_authenticate(user=self.teacher_a)
        grade_res = self.client.patch(
            f'/api/teacher/groups/{group.id}/tasks/{task.id}/submissions/{submission_id}/grade/',
            {'score': 90}, format='json',
        )
        self.assertEqual(grade_res.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=self.student_1)
        locked_res = self.client.post(url, {'content': 'Qayta urinish'}, format='json')
        self.assertEqual(locked_res.status_code, status.HTTP_409_CONFLICT)

    def test_student_submission_deadline_and_membership_rules(self):
        student_2 = self._make_student('student_2')
        group = StudyGroup.objects.create(teacher=self.teacher_a, name='Guruh')
        GroupMembership.objects.create(group=group, student=self.student_1)
        from datetime import timedelta
        past = Assignment.objects.create(
            group=group, teacher=self.teacher_a, title='Kechikkan',
            deadline=timezone.now() - timedelta(hours=1),
        )
        future = Assignment.objects.create(
            group=group, teacher=self.teacher_a, title='Muddatli',
            deadline=timezone.now() + timedelta(days=1),
        )

        self.client.force_authenticate(user=self.student_1)
        late = self.client.post(f'/api/student/groups/{group.id}/tasks/{past.id}/submit/', {'content': 'x'}, format='json')
        self.assertEqual(late.status_code, status.HTTP_400_BAD_REQUEST)
        ontime = self.client.post(f'/api/student/groups/{group.id}/tasks/{future.id}/submit/', {'content': 'yettim'}, format='json')
        self.assertEqual(ontime.status_code, status.HTTP_201_CREATED)

        # Non-member cannot list tasks or submit
        self.client.force_authenticate(user=student_2)
        forbidden_list = self.client.get(f'/api/student/groups/{group.id}/tasks/')
        self.assertEqual(forbidden_list.status_code, status.HTTP_403_FORBIDDEN)
        forbidden_submit = self.client.post(f'/api/student/groups/{group.id}/tasks/{future.id}/submit/', {'content': 'yo`q'}, format='json')
        self.assertEqual(forbidden_submit.status_code, status.HTTP_403_FORBIDDEN)

    def test_removed_member_and_archived_group_block_submit(self):
        group = StudyGroup.objects.create(teacher=self.teacher_a, name='Guruh')
        membership = GroupMembership.objects.create(group=group, student=self.student_1)
        task = Assignment.objects.create(group=group, teacher=self.teacher_a, title='Vazifa')
        url = f'/api/student/groups/{group.id}/tasks/{task.id}/submit/'

        self.client.force_authenticate(user=self.student_1)
        self.assertEqual(self.client.post(url, {'content': 'ok'}, format='json').status_code, status.HTTP_201_CREATED)

        membership.status = GroupMembership.Status.REMOVED
        membership.save()
        res = self.client.get(f'/api/student/groups/{group.id}/tasks/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        membership.status = GroupMembership.Status.ACTIVE
        membership.save()
        group.status = StudyGroup.Status.ARCHIVED
        group.save()
        res = self.client.post(url, {'content': 'again'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class TeacherDashboardCompletionRateTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.teacher = User.objects.create_user(
            username='dash_teacher', email='dash_teacher@anordesk.uz', password='Password123!',
        )
        Profile.objects.create(user=self.teacher, name='Ustoz', nickname='dash_teacher', role=Profile.Role.TEACHER)
        self.in_group_student = User.objects.create_user(
            username='dash_student_1', email='dash_student_1@anordesk.uz', password='Password123!',
        )
        Profile.objects.create(user=self.in_group_student, name='Talaba 1', nickname='dash_s1', role=Profile.Role.STUDENT)
        self.ghost_student = User.objects.create_user(
            username='dash_student_2', email='dash_student_2@anordesk.uz', password='Password123!',
        )
        Profile.objects.create(user=self.ghost_student, name='Talaba 2', nickname='dash_s2', role=Profile.Role.STUDENT)

    def test_completion_rate_counts_only_published_tasks_of_active_groups_for_active_members(self):
        active_group = StudyGroup.objects.create(teacher=self.teacher, name='Faol guruh')
        archived_group = StudyGroup.objects.create(
            teacher=self.teacher, name='Arxiv guruh', status=StudyGroup.Status.ARCHIVED,
        )
        GroupMembership.objects.create(group=active_group, student=self.in_group_student)
        second_member = User.objects.create_user(
            username='dash_student_3', email='dash_student_3@anordesk.uz', password='Password123!',
        )
        Profile.objects.create(user=second_member, name='Talaba 3', nickname='dash_s3', role=Profile.Role.STUDENT)
        GroupMembership.objects.create(group=active_group, student=second_member)
        active_task = Assignment.objects.create(group=active_group, teacher=self.teacher, title='Vazifa 1')
        archived_task = Assignment.objects.create(
            group=archived_group, teacher=self.teacher, title='Arxiv vazifa',
        )
        Submission.objects.create(assignment=active_task, student=self.in_group_student)
        Submission.objects.create(assignment=archived_task, student=second_member)
        Submission.objects.create(assignment=active_task, student=self.ghost_student)

        self.client.force_authenticate(user=self.teacher)
        res = self.client.get('/api/teacher/dashboard/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        # Expected = 1 published task x 2 active members = 2; in-scope submissions = 1.
        self.assertEqual(res.data['kpis']['avg_completion_rate'], 50.0)

    def test_completion_rate_zero_without_expected_submissions(self):
        StudyGroup.objects.create(teacher=self.teacher, name='Bo‘sh guruh')
        self.client.force_authenticate(user=self.teacher)
        res = self.client.get('/api/teacher/dashboard/')
        self.assertEqual(res.data['kpis']['avg_completion_rate'], 0.0)

class ClassDiscoveryJoinTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        def make(username, role, name):
            user = User.objects.create_user(
                username=username, email=f'{username}@anordesk.uz', password='Password123!',
            )
            Profile.objects.create(user=user, name=name, nickname=username, role=role)
            return user

        self.teacher_a = make('teacher_a', Profile.Role.TEACHER, 'Ustoz Alisher')
        self.teacher_b = make('teacher_b', Profile.Role.TEACHER, 'Ustoz Bobur')
        self.student_1 = make('student_1', Profile.Role.STUDENT, "Olim O'quvchi")

    def create_group(self, teacher, **overrides):
        self.client.force_authenticate(user=teacher)
        payload = {'name': 'Open class', 'description': 'Marketplace uchun ochiq sinf'}
        payload.update(overrides)
        res = self.client.post('/api/teacher/groups/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        return StudyGroup.objects.get(pk=res.data['id'])

    def test_public_class_discovery_and_immediate_join(self):
        group = self.create_group(self.teacher_a, visibility='PUBLIC', join_mode='IMMEDIATE')
        self.create_group(self.teacher_b)  # private, must not surface
        self.client.force_authenticate(user=self.student_1)
        rows = self.client.get('/api/student/classes/').data
        self.assertEqual([r['id'] for r in rows], [group.id])
        self.assertEqual(rows[0]['my_status'], 'NONE')
        self.assertEqual(rows[0]['join_mode'], 'IMMEDIATE')
        res = self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'ACTIVE')
        self.assertTrue(GroupMembership.objects.filter(group=group, student=self.student_1, status='ACTIVE').exists())
        rows = self.client.get('/api/student/classes/').data
        self.assertEqual(rows[0]['my_status'], 'ACTIVE')
        # Idempotent repeat keeps one membership.
        res = self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.assertEqual(res.data['status'], 'ACTIVE')
        self.assertEqual(GroupMembership.objects.filter(group=group, student=self.student_1).count(), 1)

    def test_request_mode_class_waits_for_teacher_decision(self):
        group = self.create_group(self.teacher_a, visibility='PUBLIC', join_mode='REQUEST')
        self.client.force_authenticate(user=self.student_1)
        res = self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'PENDING')
        self.assertEqual(self.client.get('/api/student/groups/').data, [])
        self.client.force_authenticate(user=self.teacher_a)
        inbox = self.client.get('/api/teacher/groups/requests/').data
        self.assertEqual(len(inbox), 1)
        membership_id = inbox[0]['id']
        self.assertEqual(inbox[0]['status'], 'PENDING')
        self.assertEqual((inbox[0]['group_id'], inbox[0]['group_name']), (group.id, 'Open class'))
        res = self.client.post(f'/api/teacher/groups/requests/{membership_id}/decide/', {'decision': 'APPROVE'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], 'ACTIVE')
        self.assertEqual(self.client.get('/api/teacher/groups/requests/').data, [])
        # Double decision is refused because the row left PENDING.
        res = self.client.post(f'/api/teacher/groups/requests/{membership_id}/decide/', {'decision': 'REJECT'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(user=self.student_1)
        self.assertEqual(self.client.get('/api/student/groups/').data[0]['group_id'], group.id)

    def test_rejection_and_removed_membership_requeue_as_pending(self):
        group = self.create_group(self.teacher_a, visibility='PUBLIC', join_mode='REQUEST')
        self.client.force_authenticate(user=self.student_1)
        self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.client.force_authenticate(user=self.teacher_a)
        membership = GroupMembership.objects.get(group=group, student=self.student_1)
        res = self.client.post(f'/api/teacher/groups/requests/{membership.id}/decide/', {'decision': 'REJECT'}, format='json')
        self.assertEqual(res.data['status'], 'REJECTED')
        self.client.force_authenticate(user=self.student_1)
        res = self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'PENDING')
        # Even an IMMEDIATE class re-adds a removed learner only as PENDING.
        StudyGroup.objects.filter(pk=group.pk).update(join_mode='IMMEDIATE')
        self.client.force_authenticate(user=self.teacher_a)
        membership.refresh_from_db()
        self.client.post(f'/api/teacher/groups/requests/{membership.id}/decide/', {'decision': 'APPROVE'}, format='json')
        self.client.force_authenticate(user=self.teacher_a)
        res = self.client.delete(f'/api/teacher/groups/{group.id}/students/{self.student_1.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.client.force_authenticate(user=self.student_1)
        res = self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.assertEqual(res.data['status'], 'PENDING')

    def test_private_and_archived_classes_reject_discovery_and_requests(self):
        private_group = self.create_group(self.teacher_a)  # defaults PRIVATE
        self.client.force_authenticate(user=self.student_1)
        self.assertEqual(self.client.get('/api/student/classes/').data, [])
        res = self.client.post(f'/api/student/classes/{private_group.id}/request/', {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        StudyGroup.objects.filter(pk=private_group.pk).update(visibility='PUBLIC', status=StudyGroup.Status.ARCHIVED)
        res = self.client.post(f'/api/student/classes/{private_group.id}/request/', {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.get('/api/student/classes/').data, [])

    def test_own_and_foreign_teacher_accounts_do_not_join_classes(self):
        group = self.create_group(self.teacher_a, visibility='PUBLIC')
        self.client.force_authenticate(user=self.teacher_a)
        res = self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        # Only the owning teacher sees the requests inbox for this group.
        self.client.force_authenticate(user=self.student_1)
        self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.client.force_authenticate(user=self.teacher_b)
        self.assertEqual(self.client.get('/api/teacher/groups/requests/').data, [])
        self.assertEqual(self.client.get('/api/student/classes/').data[0]['teacher_name'], 'Ustoz Alisher')

    def test_removed_student_cannot_rejoin_with_invite_code(self):
        group = self.create_group(self.teacher_a, visibility='PUBLIC', join_mode='IMMEDIATE')
        self.client.force_authenticate(user=self.student_1)
        res = self.client.post('/api/student/groups/join/', {'invite_code': group.invite_code}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.client.force_authenticate(user=self.teacher_a)
        res = self.client.delete(f'/api/teacher/groups/{group.id}/students/{self.student_1.id}/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        # The kicked student still knows the invite code, so the join endpoint must refuse them.
        self.client.force_authenticate(user=self.student_1)
        res = self.client.post('/api/student/groups/join/', {'invite_code': group.invite_code}, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertFalse(GroupMembership.objects.filter(
            group=group, student=self.student_1, status=GroupMembership.Status.ACTIVE,
        ).exists())
        # The public-class request path still re-queues them as PENDING for the teacher.
        res = self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['status'], 'PENDING')

    def test_decision_requires_pending_state_and_own_group(self):
        group = self.create_group(self.teacher_a, visibility='PUBLIC', join_mode='REQUEST')
        self.client.force_authenticate(user=self.student_1)
        self.client.post(f'/api/student/classes/{group.id}/request/', {}, format='json')
        membership = GroupMembership.objects.get(group=group, student=self.student_1)
        self.client.force_authenticate(user=self.teacher_b)
        res = self.client.post(f'/api/teacher/groups/requests/{membership.id}/decide/', {'decision': 'APPROVE'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(user=self.student_1)
        res = self.client.post(f'/api/teacher/groups/requests/{membership.id}/decide/', {'decision': 'APPROVE'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=self.teacher_a)
        res = self.client.post(f'/api/teacher/groups/requests/{membership.id}/decide/', {'decision': 'MAYBE'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)


class ClassContentTests(TestCase):
    """Lessons, handouts, daily to-dos and class chat share one membership gate."""

    def setUp(self):
        self.client = APIClient()

        def make(username, role, name):
            user = User.objects.create_user(
                username=username, email=f'{username}@anordesk.uz', password='Password123!',
            )
            Profile.objects.create(user=user, name=name, nickname=username, role=role)
            return user

        self.teacher = make('teacher_c', Profile.Role.TEACHER, 'Ustoz Dilnoza')
        self.other_teacher = make('teacher_d', Profile.Role.TEACHER, 'Ustoz Sardor')
        self.student = make('student_c', Profile.Role.STUDENT, 'Zilola')
        self.outsider = make('student_d', Profile.Role.STUDENT, 'Jasur')
        self.group = StudyGroup.objects.create(teacher=self.teacher, name='IELTS kechki', invite_code='IELTS123')
        GroupMembership.objects.create(group=self.group, student=self.student, status=GroupMembership.Status.ACTIVE)
        self.base = f'/api/teacher/groups/{self.group.id}'
        self.sbase = f'/api/student/groups/{self.group.id}'

    def test_lessons_are_draft_then_visible(self):
        self.client.force_authenticate(user=self.teacher)
        res = self.client.post(f'{self.base}/lessons/', {
            'title': '1-dars: Present Perfect',
            'content': 'Qoida va misollar',
            'status': 'DRAFT',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        lesson_id = res.data['id']
        self.assertEqual(res.data['position'], 1)
        self.client.force_authenticate(user=self.student)
        self.assertEqual(self.client.get(f'{self.sbase}/lessons/').data, [])
        self.client.force_authenticate(user=self.teacher)
        res = self.client.patch(f'{self.base}/lessons/{lesson_id}/', {'status': 'PUBLISHED'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.client.force_authenticate(user=self.student)
        rows = self.client.get(f'{self.sbase}/lessons/').data
        self.assertEqual([row['id'] for row in rows], [lesson_id])
        self.assertEqual(rows[0]['content'], 'Qoida va misollar')
        # Non-members and foreign teachers cannot read the feed.
        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(self.client.get(f'{self.sbase}/lessons/').status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=self.other_teacher)
        self.assertEqual(self.client.get(f'{self.base}/lessons/').status_code, status.HTTP_403_FORBIDDEN)

    def test_lesson_requires_text_or_video_and_https_video(self):
        self.client.force_authenticate(user=self.teacher)
        res = self.client.post(f'{self.base}/lessons/', {"title": "Bo'sh dars"}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        res = self.client.post(f'{self.base}/lessons/', {
            'title': 'Video', 'video_url': 'http://example.com/v.mp4',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        res = self.client.post(f'{self.base}/lessons/', {
            'title': 'Video', 'video_url': 'https://example.com/v.mp4',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

    def test_handouts_flow_to_members_only(self):
        self.client.force_authenticate(user=self.teacher)
        res = self.client.post(f'{self.base}/handouts/', {
            "title": "Lug'at 500 so'z",
            "description": "Har kuni 10 so'z",
            'file_url': 'https://files.example.com/vocab.pdf',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        res = self.client.post(f'{self.base}/handouts/', {'title': 'Havolasiz'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.client.force_authenticate(user=self.student)
        rows = self.client.get(f'{self.sbase}/handouts/').data
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['file_url'], 'https://files.example.com/vocab.pdf')

    def test_todo_day_items_completion_and_patch_preserves_done(self):
        self.client.force_authenticate(user=self.teacher)
        res = self.client.post(f'{self.base}/todo-days/', {
            'day': '2026-11-27',
            'title': 'Bugungi reja',
            'items': [
                {"text": "10 ta yangi so'z yodlash", "points": 2},
                {'text': 'Insho yozish', 'points': 3},
            ],
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        day_id = res.data['id']
        self.assertEqual(res.data['points_total'], 5)
        items = res.data['items']
        self.assertEqual([item['text'] for item in items], ['10 ta yangi so\'z yodlash', 'Insho yozish'])
        # One board per date.
        res = self.client.post(f'{self.base}/todo-days/', {
            'day': '2026-11-27', 'items': [{'text': 'Takror'}],
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res.data['code'], 'todo_day_exists')

        self.client.force_authenticate(user=self.student)
        rows = self.client.get(f'{self.sbase}/todo-days/').data
        self.assertEqual(rows[0]['points_earned'], 0)
        self.assertEqual([item['completed'] for item in rows[0]['items']], [False, False])
        first_item_id = rows[0]['items'][0]['id']
        res = self.client.post(f'{self.sbase}/todo-items/{first_item_id}/toggle/', {'completed': True}, format='json')
        self.assertEqual(res.data['completed'], True)
        rows = self.client.get(f'{self.sbase}/todo-days/').data
        self.assertEqual(rows[0]['points_earned'], 2)
        # Toggle back and forth keeps exactly one completion row.
        self.client.post(f'{self.sbase}/todo-items/{first_item_id}/toggle/', {'completed': False}, format='json')
        self.client.post(f'{self.sbase}/todo-items/{first_item_id}/toggle/', {'completed': True}, format='json')
        self.assertEqual(GroupTodoCompletion.objects.filter(item_id=first_item_id).count(), 1)
        # Outsiders cannot tick or read.
        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(self.client.get(f'{self.sbase}/todo-days/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(f'{self.sbase}/todo-items/{first_item_id}/toggle/', {}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Teacher patch keeps items by id, so the student's tick survives.
        self.client.force_authenticate(user=self.teacher)
        second_item_id = items[1]['id']
        res = self.client.patch(f'{self.base}/todo-days/{day_id}/', {
            'title': 'Bugungi reja (yangilandi)',
            'items': [
                {"id": first_item_id, "text": "10 ta yangi so'z yodlash", "points": 2},
                {"id": second_item_id, "text": "Insho yozish", "points": 4},
            ],
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['points_total'], 6)
        completed_counts = {item['id']: item['completed_count'] for item in res.data['items']}
        self.assertEqual(completed_counts[first_item_id], 1)
        self.assertTrue(GroupTodoItem.objects.filter(pk=second_item_id).exists())

    def test_class_chat_membership_and_roles(self):
        self.client.force_authenticate(user=self.student)
        res = self.client.post(f'{self.sbase}/chat/', {'body': 'Assalomu alaykum!'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['sender_role'], 'student')
        self.assertEqual(res.data['sender_name'], 'Zilola')
        self.client.force_authenticate(user=self.teacher)
        res = self.client.post(f'{self.base}/chat/', {'body': 'Va alaykum assalom, bugun dars 18:00 da.'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['sender_role'], 'teacher')
        rows = self.client.get(f'{self.base}/chat/').data
        self.assertEqual([row['body'] for row in rows], [
            'Assalomu alaykum!',
            'Va alaykum assalom, bugun dars 18:00 da.',
        ])
        last_id = rows[-1]['id']
        self.client.force_authenticate(user=self.student)
        self.assertEqual(self.client.get(f'{self.sbase}/chat/?after={last_id}').data, [])
        res = self.client.post(f'{self.sbase}/chat/', {'body': '   '}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.client.force_authenticate(user=self.outsider)
        self.assertEqual(self.client.get(f'{self.sbase}/chat/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(f'{self.sbase}/chat/', {"body": "Men a'zo emasman"}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_class_discovery_searches_names_and_exact_codes(self):
        public_group = StudyGroup.objects.create(
            teacher=self.teacher, name='English Speaking Club', invite_code='SPEAK123',
            visibility=StudyGroup.Visibility.PUBLIC,
        )
        private_group = StudyGroup.objects.create(
            teacher=self.teacher, name='Yopiq IELTS', invite_code='IELTS999',
        )
        self.client.force_authenticate(user=self.student)
        GroupLesson.objects.create(group=public_group, title='Chiqqan dars', status=GroupLesson.Status.PUBLISHED)
        GroupLesson.objects.create(group=public_group, title='Qoralama dars', status=GroupLesson.Status.DRAFT)
        rows = self.client.get('/api/student/classes/?q=english').data
        self.assertEqual([row['id'] for row in rows], [public_group.id])
        self.assertEqual(rows[0]['lessons_count'], 1)
        # A private class never surfaces by name; only its exact code unlocks it.
        self.assertEqual(self.client.get('/api/student/classes/?q=yopiq').data, [])
        rows = self.client.get('/api/student/classes/?q=IELTS999').data
        self.assertEqual([row['id'] for row in rows], [private_group.id])
        rows = self.client.get('/api/student/classes/?q=ieltS999').data
        self.assertEqual([row['id'] for row in rows], [private_group.id])
        self.assertEqual(rows[0]['visibility'], 'PRIVATE')
        self.assertNotIn('invite_code', rows[0])
        # Partial code and own classes never surface.
        self.assertEqual(self.client.get('/api/student/classes/?q=IELTS99').data, [])
        self.client.force_authenticate(user=self.teacher)
        self.assertEqual(self.client.get('/api/student/classes/?q=IELTS999').data, [])
