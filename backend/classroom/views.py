import re

from django.db import transaction
from django.db.models import Count, Q, Avg, Sum, F, Prefetch, Exists, OuterRef
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.request_limits import SharedUserThrottle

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
from .permissions import IsTeacher, IsGroupOwner
from .serializers import (
    StudyGroupSerializer,
    GroupMembershipSerializer,
    AssignmentSerializer,
    SubmissionSerializer,
    GradeSubmissionSerializer,
    JoinGroupSerializer,
    StudentGroupSerializer,
    StudentAssignmentSerializer,
    StudentSubmissionBriefSerializer,
    SubmissionCreateSerializer,
    GroupLessonSerializer,
    StudentLessonSerializer,
    GroupHandoutSerializer,
    TeacherTodoDaySerializer,
    TodoDayWriteSerializer,
    StudentTodoDaySerializer,
    GroupMessageSerializer,
    MessageCreateSerializer,
)


class ClassroomWriteThrottle(SharedUserThrottle):
    """Join/decide mutations are cheap but must not be enumerable at line speed."""

    rate = '240/hour'
    scope = 'classroom_write'


class TeacherDashboardView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request):
        user = request.user
        groups = StudyGroup.objects.filter(teacher=user)
        active_groups_count = groups.filter(status=StudyGroup.Status.ACTIVE).count()

        # Unique active students across all teacher's active groups
        active_students_count = (
            GroupMembership.objects.filter(
                group__teacher=user,
                group__status=StudyGroup.Status.ACTIVE,
                group__is_deleted=False,
                status=GroupMembership.Status.ACTIVE,
                is_deleted=False,
            )
            .values('student_id')
            .distinct()
            .count()
        )

        # Pending submissions count
        pending_submissions_count = Submission.objects.filter(
            assignment__group__teacher=user,
            assignment__is_deleted=False,
            status=Submission.Status.PENDING,
            is_deleted=False,
        ).count()

        # Average completion rate: numerator and denominator share one scope
        # (published assignments x active members, within active groups only).
        expected_submissions = sum(
            group.assignment_count * group.member_count
            for group in StudyGroup.objects.filter(
                teacher=user,
                status=StudyGroup.Status.ACTIVE,
            ).annotate(
                assignment_count=Count(
                    'assignments',
                    distinct=True,
                    filter=Q(
                        assignments__status=Assignment.Status.PUBLISHED,
                        assignments__is_deleted=False,
                    ),
                ),
                member_count=Count(
                    'memberships',
                    distinct=True,
                    filter=Q(
                        memberships__status=GroupMembership.Status.ACTIVE,
                        memberships__is_deleted=False,
                    ),
                ),
            )
        )
        active_membership = GroupMembership.objects.filter(
            group=OuterRef('assignment__group'),
            student=OuterRef('student'),
            status=GroupMembership.Status.ACTIVE,
            is_deleted=False,
        )
        actual_submissions = (
            Submission.objects.filter(
                assignment__group__teacher=user,
                assignment__group__status=StudyGroup.Status.ACTIVE,
                assignment__group__is_deleted=False,
                assignment__status=Assignment.Status.PUBLISHED,
                assignment__is_deleted=False,
                is_deleted=False,
            )
            .annotate(has_membership=Exists(active_membership))
            .filter(has_membership=True)
            .count()
        )

        avg_completion_rate = (
            round((actual_submissions / expected_submissions) * 100, 1)
            if expected_submissions > 0
            else 0.0
        )
        if avg_completion_rate > 100.0:
            avg_completion_rate = 100.0

        # Recent activities (recent submissions & student joins)
        recent_submissions = (
            Submission.objects.filter(
                assignment__group__teacher=user,
                assignment__is_deleted=False,
                is_deleted=False,
            )
            .select_related('student__profile', 'assignment')
            .order_by('-submitted_at')[:6]
        )

        recent_joins = (
            GroupMembership.objects.filter(
                group__teacher=user,
                group__is_deleted=False,
                is_deleted=False,
            )
            .select_related('student__profile', 'group')
            .order_by('-joined_at')[:6]
        )

        activities = []
        for s in recent_submissions:
            student_name = getattr(s.student.profile, 'name', s.student.email) if hasattr(s.student, 'profile') else s.student.email
            activities.append({
                'id': f'sub-{s.id}',
                'type': 'submission',
                'title': f"{student_name} vazifa topshirdi",
                'subtitle': s.assignment.title,
                'status': s.status,
                'timestamp': s.submitted_at,
            })

        for j in recent_joins:
            student_name = getattr(j.student.profile, 'name', j.student.email) if hasattr(j.student, 'profile') else j.student.email
            activities.append({
                'id': f'join-{j.id}',
                'type': 'join',
                'title': f"{student_name} guruhga a’zo bo‘ldi",
                'subtitle': j.group.name,
                'status': 'ACTIVE',
                'timestamp': j.joined_at,
            })

        activities.sort(key=lambda x: x['timestamp'], reverse=True)

        return Response({
            'kpis': {
                'total_students': active_students_count,
                'active_groups': active_groups_count,
                'pending_submissions': pending_submissions_count,
                'avg_completion_rate': avg_completion_rate,
            },
            'recent_activity': activities[:8],
        })


class TeacherGroupListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get_queryset(self):
        user = self.request.user
        return (
            StudyGroup.objects.filter(teacher=user)
            .annotate(
                students_count=Count(
                    'memberships',
                    filter=Q(memberships__status=GroupMembership.Status.ACTIVE, memberships__is_deleted=False),
                    distinct=True,
                ),
                tasks_count=Count(
                    'assignments',
                    filter=Q(assignments__is_deleted=False),
                    distinct=True,
                ),
            )
            .select_related('teacher__profile')
            .order_by('-created_at')
        )

    def get(self, request):
        groups = self.get_queryset()
        serializer = StudyGroupSerializer(groups, many=True)
        return Response(serializer.data)

    def post(self, request):
        serializer = StudyGroupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        group = serializer.save(teacher=request.user)
        # Re-fetch with annotations for consistent serializer output
        annotated_group = self.get_queryset().get(pk=group.pk)
        return Response(StudyGroupSerializer(annotated_group).data, status=status.HTTP_201_CREATED)


class TeacherGroupDetailView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher, IsGroupOwner]

    def get_object(self, pk):
        group = get_object_or_404(
            StudyGroup.objects.annotate(
                students_count=Count(
                    'memberships',
                    filter=Q(memberships__status=GroupMembership.Status.ACTIVE, memberships__is_deleted=False),
                    distinct=True,
                ),
                tasks_count=Count(
                    'assignments',
                    filter=Q(assignments__is_deleted=False),
                    distinct=True,
                ),
            ).select_related('teacher__profile'),
            pk=pk,
        )
        self.check_object_permissions(self.request, group)
        return group

    def get(self, request, pk):
        group = self.get_object(pk)
        return Response(StudyGroupSerializer(group).data)

    def patch(self, request, pk):
        group = self.get_object(pk)
        serializer = StudyGroupSerializer(group, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        # Soft delete: never hard delete
        group = self.get_object(pk)
        group.status = StudyGroup.Status.ARCHIVED
        group.delete()  # SoftDeleteModel sets is_deleted=True, deleted_at=now
        return Response({'detail': "Guruh muvaffaqiyatli arxivlandi (o'chirildi)."}, status=status.HTTP_200_OK)


class TeacherGroupStudentsView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request, group_id):
        group = get_object_or_404(StudyGroup, pk=group_id)
        if group.teacher_id != request.user.pk and not request.user.is_staff:
            raise PermissionDenied("Sizda ushbu guruh o'quvchilarini ko'rish huquqi yo'q.")

        memberships = (
            GroupMembership.objects.filter(
                group=group,
                status=GroupMembership.Status.ACTIVE,
                is_deleted=False,
            )
            .select_related('student__profile')
            .annotate(
                completed_tasks=Count(
                    'student__classroom_submissions',
                    filter=Q(
                        student__classroom_submissions__assignment__group=group,
                        student__classroom_submissions__status=Submission.Status.GRADED,
                        student__classroom_submissions__is_deleted=False,
                    ),
                    distinct=True,
                ),
                average_score=Avg(
                    'student__classroom_submissions__score',
                    filter=Q(
                        student__classroom_submissions__assignment__group=group,
                        student__classroom_submissions__status=Submission.Status.GRADED,
                        student__classroom_submissions__is_deleted=False,
                    ),
                ),
            )
            .order_by('-joined_at')
        )
        serializer = GroupMembershipSerializer(memberships, many=True)
        return Response(serializer.data)


class TeacherGroupStudentRemoveView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def delete(self, request, group_id, student_id):
        group = get_object_or_404(StudyGroup, pk=group_id)
        if group.teacher_id != request.user.pk and not request.user.is_staff:
            raise PermissionDenied("Sizda ushbu guruhdan o'quvchini chiqarish huquqi yo'q.")

        membership = get_object_or_404(GroupMembership, group=group, student_id=student_id)
        # Soft remove; delete() alone only writes is_deleted/deleted_at, so persist the status first.
        membership.status = GroupMembership.Status.REMOVED
        membership.save(update_fields=['status'])
        membership.delete()
        return Response({'detail': "O'quvchi guruhdan chiqarildi."}, status=status.HTTP_200_OK)


class TeacherTaskListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get_group(self, group_id):
        group = get_object_or_404(StudyGroup, pk=group_id)
        if group.teacher_id != self.request.user.pk and not self.request.user.is_staff:
            raise PermissionDenied("Sizda ushbu guruh vazifalariga kirish huquqi yo'q.")
        return group

    def get(self, request, group_id):
        group = self.get_group(group_id)
        assignments = (
            Assignment.objects.filter(group=group)
            .annotate(
                submissions_count=Count(
                    'submissions',
                    filter=Q(submissions__is_deleted=False),
                    distinct=True,
                ),
                pending_submissions_count=Count(
                    'submissions',
                    filter=Q(submissions__status=Submission.Status.PENDING, submissions__is_deleted=False),
                    distinct=True,
                ),
            )
            .select_related('group')
            .order_by('-created_at')
        )
        serializer = AssignmentSerializer(assignments, many=True)
        return Response(serializer.data)

    def post(self, request, group_id):
        group = self.get_group(group_id)
        serializer = AssignmentSerializer(data={**request.data, 'group': group.id})
        serializer.is_valid(raise_exception=True)
        assignment = serializer.save(teacher=request.user, group=group)
        return Response(AssignmentSerializer(assignment).data, status=status.HTTP_201_CREATED)


class TeacherTaskDetailView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher, IsGroupOwner]

    def get_object(self, group_id, pk):
        assignment = get_object_or_404(
            Assignment.objects.annotate(
                submissions_count=Count('submissions', filter=Q(submissions__is_deleted=False), distinct=True),
                pending_submissions_count=Count(
                    'submissions',
                    filter=Q(submissions__status=Submission.Status.PENDING, submissions__is_deleted=False),
                    distinct=True,
                ),
            ).select_related('group'),
            pk=pk,
            group_id=group_id,
        )
        self.check_object_permissions(self.request, assignment)
        return assignment

    def get(self, request, group_id, pk):
        assignment = self.get_object(group_id, pk)
        return Response(AssignmentSerializer(assignment).data)

    def patch(self, request, group_id, pk):
        assignment = self.get_object(group_id, pk)
        serializer = AssignmentSerializer(assignment, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, group_id, pk):
        # Soft delete: never hard delete
        assignment = self.get_object(group_id, pk)
        assignment.status = Assignment.Status.ARCHIVED
        assignment.delete()
        return Response({'detail': "Vazifa muvaffaqiyatli arxivlandi (o'chirildi)."}, status=status.HTTP_200_OK)


class TeacherTaskSubmissionsView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request, group_id, task_id):
        assignment = get_object_or_404(Assignment.objects.select_related('group'), pk=task_id, group_id=group_id)
        if assignment.group.teacher_id != request.user.pk and not request.user.is_staff:
            raise PermissionDenied("Sizda ushbu topshiriqlarni ko'rish huquqi yo'q.")

        submissions = (
            Submission.objects.filter(assignment=assignment)
            .select_related('student__profile', 'assignment')
            .order_by('-submitted_at')
        )
        serializer = SubmissionSerializer(submissions, many=True)
        return Response(serializer.data)


class TeacherSubmissionGradeView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def patch(self, request, group_id, task_id, submission_id):
        submission = get_object_or_404(
            Submission.objects.select_related('assignment__group'),
            pk=submission_id,
            assignment_id=task_id,
            assignment__group_id=group_id,
        )
        if submission.assignment.group.teacher_id != request.user.pk and not request.user.is_staff:
            raise PermissionDenied("Sizda ushbu topshiriqni baholash huquqi yo'q.")

        serializer = GradeSubmissionSerializer(data=request.data, context={'submission': submission})
        serializer.is_valid(raise_exception=True)

        submission.score = serializer.validated_data['score']
        submission.feedback = serializer.validated_data.get('feedback', '')
        submission.status = Submission.Status.GRADED
        submission.graded_at = timezone.now()
        submission.save(update_fields=['score', 'feedback', 'status', 'graded_at'])

        return Response(SubmissionSerializer(submission).data)


