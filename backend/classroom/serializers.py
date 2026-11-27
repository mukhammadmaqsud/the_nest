from rest_framework import serializers
from django.utils import timezone
from .models import StudyGroup, GroupMembership, Assignment, Submission


class StudyGroupSerializer(serializers.ModelSerializer):
    students_count = serializers.IntegerField(read_only=True, default=0)
    tasks_count = serializers.IntegerField(read_only=True, default=0)
    teacher_name = serializers.SerializerMethodField()

    class Meta:
        model = StudyGroup
        fields = [
            'id',
            'name',
            'description',
            'invite_code',
            'status',
            'visibility',
            'join_mode',
            'created_at',
            'updated_at',
            'students_count',
            'tasks_count',
            'teacher_name',
        ]
        read_only_fields = ['id', 'invite_code', 'created_at', 'updated_at', 'teacher_name']

    def get_teacher_name(self, obj):
        profile = getattr(obj.teacher, 'profile', None)
        return profile.name if profile else obj.teacher.email


class GroupMembershipSerializer(serializers.ModelSerializer):
    student_id = serializers.IntegerField(source='student.id', read_only=True)
    name = serializers.SerializerMethodField()
    nickname = serializers.SerializerMethodField()
    email = serializers.EmailField(source='student.email', read_only=True)
    avatar = serializers.SerializerMethodField()
    completed_tasks = serializers.IntegerField(read_only=True, default=0)
    average_score = serializers.FloatField(read_only=True, default=0.0)

    class Meta:
        model = GroupMembership
        fields = [
            'id',
            'student_id',
            'name',
            'nickname',
            'email',
            'avatar',
            'status',
            'joined_at',
            'completed_tasks',
            'average_score',
        ]
        read_only_fields = fields

    def get_name(self, obj):
        profile = getattr(obj.student, 'profile', None)
        return profile.name if profile else obj.student.email

    def get_nickname(self, obj):
        profile = getattr(obj.student, 'profile', None)
        return profile.nickname if profile else ''

    def get_avatar(self, obj):
        profile = getattr(obj.student, 'profile', None)
        if profile and profile.avatar and getattr(profile.avatar, 'name', None):
            try:
                return profile.avatar.url
            except ValueError:
                return None
        return None


