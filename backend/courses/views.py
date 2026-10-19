from django.db.models import F, OuterRef, Subquery
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .access import available_enrollments, learning_lesson
from .models import LessonProgress
from .presentation import saved_progress


def progress_data(progress):
    course = progress.enrollment.course
    return {
        'kind': 'course', 'contentId': str(course.pk), 'title': course.title,
        'lessonId': str(progress.lesson_id), 'lessonTitle': progress.lesson.title,
        'lastAccessedAt': progress.updated_at.isoformat(),
        'positionSeconds': progress.last_position_seconds,
        'durationSeconds': progress.lesson.duration_seconds or progress.observed_duration_seconds,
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
    course, enrollment, lesson = learning_lesson(request.user, course_id, lesson_id)
    progress = LessonProgress.objects.filter(enrollment=enrollment, lesson=lesson).first() if enrollment else None
    return Response({
        'kind': 'course', 'contentId': str(course_id), 'title': course.title,
        'lessonId': str(lesson_id), 'lessonTitle': lesson.title,
        **saved_progress(progress),
        'durationSeconds': lesson.duration_seconds or (progress.observed_duration_seconds if progress else 0),
        'videoUrl': lesson.video_url, 'description': lesson.description, 'preview': enrollment is None,
    }, headers={'Cache-Control': 'private, no-store'})
