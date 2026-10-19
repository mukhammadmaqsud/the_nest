from django.db.models import Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from core.models import Profile
from .models import Course, Enrollment, Lesson


def check_id(value):
    if not 0 < value < 2**63:
        raise Http404


def require_role(user, role):
    if not Profile.objects.filter(user=user, role=role).exists():
        raise PermissionDenied('This account role cannot perform this action.')


def available_enrollments(user):
    return Enrollment.objects.accessible_to(user).filter(
        Q(course__status='ARCHIVED')
        | Q(course__status='PUBLISHED', course__published_at__lte=timezone.now()),
    )


def owned_course(user, course_id, lock=False):
    check_id(course_id)
    require_role(user, 'TEACHER')
    rows = Course.objects.select_for_update() if lock else Course.objects.all()
    return get_object_or_404(rows, pk=course_id, teacher=user)


def learning_course(user, course_id):
    check_id(course_id)
    course = get_object_or_404(Course.objects.select_related('teacher__profile'), pk=course_id)
    owner = course.teacher_id == user.pk and Profile.objects.filter(user=user, role='TEACHER').exists()
    enrollment = None if owner else get_object_or_404(available_enrollments(user), course=course)
    return course, enrollment


def learning_lesson(user, course_id, lesson_id):
    check_id(lesson_id)
    course, enrollment = learning_course(user, course_id)
    lessons = Lesson.objects.filter(section__course=course)
    if enrollment:
        lessons = lessons.filter(status='PUBLISHED')
    return course, enrollment, get_object_or_404(lessons, pk=lesson_id)