class TeacherGroupAnalyticsView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request, group_id):
        group = get_object_or_404(StudyGroup, pk=group_id)
        if group.teacher_id != request.user.pk and not request.user.is_staff:
            raise PermissionDenied("Sizda ushbu guruh hisobotiga kirish huquqi yo'q.")

        # Total published tasks in group
        published_tasks = Assignment.objects.filter(
            group=group,
            status=Assignment.Status.PUBLISHED,
            is_deleted=False,
        )
        total_tasks_count = published_tasks.count()
        max_possible_score = published_tasks.aggregate(total=Sum('max_score'))['total'] or 0

        # All active students in group
        memberships = (
            GroupMembership.objects.filter(
                group=group,
                status=GroupMembership.Status.ACTIVE,
                is_deleted=False,
            )
            .select_related('student__profile')
            .order_by('student__profile__name')
        )

        leaderboard = []
        for mem in memberships:
            student = mem.student
            profile = getattr(student, 'profile', None)

            submissions = Submission.objects.filter(
                assignment__group=group,
                student=student,
                is_deleted=False,
            )
            completed_count = submissions.filter(status=Submission.Status.GRADED).count()
            earned_score = submissions.filter(status=Submission.Status.GRADED).aggregate(s=Sum('score'))['s'] or 0

            completion_percentage = (
                round((completed_count / total_tasks_count) * 100, 1) if total_tasks_count > 0 else 0.0
            )

            avatar_url = None
            if profile and profile.avatar and getattr(profile.avatar, 'name', None):
                try:
                    avatar_url = profile.avatar.url
                except ValueError:
                    avatar_url = None

            leaderboard.append({
                'student_id': student.id,
                'name': profile.name if profile else student.email,
                'nickname': profile.nickname if profile else '',
                'avatar': avatar_url,
                'tasks_completed': completed_count,
                'total_tasks': total_tasks_count,
                'total_score': earned_score,
                'max_possible_score': max_possible_score,
                'completion_percentage': completion_percentage,
                'joined_at': mem.joined_at,
            })

        # Sort leaderboard by total_score desc, then completion_percentage desc
        leaderboard.sort(key=lambda x: (x['total_score'], x['completion_percentage']), reverse=True)

        return Response({
            'group_id': group.id,
            'group_name': group.name,
            'total_students': len(leaderboard),
            'total_tasks': total_tasks_count,
            'max_possible_score': max_possible_score,
            'leaderboard': leaderboard,
        })


class StudentGroupJoinView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ClassroomWriteThrottle]

    def post(self, request):
        serializer = JoinGroupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        code = serializer.validated_data['invite_code']

        group = get_object_or_404(StudyGroup, invite_code=code, status=StudyGroup.Status.ACTIVE)

        # Disallow teacher joining their own group as student
        if group.teacher_id == request.user.pk:
            raise ValidationError("O'qituvchi o'z guruhiga o'quvchi sifatida a'zo bo'la olmaydi.")

        prior = GroupMembership.objects.all_with_deleted().filter(
            group=group, student=request.user,
        ).first()
        if prior and prior.status == GroupMembership.Status.REMOVED:
            # Kicked students keep the invite code, so a removal must not be self-reversible.
            raise PermissionDenied("Bu sinfdan chetlashtirilgansiz. Qayta qo'shishni faqat ustoz hal qiladi.")

        membership, created = GroupMembership.objects.all_with_deleted().get_or_create(
            group=group,
            student=request.user,
            defaults={'status': GroupMembership.Status.ACTIVE},
        )
        if not created and (membership.is_deleted or membership.status != GroupMembership.Status.ACTIVE):
            membership.is_deleted = False
            membership.status = GroupMembership.Status.ACTIVE
            membership.save(update_fields=['is_deleted', 'status'])

        return Response({
            'detail': f"{group.name} guruhiga muvaffaqiyatli qo'shildingiz!",
            'group_id': group.id,
            'group_name': group.name,
            'teacher_name': getattr(group.teacher.profile, 'name', group.teacher.email),
        }, status=status.HTTP_200_OK if not created else status.HTTP_201_CREATED)


def _require_active_membership(user, group_id):
    group = get_object_or_404(StudyGroup, pk=group_id, is_deleted=False)
    membership = GroupMembership.objects.filter(
        group=group,
        student=user,
        status=GroupMembership.Status.ACTIVE,
    ).first()
    if membership is None:
        raise PermissionDenied("Siz ushbu guruhning faol a’zosi emassiz.")
    return group, membership


class StudentGroupListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        memberships = (
            GroupMembership.objects.filter(
                student=user,
                status=GroupMembership.Status.ACTIVE,
                group__status=StudyGroup.Status.ACTIVE,
                group__is_deleted=False,
            )
            .select_related('group', 'group__teacher__profile')
            .annotate(
                tasks_count=Count(
                    'group__assignments',
                    filter=Q(
                        group__assignments__status=Assignment.Status.PUBLISHED,
                        group__assignments__is_deleted=False,
                    ),
                    distinct=True,
                ),
                submitted_count=Count(
                    'group__assignments__submissions',
                    filter=Q(
                        group__assignments__submissions__student=user,
                        group__assignments__submissions__is_deleted=False,
                    ),
                    distinct=True,
                ),
                graded_count=Count(
                    'group__assignments__submissions',
                    filter=Q(
                        group__assignments__submissions__student=user,
                        group__assignments__submissions__status=Submission.Status.GRADED,
                        group__assignments__submissions__is_deleted=False,
                    ),
                    distinct=True,
                ),
                average_score=Avg(
                    'group__assignments__submissions__score',
                    filter=Q(
                        group__assignments__submissions__student=user,
                        group__assignments__submissions__status=Submission.Status.GRADED,
                        group__assignments__submissions__is_deleted=False,
                    ),
                ),
            )
            .order_by('-joined_at')
        )
        serializer = StudentGroupSerializer(memberships, many=True)
        return Response(serializer.data)


class StudentGroupTaskListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        group, _ = _require_active_membership(request.user, group_id)
        assignments = (
            Assignment.objects.filter(group=group, status=Assignment.Status.PUBLISHED)
            .prefetch_related(
                Prefetch(
                    'submissions',
                    queryset=Submission.objects.filter(
                        student=request.user,
                    ).order_by('-submitted_at'),
                    to_attr='own_submissions',
                ),
            )
            .order_by(F('deadline').asc(nulls_last=True), '-created_at')
        )
        serializer = StudentAssignmentSerializer(assignments, many=True)
        return Response(serializer.data)


class StudentTaskSubmitView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, group_id, task_id):
        user = request.user
        group, _ = _require_active_membership(user, group_id)
        if group.status != StudyGroup.Status.ACTIVE:
            raise ValidationError("Guruh faol emas, ish topshirib bo'lmaydi.")
        assignment = get_object_or_404(
            Assignment,
            pk=task_id,
            group=group,
            status=Assignment.Status.PUBLISHED,
            is_deleted=False,
        )
        if assignment.deadline and timezone.now() > assignment.deadline:
            raise ValidationError("Vazifa muddati o'tib bo'lgan.")

        serializer = SubmissionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        content = serializer.validated_data['content']
        file_url = serializer.validated_data['file_url']

        submission = Submission.objects.filter(assignment=assignment, student=user).first()
        created = submission is None
        if created:
            submission = Submission.objects.create(
                assignment=assignment,
                student=user,
                content=content,
                file_url=file_url,
                status=Submission.Status.PENDING,
            )
        else:
            if submission.status == Submission.Status.GRADED:
                return Response(
                    {'detail': "Ishingiz allaqachon baholangan. Qayta topshirish uchun ustozingiz bilan bog'laning."},
                    status=status.HTTP_409_CONFLICT,
                )
            submission.content = content
            submission.file_url = file_url
            submission.status = Submission.Status.PENDING
            submission.graded_at = None
            submission.submitted_at = timezone.now()
            submission.save(update_fields=['content', 'file_url', 'status', 'graded_at', 'submitted_at'])

        return Response(
            StudentSubmissionBriefSerializer(submission).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class StudentClassDiscoveryView(APIView):
    """Class discovery: public classes by name, private ones only by exact invite code."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        query = request.query_params.get('q', '').strip()
        if len(query) > 100:
            raise ValidationError("Qidiruv 100 belgidan oshmasligi kerak.")
        base = (
            StudyGroup.objects.filter(
                status=StudyGroup.Status.ACTIVE,
                is_deleted=False,
            )
            .exclude(teacher=request.user)
            .select_related('teacher__profile')
            .annotate(
                students_count=Count(
                    'memberships',
                    filter=Q(
                        memberships__status=GroupMembership.Status.ACTIVE,
                        memberships__is_deleted=False,
                    ),
                    distinct=True,
                ),
                tasks_count=Count(
                    'assignments',
                    filter=Q(
                        assignments__status=Assignment.Status.PUBLISHED,
                        assignments__is_deleted=False,
                    ),
                    distinct=True,
                ),
                lessons_count=Count(
                    'lessons',
                    filter=Q(
                        lessons__status=GroupLesson.Status.PUBLISHED,
                        lessons__is_deleted=False,
                    ),
                    distinct=True,
                ),
            )
        )
        public_rows = base.filter(visibility=StudyGroup.Visibility.PUBLIC)
        if query:
            public_rows = public_rows.filter(
                Q(name__icontains=query) | Q(description__icontains=query)
            )
        rows = list(public_rows.order_by('-created_at')[:100])
        if query and re.fullmatch(r'[A-Za-z0-9]{4,16}', query):
            # Exact code surfaces a private class without ever listing it in open search.
            code_row = base.filter(visibility=StudyGroup.Visibility.PRIVATE, invite_code=query.upper()).first()
            if code_row is not None and all(g.pk != code_row.pk for g in rows):
                rows.insert(0, code_row)
        mine = {
            m.group_id: m.status
            for m in GroupMembership.objects.filter(student=request.user).exclude(
                status=GroupMembership.Status.REMOVED,
            )
        }
        return Response([{
            'id': g.id,
            'name': g.name,
            'description': g.description,
            'teacher_name': getattr(g.teacher.profile, 'name', g.teacher.email),
            'students_count': g.students_count,
            'tasks_count': g.tasks_count,
            'lessons_count': g.lessons_count,
            'join_mode': g.join_mode,
            'visibility': g.visibility,
            'my_status': mine.get(g.id, 'NONE'),
        } for g in rows])


class StudentGroupRequestView(APIView):
    """Join a public class: immediate for open groups, PENDING for approval groups."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [ClassroomWriteThrottle]

    def post(self, request, group_id):
        group = get_object_or_404(
            StudyGroup,
            pk=group_id,
            is_deleted=False,
            status=StudyGroup.Status.ACTIVE,
            visibility=StudyGroup.Visibility.PUBLIC,
        )
        if group.teacher_id == request.user.pk:
            raise ValidationError("O'qituvchi o'z guruhiga o'quvchi sifatida a'zo bo'la olmaydi.")
        membership = GroupMembership.objects.all_with_deleted().filter(
            group=group, student=request.user,
        ).first()
        if membership and not membership.is_deleted and membership.status == GroupMembership.Status.ACTIVE:
            return Response({'status': 'ACTIVE', 'group_id': group.id})
        target = (
            GroupMembership.Status.PENDING
            if group.join_mode == StudyGroup.JoinMode.REQUEST
            or (membership and membership.status == GroupMembership.Status.REMOVED)
            else GroupMembership.Status.ACTIVE
        )
        if membership:
            membership.is_deleted = False
            membership.deleted_at = None
            membership.status = target
            membership.save()
        else:
            membership = GroupMembership.objects.create(
                group=group, student=request.user, status=target,
            )
        return Response({
            'status': membership.status,
            'group_id': group.id,
            'group_name': group.name,
        }, status=status.HTTP_201_CREATED)


class TeacherGroupRequestsView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request):
        memberships = (
            GroupMembership.objects.filter(
                group__teacher=request.user,
                group__is_deleted=False,
                status=GroupMembership.Status.PENDING,
            )
            .select_related('student__profile', 'group')
            .order_by('-joined_at')[:200]
        )
        rows = GroupMembershipSerializer(memberships, many=True).data
        # Teachers run several classes, so the inbox must say which class each request targets.
        for row, membership in zip(rows, memberships):
            row['group_id'] = membership.group_id
            row['group_name'] = membership.group.name
        return Response(rows)


