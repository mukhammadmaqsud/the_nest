import re
from urllib.parse import parse_qs, urlsplit

from rest_framework import serializers

from .models import Course, CourseSection, Lesson


class ExternalURLField(serializers.URLField):
    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if value:
            url = urlsplit(value)
            if url.scheme != 'https' or url.username or url.password:
                raise serializers.ValidationError('Use an external HTTPS URL without credentials.')
        return value


class VideoURLField(ExternalURLField):
    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if not value:
            return value
        url = urlsplit(value)
        host = (url.hostname or '').lower().removeprefix('www.').removeprefix('m.')
        if host in ('youtube.com', 'youtube-nocookie.com', 'youtu.be'):
            parts = url.path.strip('/').split('/')
            video_id = (parts[0] if host == 'youtu.be' else
                        parse_qs(url.query).get('v', [''])[0] if url.path == '/watch' else
                        parts[1] if len(parts) == 2 and parts[0] in ('embed', 'shorts', 'live') else '')
            if not re.fullmatch(r'[\w-]{11}', video_id, flags=re.ASCII):
                raise serializers.ValidationError('Use a valid YouTube video link.')
        return value


class StrictSerializerMixin:
    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - set(self.fields):
            raise serializers.ValidationError({'non_field_errors': ['Unsupported fields. Send JSON metadata only.']})
        return super().to_internal_value(data)


class CourseEditorSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    coverUrl = ExternalURLField(source='cover_url', max_length=2048, required=False, allow_blank=True)
    joinMode = serializers.ChoiceField(source='join_mode', choices=['IMMEDIATE', 'REQUEST'], required=False)

    class Meta:
        model = Course
        fields = ['title', 'summary', 'description', 'coverUrl', 'visibility', 'joinMode']


class SectionEditorSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    class Meta:
        model = CourseSection
        fields = ['title']


class LessonEditorSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    videoUrl = VideoURLField(source='video_url', max_length=2048, required=False, allow_blank=True)
    durationSeconds = serializers.IntegerField(source='duration_seconds', min_value=0, max_value=86400, required=False)

    class Meta:
        model = Lesson
        fields = ['title', 'description', 'videoUrl', 'durationSeconds', 'status']

    def validate(self, attrs):
        state = attrs.get('status', self.instance.status if self.instance else 'DRAFT')
        video = attrs.get('video_url', self.instance.video_url if self.instance else '')
        if state == 'PUBLISHED' and not video:
            raise serializers.ValidationError({'videoUrl': 'A published lesson requires an external video URL.'})
        return attrs


class ProgressSerializer(StrictSerializerMixin, serializers.Serializer):
    revision = serializers.IntegerField(min_value=0, max_value=2**31 - 1)
    positionSeconds = serializers.IntegerField(min_value=0, max_value=86400)
    durationSeconds = serializers.IntegerField(min_value=0, max_value=86400, default=0)
    completed = serializers.BooleanField(default=False)


class QuestionSerializer(StrictSerializerMixin, serializers.Serializer):
    body = serializers.CharField(max_length=4000, trim_whitespace=True)
    parentId = serializers.IntegerField(min_value=1, max_value=2**63 - 1, required=False, allow_null=True)


class PublicationSerializer(StrictSerializerMixin, serializers.Serializer):
    published = serializers.BooleanField()
