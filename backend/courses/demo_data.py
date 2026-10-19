"""Small, deterministic fixtures for manually inspecting the learning UI."""

TEACHERS = (
    {
        'email': 'aziz@demo.anordesk.invalid',
        'nickname': 'demo-aziz-karimov',
        'name': 'Aziz Karimov · Demo',
        'bio': 'AnorDesk interfeysini sinash uchun namunaviy ustoz. Python va Git kurslari.',
        'interests': ['Python', 'Git'],
    },
    {
        'email': 'madina@demo.anordesk.invalid',
        'nickname': 'demo-madina-rahimova',
        'name': 'Madina Rahimova · Demo',
        'bio': 'AnorDesk interfeysini sinash uchun namunaviy ustoz. Veb dasturlash asoslari.',
        'interests': ['HTML', 'CSS'],
    },
)

# Public educational full courses from freeCodeCamp.org. Reuse within a course
# is intentional: these fixtures test UI states, rather than define a curriculum.
PYTHON_VIDEO = 'rfscVS0vtbw'
HTML_VIDEO = 'pQN-pnXPaVg'
CSS_VIDEO = '1Rs2ND1ryYc'
GIT_VIDEO = 'RGOj5yH7evk'

COURSES = (
    {
        'slug': 'anordesk-demo-python-asoslari-v1',
        'teacher': 0,
        'title': '[Demo] Python asoslari',
        'summary': 'Python bilan tanishuv: o‘zgaruvchilar, shartlar va funksiyalar.',
        'description': 'Boshlovchilar uchun namunaviy Python kursi. Bu kurs AnorDesk interfeysini '
                       'sinash uchun yaratilgan. Darslar freeCodeCamp.org kanalidagi ingliz tilidagi '
                       'ochiq to‘liq kursga havola qiladi; bir video bir nechta demo darsda takrorlanadi.',
        'cover_video': PYTHON_VIDEO,
        'sections': (
            ('Python bilan tanishuv', (
                ('Python nima va u qayerda ishlatiladi?', PYTHON_VIDEO),
                ('Birinchi dastur va o‘zgaruvchilar', PYTHON_VIDEO),
            )),
            ('Asosiy tushunchalar', (
                ('Shartlar va takrorlash', PYTHON_VIDEO),
                ('Funksiyalar bilan amaliyot', PYTHON_VIDEO),
            )),
        ),
    },
    {
        'slug': 'anordesk-demo-html-css-v1',
        'teacher': 1,
        'title': '[Demo] HTML va CSS bilan ilk sayt',
        'summary': 'Sahifa tuzilishi, matnlar, ranglar va moslashuvchan dizayn.',
        'description': 'HTML va CSS asoslarini ko‘rsatadigan namunaviy kurs. Marketplace, bo‘limlar '
                       'va video pleyerni tekshirish uchun mo‘ljallangan. Ochiq ingliz tilidagi '
                       'videolar freeCodeCamp.org kanalidan; bu to‘liq kurslar demo darslarda takrorlanadi.',
        'cover_video': HTML_VIDEO,
        'sections': (
            ('HTML: sahifa poydevori', (
                ('HTML hujjati va teglar', HTML_VIDEO),
                ('Havolalar, rasmlar va shakllar', HTML_VIDEO),
            )),
            ('CSS: ko‘rinish va joylashuv', (
                ('Ranglar, shriftlar va o‘lchamlar', CSS_VIDEO),
                ('Joylashuv va mobil ko‘rinish', CSS_VIDEO),
            )),
        ),
    },
    {
        'slug': 'anordesk-demo-git-github-v1',
        'teacher': 0,
        'title': '[Demo] Git va GitHub bilan ishlash',
        'summary': 'O‘zgarishlarni saqlash, branchlar va jamoa bilan ishlash asoslari.',
        'description': 'Versiyalarni boshqarishga oid namunaviy kurs. Bu AnorDesk ekranlarini sinash '
                       'uchun demo kontent. Darslar freeCodeCamp.org kanalidagi ochiq ingliz tilidagi '
                       'to‘liq Git kursiga olib boradi; havola demo darslarda takrorlanadi.',
        'cover_video': GIT_VIDEO,
        'sections': (
            ('Git bilan boshlash', (
                ('Repository va o‘zgarishlar tarixi', GIT_VIDEO),
                ('Commit va fayllar holati', GIT_VIDEO),
            )),
            ('GitHub va hamkorlik', (
                ('Branch va birlashtirish', GIT_VIDEO),
                ('GitHub orqali loyiha ulashish', GIT_VIDEO),
            )),
        ),
    },
)
