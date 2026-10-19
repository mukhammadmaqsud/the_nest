import os
from collections import Counter

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError as APIValidationError

from core.models import Profile
from courses.demo_data import COURSES, TEACHERS
from courses.models import Course, CourseSection, Lesson
from courses.serializers import VideoURLField


DEMO_GROUP = 'anordesk-demo-seed-v1'


class Command(BaseCommand):
    help = 'Create 2 demo teachers and 3 published free courses (6 sections, 12 lessons). Safe to rerun.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--local-login', action='store_true',
            help='Enable local password login for demo teachers using ANORDESK_DEMO_PASSWORD. Development only.',
        )

    def handle(self, *args, **options):
        password = None
        if options['local_login']:
            if not settings.DEBUG or settings.IS_RENDER or settings.GOOGLE_AUTH_ONLY:
                raise CommandError('--local-login requires DEBUG=1, GOOGLE_AUTH_ONLY=0 and a non-Render local environment.')
            password = os.environ.get('ANORDESK_DEMO_PASSWORD')
            if not password:
                raise CommandError('Set ANORDESK_DEMO_PASSWORD in your local environment; it is never printed.')

        created = Counter()
        try:
            # Any collision or invalid fixture rolls back users, onboarding
            # workspaces and courses together; real data is never replaced.
            with transaction.atomic():
                group, _ = Group.objects.get_or_create(name=DEMO_GROUP)
                teachers = [self.teacher(data, group, password, created) for data in TEACHERS]
                for data in COURSES:
                    self.course(data, teachers[data['teacher']], created)
        except (ValidationError, APIValidationError) as error:
            raise CommandError(f'Demo validation failed; no changes were saved: {error}') from error
        except IntegrityError as error:
            raise CommandError('A demo identifier conflicts with an existing record; no changes were saved.') from error

        self.stdout.write(self.style.SUCCESS(
            'Demo ready: 2 teachers, 3 courses, 6 sections, 12 lessons. '
            f'Created this run: {created["teachers"]} teachers, {created["courses"]} courses, '
            f'{created["sections"]} sections, {created["lessons"]} lessons.'
        ))
        for data in TEACHERS:
            self.stdout.write(f'Teacher: {data["email"]} (nickname: {data["nickname"]})')
        if password:
            self.stdout.write('Local demo passwords were set from ANORDESK_DEMO_PASSWORD. No Google identities were created.')
        else:
            self.stdout.write('New demo teachers have unusable passwords. Use --local-login only for local UI testing.')

    def teacher(self, data, group, password, created):
        user, new = get_user_model().objects.get_or_create(
            username=data['email'], defaults={'email': data['email']},
        )
        if not new and (
            user.email != data['email'] or not user.groups.filter(pk=group.pk).exists()
            or not user.is_active or user.is_staff or user.is_superuser
        ):
            raise CommandError(f'Demo username is already in use: {data["email"]}. No changes were saved.')
        if get_user_model().objects.filter(email__iexact=data['email']).exclude(pk=user.pk).exists():
            raise CommandError(f'Demo email is already in use: {data["email"]}. No changes were saved.')
        if password:
            validate_password(password, user)
            user.set_password(password)
        elif new:
            user.set_unusable_password()
        if new or password:
            user.full_clean()
            user.save()
        if new:
            user.groups.add(group)
            created['teachers'] += 1

        profile, new_profile = Profile.objects.all_with_deleted().get_or_create(user=user, defaults={
            'nickname': data['nickname'], 'name': data['name'], 'role': 'TEACHER',
            'bio': data['bio'], 'interests': data['interests'],
            'socials': {'website': 'https://anordesk.uz'},
            'is_public': True, 'onboarding_complete': True,
        })
        if profile.is_deleted or profile.role != 'TEACHER' or profile.nickname != data['nickname']:
            raise CommandError(f'Demo profile has changed: {data["email"]}. No changes were saved.')
        if new_profile:
            profile.full_clean()
        return user

    def course(self, data, teacher, created):
        course, new = Course.objects.get_or_create(slug=data['slug'], defaults={
            'teacher': teacher, 'title': data['title'], 'summary': data['summary'],
            'description': data['description'], 'price': 0, 'currency': 'UZS',
            'cover_url': f'https://i.ytimg.com/vi/{data["cover_video"]}/hqdefault.jpg',
            'status': 'PUBLISHED', 'published_at': timezone.now(),
        })
        if course.teacher_id != teacher.pk:
            raise CommandError(f'Demo course slug is already in use: {data["slug"]}. No changes were saved.')
        if new:
            course.full_clean()
            created['courses'] += 1
        for position, (title, lessons) in enumerate(data['sections'], start=1):
            section, new = CourseSection.objects.get_or_create(course=course, position=position, defaults={'title': title})
            if new:
                section.full_clean()
                created['sections'] += 1
            for lesson_position, (lesson_title, video) in enumerate(lessons, start=1):
                url = VideoURLField().run_validation(f'https://www.youtube.com/watch?v={video}')
                lesson, new = Lesson.objects.get_or_create(section=section, position=lesson_position, defaults={
                    'title': lesson_title, 'video_url': url, 'status': 'PUBLISHED',
                    'description': 'AnorDesk interfeysini sinash uchun demo dars. Video muallifi: '
                                   'freeCodeCamp.org. Ingliz tilidagi to‘liq kursga tashqi havola; '
                                   'bir video bir nechta demo darsda takrorlanishi mumkin.',
                })
                if new:
                    lesson.full_clean()
                    created['lessons'] += 1
