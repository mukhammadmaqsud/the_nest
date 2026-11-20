from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from core.models import Profile
from .models import StudyGroup, GroupMembership, Assignment, Submission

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
