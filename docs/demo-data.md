# AnorDesk demo ma’lumotlari

Backend katalogida, migratsiyalarni qo‘llagandan keyin:

```bash
python manage.py migrate
python manage.py seed_demo
```

Repo ildizidan esa `python backend/manage.py seed_demo` ishlatiladi. Buyruq joriy Django sozlamalaridagi bazaga yozadi: Render Shell’da ishlatilsa shu xizmatning `DATABASE_URL` bazasiga, lokal standart muhitda esa SQLite’ga.

Yaratiladigan namunalar:

| Ustoz hisobi | Kurslar |
| --- | --- |
| `aziz@demo.anordesk.invalid` | `[Demo] Python asoslari`, `[Demo] Git va GitHub bilan ishlash` |
| `madina@demo.anordesk.invalid` | `[Demo] HTML va CSS bilan ilk sayt` |

Jami **2 ta mock ustoz, 3 ta bepul nashr qilingan kurs, 6 ta bo‘lim va 12 ta ko‘rinadigan dars** yaratiladi. Profil to‘ldirilgan bo‘ladi. Muqovalar YouTube thumbnail URL’lari, darslar esa freeCodeCamp.org kanalining ochiq Python, HTML, CSS va Git to‘liq kurslariga HTTPS havolalaridir. Videolar ingliz tilida; UI sinovi uchun to‘liq video bir nechta demo darsda ataylab takrorlanadi. Video uzunligi taxminan yozilmaydi: pleyer haqiqiy davomiylikni oladi. Media yuklab olinmaydi yoki bazaga fayl sifatida yozilmaydi. Buyruq tarmoq so‘rovi yubormaydi; YouTube’dagi mavjudlik va embedding ruxsati tashqi xizmatga bog‘liq.

## Ekranlarni ko‘rish

- **Marketplace:** `/marketplace` yoki `/app/marketplace` orqali uchala kursni ko‘ring.
- **Course Viewer:** o‘quvchi hisobingiz bilan kursga bepul yoziling; u Workspace’da paydo bo‘ladi va darslarni ko‘rish mumkin bo‘ladi. Seed avtomatik enrollment yoki soxta to‘lov yaratmaydi.
- **Teacher Panel:** lokalda quyidagi parolli sinov opsiyasidan foydalaning. Aziz hisobi ikkita, Madina hisobi bitta kursga egalik qiladi.

## Lokal ustoz hisobi bilan kirish

Standart seed yangi demo hisoblariga ishlatib bo‘lmaydigan parol qo‘yadi va GoogleIdentity yaratmaydi. `.invalid` manzillari haqiqiy Google hisoblari emas. Google-only saytda ular bilan Google orqali kirib bo‘lmaydi; oddiy foydalanuvchilar esa o‘z haqiqiy Google hisobi bilan demo kurslarga yozila oladi.

Lokal UI sinovi uchun `DJANGO_DEBUG=1`, `GOOGLE_AUTH_ONLY=0` va `ANORDESK_DEMO_PASSWORD`ni terminalning environment’ida belgilang. Parol Django parol tekshiruvlaridan o‘tishi kerak. Keyin:

```bash
python backend/manage.py seed_demo --local-login
python backend/manage.py runserver 127.0.0.1:8000 --noreload
```

`npm run dev` bilan frontendni ishga tushiring. `/auth`dagi email/parol formasi orqali yuqoridagi demo email va o‘zingiz environment’da belgilagan parol bilan kiring. `--local-login` ikkala demo hisob parolini shu qiymatga o‘rnatadi; buyruq uni chiqarmaydi. Django serveri ham xuddi shu lokal auth sozlamalari bilan ishlashi kerak. Bu opsiya production, Render yoki Google-only rejimida ishlamaydi; production autentifikatsiyasini o‘zgartirmaydi. Parolni Git’ga yoki `VITE_*` o‘zgaruvchilariga qo‘ymang.

## Qayta ishga tushirish

Oddiy `seed_demo` qayta ishlatilsa nusxalar yaratilmaydi. Mavjud demo kurs nomlari/statuslari, profil, dars tahrirlari, login parollari, enrollment va progress saqlanadi. Faqat yetishmayotgan namuna yozuvlari qo‘shiladi. Boshqa hisob yoki kurs seed identifikatorini egallagan bo‘lsa, buyruq uni almashtirmaydi va butun ishni transaction ichida bekor qiladi.

Seed migratsiya yoki deploy startup’iga avtomatik qo‘shilmagan; kerakli bazada bir marta qo‘lda ishga tushiriladi. Yangi model/migratsiya talab qilinmaydi.
