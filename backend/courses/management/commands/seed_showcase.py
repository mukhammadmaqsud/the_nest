"""Create or refresh a small showcase catalogue (courses + classes) for one teacher.

Rerunnable: every row is looked up by its stable slug/name first, so a second run only
fills gaps and never edits content a real user may have changed. ``--clean`` removes
exactly the rows this command owns.
"""

from datetime import datetime
from zoneinfo import ZoneInfo

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from classroom.models import (
    GroupHandout,
    GroupLesson,
    GroupMembership,
    GroupMessage,
    GroupTodoDay,
    GroupTodoItem,
    StudyGroup,
)
from courses.demo_data import CSS_VIDEO, GIT_VIDEO, HTML_VIDEO, PYTHON_VIDEO
from courses.models import Course, CourseSection, Enrollment, Lesson, LessonProgress
from courses.serializers import VideoURLField
from core.models import Profile


SLUG_PREFIX = 'anordesk-showcase-'
# The owner's own accounts: content is written to the teacher, the student gets the links.
DEFAULT_TEACHER = 'muhammadmaqsud'
DEFAULT_STUDENT = 'mukhammadmaqsud'
# The server runs on UTC while the classroom UI keys its boards by the browser's
# local day, so the seeded board is dated for the product's own audience.
LOCAL_DAY = ZoneInfo('Asia/Tashkent')
# Handouts need a downloadable HTTPS file; the public landing assets are the only
# stable files this deployment already serves.
SAMPLE_FILES = (
    'https://anordesk.uz/landing/norpad.webp',
    'https://anordesk.uz/landing/courses.webp',
    'https://anordesk.uz/landing/laptop.webp',
)


def lesson_video(video):
    return VideoURLField().run_validation(f'https://www.youtube.com/watch?v={video}')


COURSES = (
    {
        'slug': f'{SLUG_PREFIX}python-asoslari',
        'title': 'Python asoslari: noldan birinchi dasturga',
        'summary': 'O‘zgaruvchilar, shartlar, sikllar va funksiyalar orqali dasturlash mantiqini o‘rganasiz.',
        'description': (
            'Boshlovchilar uchun amaliy Python kursi. Har darsda qisqa tushuntirish, so‘ng o‘zimiz yozib '
            'sinaydigan misollar bor. Kurs oxirida kichik konsol dasturini mustaqil yozasiz.'
        ),
        'visibility': Course.Visibility.PUBLIC,
        'join_mode': Course.JoinMode.IMMEDIATE,
        'access_code': '',
        'sections': (
            ('Birinchi qadam', (
                ('Python muhiti va birinchi dastur', PYTHON_VIDEO, 540),
                ('O‘zgaruvchilar va maʼlumot turlari', PYTHON_VIDEO, 600),
            )),
            ('Mantiq va takrorlash', (
                ('Shartlar: agar, bo‘lmasa, aks holda', PYTHON_VIDEO, 720),
                ('Funksiyalar va qaytariladigan qiymat', PYTHON_VIDEO, 660),
            )),
        ),
    },
    {
        'slug': f'{SLUG_PREFIX}veb-sayt-boshlanishi',
        'title': 'Veb-sayt boshlanishi: HTML va CSS',
        'summary': 'Sahifa tuzilishi, matn va rasmlar, so‘ng ranglar va moslashuvchan joylashuv.',
        'description': (
            'Ikki texnologiyani bir loyiha ustida o‘rganamiz: avval sahifa tuzilishini yozamiz, so‘ng uni '
            'CSS bilan bezatamiz. Kurs tugaganda telefon va kompyuterda to‘g‘ri ko‘rinadigan bitta sahifangiz bo‘ladi.'
        ),
        'visibility': Course.Visibility.PUBLIC,
        'join_mode': Course.JoinMode.REQUEST,
        'access_code': '',
        'sections': (
            ('HTML: sahifa poydevori', (
                ('Tuzilma, teglar va sarlavhalar', HTML_VIDEO, 480),
                ('Havolalar, rasmlar va ro‘yxatlar', HTML_VIDEO, 520),
            )),
            ('CSS: ko‘rinish', (
                ('Ranglar, shriftlar va bo‘shliqlar', CSS_VIDEO, 610),
            )),
        ),
    },
    {
        'slug': f'{SLUG_PREFIX}git-github',
        'title': 'Git va GitHub: jamoaviy ish',
        'summary': 'Commit tarixi, branchlar va GitHub orqali hamkorlikni boshqarish.',
        'description': (
            'Loyihani buzmasiz o‘zgarish yuritish tartibi: nima uchun commit kichik bo‘lishi kerak, branch '
            'qachon kerak va kelishmovchilik qanday yechiladi. Maxsus guruh uchun ochilgan yopiq kurs.'
        ),
        'visibility': Course.Visibility.PRIVATE,
        'join_mode': Course.JoinMode.IMMEDIATE,
        'access_code': 'GIT2026',
        'sections': (
            ('Lokal tarix', (
                ('Repository, commit va holat', GIT_VIDEO, 500),
                ('Branch va birlashtirish', GIT_VIDEO, 560),
            )),
        ),
    },
    {
        'slug': f'{SLUG_PREFIX}dasturlash-yo-xaritasi',
        'title': 'Dasturlashga yo‘l xaritasi (hali tayyorlanmoqda)',
        'summary': 'Yo‘nalish tanlash: front-end, back-end yoki maʼlumotlar bilan ishlash.',
        'description': 'Eʼlon qilinmagan holda ko‘rinmasligi kerak bo‘lgan tayyorlanayotgan kurs.',
        'sections': (
            ('Tanlov mezonlari', (
                ('Qaysi yo‘nalish sizga mos', PYTHON_VIDEO, 420),
            )),
        ),
        'draft': True,
    },
)