class TeacherGroupRequestDecisionView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]
    throttle_classes = [ClassroomWriteThrottle]

    def post(self, request, membership_id):
        decision = request.data.get('decision') if isinstance(request.data, dict) else None
        if decision not in ('APPROVE', 'REJECT'):
            raise ValidationError("decision 'APPROVE' yoki 'REJECT' bo'lishi kerak.")
        # PostgreSQL rejects SELECT ... FOR UPDATE in autocommit; the lock needs a transaction.
        with transaction.atomic():
            membership = get_object_or_404(
                GroupMembership.objects.select_for_update(),
                pk=membership_id,
                group__teacher=request.user,
                status=GroupMembership.Status.PENDING,
            )
            membership.status = (
                GroupMembership.Status.ACTIVE if decision == 'APPROVE' else GroupMembership.Status.REJECTED
            )
            membership.save(update_fields=['status'])
        return Response({'id': membership.id, 'group_id': membership.group_id, 'status': membership.status})


class GroupChatWriteThrottle(SharedUserThrottle):
    rate = '600/hour'
    scope = 'class_chat_write'


def _require_group_owner(user, group_id):
    group = get_object_or_404(StudyGroup, pk=group_id, is_deleted=False)
    if group.teacher_id != user.pk and not user.is_staff:
        raise PermissionDenied("Sizda ushbu guruh uchun huquq yo'q.")
    return group


def _chat_role(user, group):
    """Teachers and active members may read and write the class chat."""
    if group.teacher_id == user.pk:
        return 'teacher'
    member = GroupMembership.objects.filter(
        group=group,
        student=user,
        status=GroupMembership.Status.ACTIVE,
    ).exists()
    if not member:
        raise PermissionDenied("Chat faqat sinf a'zolari uchun.")
    return 'student'


def _chat_payload(group, after=None):
    messages = GroupMessage.objects.filter(group=group).select_related('sender__profile', 'group')
    if after is not None:
        rows = list(messages.filter(id__gt=after).order_by('id')[:200])
    else:
        rows = list(messages.order_by('-id')[:100])[::-1]
    return GroupMessageSerializer(rows, many=True).data


class TeacherGroupChatView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]
    throttle_classes = [GroupChatWriteThrottle]

    def get(self, request, group_id):
        group = _require_group_owner(request.user, group_id)
        _chat_role(request.user, group)
        after = request.query_params.get('after')
        return Response(_chat_payload(group, int(after) if after and after.isdigit() else None))

    def post(self, request, group_id):
        group = _require_group_owner(request.user, group_id)
        _chat_role(request.user, group)
        serializer = MessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = GroupMessage.objects.create(
            group=group, sender=request.user, body=serializer.validated_data['body'],
        )
        return Response(GroupMessageSerializer(message).data, status=status.HTTP_201_CREATED)


class TeacherGroupLessonListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request, group_id):
        group = _require_group_owner(request.user, group_id)
        lessons = GroupLesson.objects.filter(group=group).order_by('position', 'id')
        return Response(GroupLessonSerializer(lessons, many=True).data)

    def post(self, request, group_id):
        group = _require_group_owner(request.user, group_id)
        serializer = GroupLessonSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        position = serializer.validated_data.get('position')
        if position is None:
            last = GroupLesson.objects.filter(group=group).order_by('-position').values_list('position', flat=True).first()
            position = (last or 0) + 1
        lesson = serializer.save(group=group, position=position)
        return Response(GroupLessonSerializer(lesson).data, status=status.HTTP_201_CREATED)


class TeacherGroupLessonDetailView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get_object(self, user, group_id, pk):
        group = _require_group_owner(user, group_id)
        return get_object_or_404(GroupLesson, pk=pk, group=group)

    def patch(self, request, group_id, pk):
        lesson = self.get_object(request.user, group_id, pk)
        serializer = GroupLessonSerializer(lesson, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, group_id, pk):
        lesson = self.get_object(request.user, group_id, pk)
        lesson.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TeacherGroupHandoutListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request, group_id):
        group = _require_group_owner(request.user, group_id)
        handouts = GroupHandout.objects.filter(group=group).order_by('position', 'id')
        return Response(GroupHandoutSerializer(handouts, many=True).data)

    def post(self, request, group_id):
        group = _require_group_owner(request.user, group_id)
        serializer = GroupHandoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        position = serializer.validated_data.get('position')
        if position is None:
            last = GroupHandout.objects.filter(group=group).order_by('-position').values_list('position', flat=True).first()
            position = (last or 0) + 1
        handout = serializer.save(group=group, position=position)
        return Response(GroupHandoutSerializer(handout).data, status=status.HTTP_201_CREATED)


class TeacherGroupHandoutDetailView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get_object(self, user, group_id, pk):
        group = _require_group_owner(user, group_id)
        return get_object_or_404(GroupHandout, pk=pk, group=group)

    def patch(self, request, group_id, pk):
        handout = self.get_object(request.user, group_id, pk)
        serializer = GroupHandoutSerializer(handout, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, group_id, pk):
        handout = self.get_object(request.user, group_id, pk)
        handout.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


def _teacher_todo_days(group):
    return (
        GroupTodoDay.objects.filter(group=group)
        .prefetch_related(
            Prefetch(
                'items',
                queryset=GroupTodoItem.objects.annotate(
                    completed_count=Count(
                        'completions',
                        filter=Q(completions__is_deleted=False),
                        distinct=True,
                    ),
                ).order_by('position', 'id'),
            ),
        )
        .order_by('-day', '-id')
    )


def _sync_todo_items(day, entries):
    """Update listed items in place so student completions survive; soft-delete the rest."""
    existing = {item.id: item for item in day.items.all()}
    kept = set()
    for position, entry in enumerate(entries):
        item = existing.get(entry.get('id'))
        if item is None:
            GroupTodoItem.objects.create(
                day=day,
                text=entry['text'],
                points=entry.get('points', 1),
                position=position,
            )
            continue
        kept.add(item.id)
        item.text = entry['text']
        item.points = entry.get('points', 1)
        item.position = position
        item.save(update_fields=['text', 'points', 'position'])
    for item_id, item in existing.items():
        if item_id not in kept:
            item.delete()


class TeacherGroupTodoDayListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get(self, request, group_id):
        group = _require_group_owner(request.user, group_id)
        return Response(TeacherTodoDaySerializer(_teacher_todo_days(group), many=True).data)

    def post(self, request, group_id):
        group = _require_group_owner(request.user, group_id)
        serializer = TodoDayWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        day_value = serializer.validated_data.get('day') or timezone.localdate()
        if GroupTodoDay.objects.filter(group=group, day=day_value).exists():
            raise ValidationError({
                'detail': "Bu sana uchun vazifalar ro'yxati allaqachon mavjud. Uni tahrirlang.",
                'code': 'todo_day_exists',
            })
        with transaction.atomic():
            day = GroupTodoDay.objects.create(
                group=group, day=day_value, title=serializer.validated_data['title'],
            )
            for position, entry in enumerate(serializer.validated_data['items']):
                GroupTodoItem.objects.create(
                    day=day,
                    text=entry['text'],
                    points=entry.get('points', 1),
                    position=position,
                )
        return Response(
            TeacherTodoDaySerializer(_teacher_todo_days(group).get(pk=day.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class TeacherGroupTodoDayDetailView(APIView):
    permission_classes = [IsAuthenticated, IsTeacher]

    def get_object(self, user, group_id, pk):
        group = _require_group_owner(user, group_id)
        return get_object_or_404(GroupTodoDay, pk=pk, group=group)

    def get(self, request, group_id, pk):
        day = self.get_object(request.user, group_id, pk)
        return Response(TeacherTodoDaySerializer(_teacher_todo_days(day.group).get(pk=day.pk)).data)

    def patch(self, request, group_id, pk):
        day = self.get_object(request.user, group_id, pk)
        serializer = TodoDayWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if 'day' in data and data['day'] != day.day:
            clash = GroupTodoDay.objects.filter(group=day.group, day=data['day']).exclude(pk=day.pk).exists()
            if clash:
                raise ValidationError({
                    'detail': "Bu sana uchun vazifalar ro'yxati allaqachon mavjud.",
                    'code': 'todo_day_exists',
                })
            day.day = data['day']
        if 'title' in data:
            day.title = data['title']
        with transaction.atomic():
            day.save(update_fields=['day', 'title'])
            _sync_todo_items(day, data['items'])
        return Response(TeacherTodoDaySerializer(_teacher_todo_days(day.group).get(pk=day.pk)).data)

    def delete(self, request, group_id, pk):
        day = self.get_object(request.user, group_id, pk)
        day.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class StudentGroupLessonListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        group, _ = _require_active_membership(request.user, group_id)
        lessons = GroupLesson.objects.filter(
            group=group, status=GroupLesson.Status.PUBLISHED,
        ).order_by('position', 'id')
        return Response(StudentLessonSerializer(lessons, many=True).data)


class StudentGroupHandoutListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        group, _ = _require_active_membership(request.user, group_id)
        handouts = GroupHandout.objects.filter(group=group).order_by('position', 'id')
        return Response(GroupHandoutSerializer(handouts, many=True).data)


class StudentGroupTodoListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        group, _ = _require_active_membership(request.user, group_id)
        days = (
            GroupTodoDay.objects.filter(group=group)
            .prefetch_related(
                Prefetch(
                    'items',
                    queryset=GroupTodoItem.objects.prefetch_related(
                        Prefetch(
                            'completions',
                            queryset=GroupTodoCompletion.objects.filter(student=request.user),
                            to_attr='own_completions',
                        ),
                    ).order_by('position', 'id'),
                ),
            )
            .order_by('-day', '-id')[:60]
        )
        return Response(StudentTodoDaySerializer(days, many=True).data)


class StudentTodoItemToggleView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ClassroomWriteThrottle]

    def post(self, request, group_id, item_id):
        group, _ = _require_active_membership(request.user, group_id)
        item = get_object_or_404(GroupTodoItem, pk=item_id, day__group=group)
        completion = GroupTodoCompletion.objects.all_with_deleted().filter(
            item=item, student=request.user,
        ).first()
        if 'completed' in request.data:
            target = bool(request.data.get('completed'))
        else:
            target = completion is None or completion.is_deleted
        completed_at = None
        if target:
            if completion is None:
                completion = GroupTodoCompletion.objects.create(item=item, student=request.user)
            elif completion.is_deleted:
                completion.is_deleted = False
                completion.deleted_at = None
                completion.save(update_fields=['is_deleted', 'deleted_at'])
            completed_at = completion.completed_at
        elif completion and not completion.is_deleted:
            completion.delete()
        return Response({
            'item_id': item.id,
            'completed': target,
            'completed_at': completed_at,
        })


class StudentGroupChatView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [GroupChatWriteThrottle]

    def get(self, request, group_id):
        group = get_object_or_404(StudyGroup, pk=group_id, is_deleted=False)
        _chat_role(request.user, group)
        after = request.query_params.get('after')
        return Response(_chat_payload(group, int(after) if after and after.isdigit() else None))

    def post(self, request, group_id):
        group = get_object_or_404(StudyGroup, pk=group_id, is_deleted=False)
        _chat_role(request.user, group)
        serializer = MessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = GroupMessage.objects.create(
            group=group, sender=request.user, body=serializer.validated_data['body'],
        )
        return Response(GroupMessageSerializer(message).data, status=status.HTTP_201_CREATED)


class StudentGroupDetailView(APIView):
    """Class header data for the three-tab student page."""

    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        group, membership = _require_active_membership(request.user, group_id)
        return Response({
            'group_id': group.id,
            'name': group.name,
            'description': group.description,
            'invite_code': group.invite_code,
            'teacher_name': getattr(group.teacher.profile, 'name', group.teacher.email),
            'joined_at': membership.joined_at,
        })
