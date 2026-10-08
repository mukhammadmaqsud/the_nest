import json
import uuid

from django.utils import timezone


def _text(value, *marks):
    node = {'type': 'text', 'text': value}
    if marks:
        node['marks'] = [{'type': mark} if isinstance(mark, str) else mark for mark in marks]
    return node


def _paragraph(*content):
    return {'type': 'paragraph', 'content': list(content)}


def _bullet(*content):
    return {'type': 'listItem', 'content': [_paragraph(*content)]}


def _document(*content):
    return json.dumps({'type': 'doc', 'content': list(content)}, ensure_ascii=False, separators=(',', ':'))


def _link(href='#'):
    return {'type': 'link', 'attrs': {'href': href, 'target': '_blank', 'rel': 'noopener noreferrer nofollow', 'class': None}}


def build_onboarding_workspace_v1():
    """Return the frozen v1 NestPad documentation snapshot."""
    now = int(timezone.now().timestamp() * 1000)
    platform_folder_id = str(uuid.uuid4())

    folders = [
        {'id': platform_folder_id, 'title': 'Platforma bilan tanishuv', 'createdAt': now},
    ]

    notes = [
        {
            'id': str(uuid.uuid4()),
            'title': 'Xush kelibsiz! 👋',
            'content': _document(
                _paragraph(_text('Hurmatli foydalanuvchi, The Nest platformasiga xush kelibsiz.', 'bold')),
                _paragraph(_text("The Nest — bu sizning ilmiy izlanishlaringiz, dars tayyorlashingiz va maqsadlaringiz sari chalg'imasdan harakat qilishingiz uchun yaratilgan yagona sokin ish maydoni.")),
                _paragraph(_text('Asosiy imkoniyatlarimiz:', 'bold')),
                {
                    'type': 'bulletList',
                    'content': [
                        _bullet(_text('Tizimli yozuvlar:', 'bold'), _text(' Chap paneldagi "Yangi yozuv" tugmasi orqali har bir fan uchun mustaqil daftarlar yarating.')),
                        _bullet(_text('Matnni formatlash:', 'bold'), _text(" Yozuv oynasining yuqori qismida joylashgan asboblar paneli orqali muhim joylarni ajratib ko'rsating, sarlavha va jadvallar qo'shing.")),
                        _bullet(_text('Sokinlik va Fokus:', 'bold'), _text(" Pomodoro taymeridan foydalanib, faqat bitta vazifaga diqqatingizni qarating.")),
                    ],
                },
            ),
            'notebookId': platform_folder_id,
            'createdAt': now,
            'updatedAt': now,
        },
        {
            'id': str(uuid.uuid4()),
            'title': 'Mobil qurilmalarda foydalanish 📱',
            'content': _document(
                _paragraph(_text('Smartfoningizda samarali ishlash tartibi:', 'bold')),
                _paragraph(_text('The Nest mobil qurilmalar uchun to\'liq moslashtirilgan. ')),
                {
                    'type': 'bulletList',
                    'content': [
                        _bullet(_text('Menyuni boshqarish:', 'bold'), _text(" Ekran chetidagi maxsus tugma orqali barcha daftarlaringiz va taymer bo'limiga tezkor o'tishingiz mumkin.")),
                        _bullet(_text('Qulay tahrirlash:', 'bold'), _text(" Smartfon klaviaturasi bilan birgalikda yuqoridagi tahrirlash paneli doimo barmoq uchida bo'ladi.")),
                        _bullet(_text('Taymer fon rejimida:', 'bold'), _text(" Dars vaqtida taymerni yoqib, ekranni qulflab qo'ysangiz ham, tizim vaqtni hisoblashda davom etadi.")),
                    ],
                },
            ),
            'notebookId': platform_folder_id,
            'createdAt': now,
            'updatedAt': now,
        },
        {
            'id': str(uuid.uuid4()),
            'title': 'Kompyuterda foydalanish 💻',
            'content': _document(
                _paragraph(_text('Katta ekranda ishlashning afzalliklari:', 'bold')),
                _paragraph(_text("Kompyuterda The Nest o'zining to'liq salohiyatini ochib beradi.")),
                {
                    'type': 'bulletList',
                    'content': [
                        _bullet(_text('Kengaytirilgan muhit:', 'bold'), _text(" Keng ekran chalg'ituvchi unsurlarsiz faqat matnga e'tibor qaratish imkonini beradi.")),
                        _bullet(_text('Tezkor klaviatura:', 'bold'), _text(" Yozuvlarni formatlash (Ctrl+B, Ctrl+I) orqali ishingizni tezlashtiring.")),
                        _bullet(_text("Ko'p vazifalilik:", 'bold'), _text(" Ekranning bir tomonida darsliklarni ochib, ikkinchi tomonida konspekt qiling va taymer orqali vaqtingizni nazoratga oling.")),
                    ],
                },
            ),
            'notebookId': platform_folder_id,
            'createdAt': now,
            'updatedAt': now,
        },
        {
            'id': str(uuid.uuid4()),
            'title': "The Nest oilasiga qo'shiling 🤝",
            'content': _document(
                _paragraph(_text('Biz birgalikda kuchlimiz.', 'bold')),
                _paragraph(_text("The Nest shunchaki dastur emas, u o'z ustida ishlashdan to'xtamaydigan yoshlar hamjamiyatidir. Platformamizni yanada rivojlantirish uchun rasmiy sahifalarimizga obuna bo'ling:")),
                {
                    'type': 'bulletList',
                    'content': [
                        _bullet(_text('✈️ Telegram kanali:', 'bold'), _text(' '), _text('The Nest Community', _link('https://t.me/thenest_uz'))),
                        _bullet(_text('📸 Instagram:', 'bold'), _text(' '), _text('@thenest_uz', _link('https://instagram.com/thenest_uz'))),
                        _bullet(_text('💻 GitHub:', 'bold'), _text(' '), _text('The Nest Open Source', _link('https://github.com/mukhammadmaqsud/the_nest'))),
                        _bullet(_text("🪶 Asoschining blogi:", 'bold'), _text(' '), _text('Muhammadmaqsud', _link('https://t.me/mukhammadmaqsud'))),
                    ],
                },
                _paragraph(_text("Taklif va mulohazalaringiz bo'lsa, hamjamiyatimiz orqali bizga yozing. Sizning fikringiz biz uchun muhim!", 'italic')),
            ),
            'notebookId': None,
            'createdAt': now,
            'updatedAt': now,
        },
    ]

    return {
        'nestpad': {
            'onboardingVersion': 1,
            'notebooks': folders,
            'notes': notes,
            'activeNotebookId': platform_folder_id,
            'activeNoteId': notes[0]['id'],
        }
    }