GROUPS = (
    {
        'name': 'Python amaliyoti — kechki guruh',
        'description': 'Dushanba va payshanba, 19:00. Haftada bir topshiriq tekshiriladi.',
        'invite_code': 'PYTH2048',
        'visibility': StudyGroup.Visibility.PUBLIC,
        'join_mode': StudyGroup.JoinMode.IMMEDIATE,
        'lessons': (
            ('O‘zgaruvchilarni sinash', 'Uch xil maʼlumot turida xatolarni ko‘ramiz va tuzatamiz.', PYTHON_VIDEO, True),
            ('Funksiyalar bilan ishlash', 'Parametr, qaytariladigan qiymat va misollar.', PYTHON_VIDEO, True),
            ('Loyiha: kutabona dasturi', 'Dars tayyorlanmoqda — eʼlondan keyin ochiladi.', PYTHON_VIDEO, False),
        ),
        'handouts': (
            ('Amaliyot varaqasi: 1-hafta', 'Uyga 5 ta kichik topshiriq, javoblar pastda.', SAMPLE_FILES[0]),
            ('Tezkor sinov: xatolar turi', 'Syntax, mantiq va vaqt xatolarini farqlash.', SAMPLE_FILES[1]),
        ),
        'todos': (
            ('Darsni tomosha qiling (1-qism)', 2),
            ('3 ta misolni o‘zingiz yozing', 3),
            ('Amaliyot varaqasini yuboring', 4),
            ('Guruh chatida savolingizni yozing', 1),
        ),
        'messages': (
            'Salom! Bugungi amaliyotda o‘zgaruvchilarni ko‘rib chiqamiz.',
            'Varaqani 21:00 gacha yuborgansiz, ertasiga birga tekshiramiz.',
        ),
    },
    {
        'name': 'IELTS Writing klubi',
        'description': 'Task 1 va Task 2 tuzilmasi, haftada bir insho tekshiruvi.',
        'invite_code': 'IELT2048',
        'visibility': StudyGroup.Visibility.PUBLIC,
        'join_mode': StudyGroup.JoinMode.REQUEST,
        'lessons': (
            ('Task 2: kirish xatbosi', 'Fixrlangan struktura o‘rniga aniq pozitsiya.', '', True),
            ('Sifatli misollar qidirish', 'G‘oya → misol → natija zanjiri.', '', True),
        ),
        'handouts': (('Insho baholash mezonlari', 'Band 6—8 farqlari qisqacha.', SAMPLE_FILES[2]),),
        'todos': (
            ('120 so‘zlik kirish xatbosini yozing', 4),
            ('Ustoz izohini o‘qib chiqing', 1),
        ),
        'messages': ('Bu hafta insholar matn ko‘rinishida kelishi kerak.',),
    },
    {
        'name': 'Frontend jamoasi (yopiq)',
        'description': 'Loyiha bo‘yicha ichki guruh: kod ko‘rib chiqish va sprint.',
        'invite_code': 'FRONT2048',
        'visibility': StudyGroup.Visibility.PRIVATE,
        'join_mode': StudyGroup.JoinMode.IMMEDIATE,
        'lessons': (
            ('Komponentni bo‘lib o‘qish', 'Katta faylni kichik komponentlarga ajratish tartibi.', HTML_VIDEO, True),
        ),
        'handouts': (),
        'todos': (('Pull request holatini yangilang', 2),),
        'messages': (),
    },
)