class AssignmentSerializer(serializers.ModelSerializer):
    group_name = serializers.CharField(source='group.name', read_only=True)
    submissions_count = serializers.IntegerField(read_only=True, default=0)
    pending_submissions_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Assignment
        fields = [
            'id',
            'group',
            'group_name',
            'title',
            'instructions',
            'deadline',
            'max_score',
            'status',
            'created_at',
            'updated_at',
            'submissions_count',
            'pending_submissions_count',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at', 'group_name']

    def validate_max_score(self, value):
        if value <= 0 or value > 1000:
            raise serializers.ValidationError("Maksimal ball 1 dan 1000 gacha bo'lishi kerak.")
        return value


class SubmissionSerializer(serializers.ModelSerializer):
    assignment_title = serializers.CharField(source='assignment.title', read_only=True)
    max_score = serializers.IntegerField(source='assignment.max_score', read_only=True)
    student_id = serializers.IntegerField(source='student.id', read_only=True)
    student_name = serializers.SerializerMethodField()
    student_nickname = serializers.SerializerMethodField()
    student_avatar = serializers.SerializerMethodField()

    class Meta:
        model = Submission
        fields = [
            'id',
            'assignment',
            'assignment_title',
            'max_score',
            'student_id',
            'student_name',
            'student_nickname',
            'student_avatar',
            'content',
            'file_url',
            'status',
            'score',
            'feedback',
            'submitted_at',
            'graded_at',
        ]
        read_only_fields = [
            'id',
            'assignment_title',
            'max_score',
            'student_id',
            'student_name',
            'student_nickname',
            'student_avatar',
            'status',
            'score',
            'feedback',
            'submitted_at',
            'graded_at',
        ]

    def get_student_name(self, obj):
        profile = getattr(obj.student, 'profile', None)
        return profile.name if profile else obj.student.email

    def get_student_nickname(self, obj):
        profile = getattr(obj.student, 'profile', None)
        return profile.nickname if profile else ''

    def get_student_avatar(self, obj):
        profile = getattr(obj.student, 'profile', None)
        if profile and profile.avatar and getattr(profile.avatar, 'name', None):
            try:
                return profile.avatar.url
            except ValueError:
                return None
        return None


class GradeSubmissionSerializer(serializers.Serializer):
    score = serializers.IntegerField(min_value=0)
    feedback = serializers.CharField(required=False, allow_blank=True, default='')

    def validate_score(self, value):
        submission = self.context.get('submission')
        if submission and value > submission.assignment.max_score:
            raise serializers.ValidationError(
                f"Ball maksimal balldan ({submission.assignment.max_score}) oshmasligi kerak."
            )
        return value


class JoinGroupSerializer(serializers.Serializer):
    invite_code = serializers.CharField(max_length=16, trim_whitespace=True)

    def validate_invite_code(self, value):
        code = value.strip().upper()
        if not StudyGroup.objects.filter(invite_code=code, status=StudyGroup.Status.ACTIVE).exists():
            raise serializers.ValidationError("Yaroqsiz taklif kodi yoki guruh faol emas.")
        return code


class StudentGroupSerializer(serializers.ModelSerializer):
    group_id = serializers.IntegerField(source='group.id', read_only=True)
    name = serializers.CharField(source='group.name', read_only=True)
    description = serializers.CharField(source='group.description', read_only=True)
    invite_code = serializers.CharField(source='group.invite_code', read_only=True)
    teacher_name = serializers.SerializerMethodField()
    tasks_count = serializers.IntegerField(read_only=True, default=0)
    submitted_count = serializers.IntegerField(read_only=True, default=0)
    graded_count = serializers.IntegerField(read_only=True, default=0)
    average_score = serializers.SerializerMethodField()

    class Meta:
        model = GroupMembership
        fields = [
            'group_id',
            'name',
            'description',
            'invite_code',
            'teacher_name',
            'joined_at',
            'tasks_count',
            'submitted_count',
            'graded_count',
            'average_score',
        ]

    def get_teacher_name(self, obj):
        profile = getattr(obj.group.teacher, 'profile', None)
        return profile.name if profile else obj.group.teacher.email

    def get_average_score(self, obj):
        return round(float(obj.average_score), 1) if obj.average_score is not None else 0.0


class StudentSubmissionBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Submission
        fields = [
            'id',
            'assignment',
            'content',
            'file_url',
            'status',
            'score',
            'feedback',
            'submitted_at',
            'graded_at',
        ]


class StudentAssignmentSerializer(serializers.ModelSerializer):
    own_submission = serializers.SerializerMethodField()

    class Meta:
        model = Assignment
        fields = [
            'id',
            'group',
            'title',
            'instructions',
            'deadline',
            'max_score',
            'status',
            'created_at',
            'own_submission',
        ]

    def get_own_submission(self, obj):
        own = getattr(obj, 'own_submissions', [])
        return StudentSubmissionBriefSerializer(own[0]).data if own else None


class SubmissionCreateSerializer(serializers.Serializer):
    content = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    file_url = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate(self, attrs):
        content = (attrs.get('content') or '').strip()
        file_url = (attrs.get('file_url') or '').strip()
        if not content and not file_url:
            raise serializers.ValidationError("Ish matni yoki fayl havolasi kerak.")
        if file_url and not file_url.startswith('https://'):
            raise serializers.ValidationError("Fayl havolasi HTTPS bo‘lishi kerak.")
        attrs['content'] = content
        attrs['file_url'] = file_url
        return attrs
