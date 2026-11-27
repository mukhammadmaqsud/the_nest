from django.db.models import Prefetch

from .models import CourseSection, Lesson, LessonProgress


def course_data(course):
    profile = course.teacher.profile
    return {
        'id': str(course.pk), 'title': course.title, 'summary': course.summary,
        'coverUrl': course.cover_url,
        'teacher': {'id': str(course.teacher_id), 'name': profile.name, 'nickname': profile.nickname},
        'status': course.status, 'visibility': course.visibility, 'joinMode': course.join_mode, 'free': True,
        'lessonCount': getattr(course, 'lesson_count', 0),
        'completedLessons': getattr(course, 'completed_lessons', 0),
        'enrolled': getattr(course, 'enrolled', False),
    }


def course_outline(course, enrollment=None, editor=False):
    # Editor limits bound both queries and the response (50 sections, 300 lessons).
    lessons = Lesson.objects.all() if editor else Lesson.objects.filter(status='PUBLISHED')
    sections = CourseSection.objects.filter(course=course).prefetch_related(
        Prefetch('lessons', queryset=lessons.order_by('position', 'pk')),
    ).order_by('position', 'pk')
    progress = {} if not enrollment else {
        row.lesson_id: row for row in LessonProgress.objects.filter(
            enrollment=enrollment, lesson__section__course=course,
        )
    }
    result = course_data(course)
    result['description'] = course.description
    result['enrolled'] = enrollment is not None
    if editor:
        result['accessCode'] = course.access_code
        result['joinMode'] = course.join_mode
    result['sections'] = [{
        'id': str(section.pk), 'title': section.title, 'position': section.position,
        'lessons': [{
            'id': str(lesson.pk), 'title': lesson.title, 'position': lesson.position,
            'durationSeconds': lesson.duration_seconds, 'status': lesson.status,
            'completed': bool(progress.get(lesson.pk) and progress[lesson.pk].completed_at),
            **({'videoUrl': lesson.video_url, 'description': lesson.description} if editor else {}),
        } for lesson in section.lessons.all()],
    } for section in sections]
    result['lessonCount'] = sum(len(section['lessons']) for section in result['sections'])
    published_ids = {lesson['id'] for section in result['sections'] for lesson in section['lessons']}
    latest = max((row for row in progress.values() if str(row.lesson_id) in published_ids), key=lambda row: (row.updated_at, row.pk), default=None)
    if latest and not latest.completed_at:
        result['resumeLessonId'] = str(latest.lesson_id)
    return result


def saved_progress(progress):
    return {
        'positionSeconds': progress.last_position_seconds if progress else 0,
        'durationSeconds': progress.observed_duration_seconds if progress else 0,
        'completed': bool(progress and progress.completed_at),
        'revision': progress.revision if progress else 0,
    }


def question_data(question, teacher_id):
    profile = question.author.profile
    return {
        'id': str(question.pk), 'body': question.body, 'createdAt': question.created_at.isoformat(),
        'author': {'id': str(question.author_id), 'name': profile.name, 'nickname': profile.nickname},
        'isTeacher': question.author_id == teacher_id, 'replyCount': getattr(question, 'reply_count', 0),
    }