class Command(BaseCommand):
    help = (
        'Seed 4 courses and 3 classes for one teacher account, optionally linking them to one '
        'student account so the learning areas have content to inspect. Safe to rerun.'
    )

    def add_arguments(self, parser):
        parser.add_argument('--teacher', default=DEFAULT_TEACHER, help='Nickname of the owning teacher profile.')
        parser.add_argument('--student', default=DEFAULT_STUDENT, help='Nickname linked to the content; empty skips.')
        parser.add_argument('--clean', action='store_true', help='Delete only the rows this command creates.')

    def handle(self, *args, **options):
        owner = self.owner(options['teacher'], role=Profile.Role.TEACHER)
        teacher = owner.user
        if options['clean']:
            self.clean(teacher)
            return
        student = self.owner(options['student'], role=None).user if options['student'] else None
        counts = {'courses': 0, 'sections': 0, 'lessons': 0, 'groups': 0, 'links': 0}
        with transaction.atomic():
            for data in COURSES:
                self.course(data, teacher, counts)
            for data in GROUPS:
                self.group(data, teacher, counts)
            if student:
                self.link(student, counts)
        self.stdout.write(self.style.SUCCESS(
            f'Showcase ready for @{owner.nickname}: '
            f'{len(COURSES)} courses ({counts["courses"]} new), {counts["sections"]} sections, '
            f'{counts["lessons"]} lessons, {len(GROUPS)} classes ({counts["groups"]} new), '
            f'{counts["links"]} student links.'
        ))
        if student:
            self.stdout.write(f'Student linked: @{student.profile.nickname}')
        else:
            self.stdout.write('No student linked; pass --student <nickname> to enroll one.')

    def owner(self, nickname, role):
        profile = Profile.objects.filter(nickname__iexact=nickname).select_related('user').first()
        if not profile:
            raise CommandError(f'No profile with nickname: {nickname}')
        if role and profile.role != role:
            raise CommandError(f'@{profile.nickname} is {profile.role}, this command needs {role}.')
        return profile

    def course(self, data, teacher, counts):
        course, new = Course.objects.get_or_create(
            slug=data['slug'],
            defaults={
                'teacher': teacher,
                'title': data['title'],
                'summary': data['summary'],
                'description': data['description'],
                'price': 0,
                'currency': 'UZS',
                'cover_url': SAMPLE_FILES[1],
                'status': Course.Status.DRAFT if data.get('draft') else Course.Status.PUBLISHED,
                'visibility': data.get('visibility', Course.Visibility.PUBLIC),
                'join_mode': data.get('join_mode', Course.JoinMode.IMMEDIATE),
                'access_code': data.get('access_code', ''),
                'published_at': None if data.get('draft') else timezone.now(),
            },
        )
        if new:
            course.full_clean()
            course.save()
            counts['courses'] += 1
        elif course.teacher_id != teacher.pk:
            raise CommandError(f'Course slug already belongs to another teacher: {course.slug}')
        for position, (title, lessons) in enumerate(data['sections'], start=1):
            section, created = CourseSection.objects.get_or_create(course=course, position=position, defaults={'title': title})
            if created:
                section.full_clean()
                section.save()
                counts['sections'] += 1
            for lesson_position, (lesson_title, video, seconds) in enumerate(lessons, start=1):
                lesson, created = Lesson.objects.get_or_create(
                    section=section,
                    position=lesson_position,
                    defaults={
                        'title': lesson_title,
                        'video_url': lesson_video(video) if video else '',
                        'duration_seconds': seconds,
                        'status': Lesson.Status.PUBLISHED,
                        'description': 'Namunaviy dars. Video: freeCodeCamp.org ochiq to‘liq kursi.',
                    },
                )
                if created:
                    lesson.full_clean()
                    lesson.save()
                    counts['lessons'] += 1

    def group(self, data, teacher, counts):
        group, new = StudyGroup.objects.get_or_create(
            teacher=teacher,
            name=data['name'],
            defaults={
                'description': data['description'],
                'invite_code': data['invite_code'],
                'status': StudyGroup.Status.ACTIVE,
                'visibility': data['visibility'],
                'join_mode': data['join_mode'],
            },
        )
        if new:
            group.full_clean()
            group.save()
            counts['groups'] += 1
        for position, (title, content, video, published) in enumerate(data['lessons'], start=1):
            _, created = GroupLesson.objects.get_or_create(
                group=group,
                position=position,
                defaults={
                    'title': title,
                    'content': content,
                    'video_url': lesson_video(video) if video else '',
                    'status': GroupLesson.Status.PUBLISHED if published else GroupLesson.Status.DRAFT,
                },
            )
            if created:
                counts['lessons'] += 1
        for position, (title, description, file_url) in enumerate(data['handouts'], start=1):
            GroupHandout.objects.get_or_create(
                group=group, position=position,
                defaults={'title': title, 'description': description, 'file_url': file_url},
            )
        day = datetime.now(LOCAL_DAY).date()
        board, board_created = GroupTodoDay.objects.get_or_create(group=group, day=day, defaults={'title': 'Bugungi vazifalar'})
        if board_created:
            for position, (text, points) in enumerate(data['todos'], start=1):
                GroupTodoItem.objects.get_or_create(day=board, position=position, defaults={'text': text, 'points': points})
        for body in data['messages']:
            GroupMessage.objects.get_or_create(group=group, sender=teacher, body=body)

    def link(self, student, counts):
        for course in Course.objects.filter(slug__startswith=SLUG_PREFIX).exclude(status=Course.Status.DRAFT):
            if course.join_mode != Course.JoinMode.IMMEDIATE or course.visibility != Course.Visibility.PUBLIC:
                continue
            _, created = Enrollment.objects.get_or_create(
                learner=student, course=course,
                defaults={'access_source': Enrollment.AccessSource.FREE, 'status': Enrollment.Status.ACTIVE},
            )
            if created:
                counts['links'] += 1
        for group in StudyGroup.objects.filter(name__in=[data['name'] for data in GROUPS], join_mode=StudyGroup.JoinMode.IMMEDIATE):
            membership, created = GroupMembership.objects.get_or_create(
                group=group, student=student, defaults={'status': GroupMembership.Status.ACTIVE},
            )
            if created:
                counts['links'] += 1
            elif membership.status != GroupMembership.Status.ACTIVE:
                membership.status = GroupMembership.Status.ACTIVE
                membership.is_deleted = False
                membership.save(update_fields=['status', 'is_deleted'])

    def clean(self, teacher):
        courses = Course.objects.filter(slug__startswith=SLUG_PREFIX, teacher=teacher)
        names = [data['name'] for data in GROUPS]
        groups = StudyGroup.objects.all_with_deleted().filter(teacher=teacher, name__in=names)
        removed_courses, removed_groups = courses.count(), groups.count()
        with transaction.atomic():
            # Enrollment and LessonProgress protect their targets, so they go first.
            LessonProgress.objects.filter(lesson__section__course__in=courses).delete()
            Enrollment.objects.filter(course__in=courses).delete()
            courses.delete()
            # Classes are soft-delete models: a ghost row would keep its invite_code
            # reserved, so a rerun after --clean could never recreate the same class.
            groups.hard_delete()
        self.stdout.write(self.style.SUCCESS(
            f'Removed {removed_courses} showcase courses and {removed_groups} classes (cascade: sections, '
            'lessons, handouts, to-do boards, chat, memberships).'
        ))
