from django.db.models import F, OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from django.http import Http404
from django.utils import timezone
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import Enrollment, Lesson, LessonProgress


def available_enrollments(user):
    return Enrollment.objects.accessible_to(user).filter(
        Q(course__status='ARCHIVED')
        | Q(course__status='PUBLISHED', course__published_at__lte=timezone.now()),
    )


def progress_data(progress):
    course = progress.enrollment.course
    return {
        'kind': 'course', 'contentId': str(course.pk), 'title': course.title,
        'lessonId': str(progress.lesson_id), 'lessonTitle': progress.lesson.title,
        'lastAccessedAt': progress.updated_at.isoformat(),
        'positionSeconds': progress.last_position_seconds,
        'durationSeconds': progress.lesson.duration_seconds,
    }


@api_view(['GET'])
def recent_learning(request):
    # One latest published lesson per owned course, bounded before serialization.
    progress = LessonProgress.objects.filter(
        enrollment__in=available_enrollments(request.user),
        lesson__status='PUBLISHED',
        lesson__section__course_id=F('enrollment__course_id'),
    )
    latest = progress.filter(enrollment_id=OuterRef('enrollment_id')).order_by('-updated_at', '-pk')
    rows = progress.filter(pk=Subquery(latest.values('pk')[:1])).select_related(
        'enrollment__course', 'lesson',
    ).order_by('-updated_at', '-pk')[:4]
    return Response({'items': [progress_data(item) for item in rows]}, headers={'Cache-Control': 'private, no-store'})


@api_view(['GET'])
def workspace_lesson(request, course_id, lesson_id):
    if not (0 < course_id < 2**63 and 0 < lesson_id < 2**63):
        raise Http404
    enrollment = get_object_or_404(available_enrollments(request.user).select_related('course'), course_id=course_id)
    lesson = get_object_or_404(Lesson, pk=lesson_id, section__course_id=course_id, status='PUBLISHED')
    progress = LessonProgress.objects.filter(enrollment=enrollment, lesson=lesson).first()
    return Response({
        'kind': 'course', 'contentId': str(course_id), 'title': enrollment.course.title,
        'lessonId': str(lesson_id), 'lessonTitle': lesson.title,
        'positionSeconds': progress.last_position_seconds if progress else 0,
        'durationSeconds': lesson.duration_seconds, 'videoUrl': lesson.video_url,
    }, headers={'Cache-Control': 'private, no-store'})
