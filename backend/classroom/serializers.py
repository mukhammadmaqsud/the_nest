from rest_framework import serializers
from django.utils import timezone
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


class GroupLessonSerializer(serializers.ModelSerializer):
    class Meta:
        model = GroupLesson
        fields = ['id', 'title', 'content', 'video_url', 'position', 'status', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_video_url(self, value):
        value = (value or '').strip()
        if value and not value.startswith('https://'):
            raise serializers.ValidationError("Video havolasi HTTPS bo‘lishi kerak.")
        return value

    def validate_status(self, value):
        if value not in GroupLesson.Status.values:
            raise serializers.ValidationError("Noto‘g‘ri holat.")
        return value

    def validate(self, attrs):
        content = (attrs.get('content') or self.instance and self.instance.content or '').strip()
        video = (attrs.get('video_url') or self.instance and self.instance.video_url or '').strip()
        if not content and not video:
            raise serializers.ValidationError("Dars matni yoki video havolasi kerak.")
        return attrs


class StudentLessonSerializer(serializers.ModelSerializer):
    class Meta:
        model = GroupLesson
        fields = ['id', 'title', 'content', 'video_url', 'position', 'created_at']


class GroupHandoutSerializer(serializers.ModelSerializer):
    file_url = serializers.CharField(max_length=500)

    class Meta:
        model = GroupHandout
        fields = ['id', 'title', 'description', 'file_url', 'position', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_file_url(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("Fayl havolasi kerak.")
        if not value.startswith('https://'):
            raise serializers.ValidationError("Fayl havolasi HTTPS bo‘lishi kerak.")
        return value


class TeacherTodoItemSerializer(serializers.ModelSerializer):
    completed_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = GroupTodoItem
        fields = ['id', 'text', 'points', 'position', 'completed_count']


class TeacherTodoDaySerializer(serializers.ModelSerializer):
    items = TeacherTodoItemSerializer(many=True, read_only=True)
    points_total = serializers.SerializerMethodField()

    class Meta:
        model = GroupTodoDay
        fields = ['id', 'day', 'title', 'items', 'points_total', 'created_at']

    def get_points_total(self, obj):
        return sum(item.points for item in obj.items.all())


class TodoItemWriteSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False, min_value=1)
    text = serializers.CharField(max_length=300)
    points = serializers.IntegerField(required=False, default=1, min_value=1, max_value=100)

    def validate_text(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Band matni bo‘sh bo‘lmasin.")
        return value


class TodoDayWriteSerializer(serializers.Serializer):
    day = serializers.DateField(required=False)
    title = serializers.CharField(required=False, allow_blank=True, default='', max_length=200)
    items = TodoItemWriteSerializer(many=True, allow_empty=False)

    def validate_items(self, value):
        if len(value) > 100:
            raise serializers.ValidationError("Bir kunda 100 tadan ko‘p band bo‘lmasin.")
        return value


class StudentTodoItemSerializer(serializers.ModelSerializer):
    completed = serializers.SerializerMethodField()
    completed_at = serializers.SerializerMethodField()

    class Meta:
        model = GroupTodoItem
        fields = ['id', 'text', 'points', 'position', 'completed', 'completed_at']

    def _completion(self, obj):
        done = {c.item_id: c for c in getattr(obj, 'own_completions', [])}
        return done.get(obj.id)

    def get_completed(self, obj):
        return self._completion(obj) is not None

    def get_completed_at(self, obj):
        completion = self._completion(obj)
        return completion.completed_at if completion else None


class StudentTodoDaySerializer(serializers.ModelSerializer):
    items = StudentTodoItemSerializer(many=True, read_only=True)
    points_total = serializers.SerializerMethodField()
    points_earned = serializers.SerializerMethodField()

    class Meta:
        model = GroupTodoDay
        fields = ['id', 'day', 'title', 'items', 'points_total', 'points_earned', 'created_at']

    def get_points_total(self, obj):
        return sum(item.points for item in obj.items.all())

    def get_points_earned(self, obj):
        earned = 0
        for item in obj.items.all():
            for completion in getattr(item, 'own_completions', []):
                if completion.item_id == item.id:
                    earned += item.points
                    break
        return earned


class GroupMessageSerializer(serializers.ModelSerializer):
    sender_id = serializers.IntegerField(source='sender.id', read_only=True)
    sender_name = serializers.SerializerMethodField()
    sender_avatar = serializers.SerializerMethodField()
    sender_role = serializers.SerializerMethodField()

    class Meta:
        model = GroupMessage
        fields = ['id', 'sender_id', 'sender_name', 'sender_avatar', 'sender_role', 'body', 'created_at']

    def get_sender_name(self, obj):
        profile = getattr(obj.sender, 'profile', None)
        return profile.name if profile else obj.sender.email

    def get_sender_avatar(self, obj):
        profile = getattr(obj.sender, 'profile', None)
        if profile and profile.avatar and getattr(profile.avatar, 'name', None):
            try:
                return profile.avatar.url
            except ValueError:
                return None
        return None

    def get_sender_role(self, obj):
        return 'teacher' if obj.sender_id == obj.group.teacher_id else 'student'


class MessageCreateSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=2000)

    def validate_body(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Xabar bo‘sh bo‘lmasin.")
        return value
