# AnorDesk bepul beta: asosiy o‘rganish jarayoni

Beta davrida Marketplace’dagi barcha kurslarga bepul yozilish mumkin. To‘lov oynasi, provayder, webhook yoki checkout yo‘q. Mavjud xarid jadvallari tarixiy ma’lumotlar va keyingi bosqich uchun saqlanadi.

## Foydalanuvchi yo‘li

1. Ustoz hisobida **Kurslarim → Kurs yaratish**. Kurs nomi, qisqacha mazmun, tavsif va ixtiyoriy HTTPS muqova havolasini saqlang.
2. Bo‘limlar va ularning ichiga darslar qo‘shing. Dars uchun YouTube video havolasi (unlisted ham mumkin) yoki brauzer ijro eta oladigan to‘g‘ridan-to‘g‘ri HTTPS MP4/WebM havolasi ishlatiladi. YouTube’da embedding yoqilgan bo‘lsin. Media upload endpointi yo‘q; JSON’da faqat URL/metadata qabul qilinadi.
3. Kamida bitta ko‘rinadigan, video havolali dars bo‘lganda **Marketplace’da nashr qilish**. Qoralama darslarni faqat kurs egasi preview rejimida ko‘radi.
4. O‘quvchi `/marketplace` ochiq katalogida yoki `/app/marketplace` ichida kursni topib, **Bepul yozilish**ni bosadi. Kirilmagan bo‘lsa login orqali o‘tadi. Qayta bosish enrollment’ni takrorlamaydi.
5. Kurs **Workspace → Mening kurslarim**da ko‘rinadi. Darslar bo‘lim va dars pozitsiyasi bo‘yicha tartiblanadi. Video tugaganda keyingi dars ochiladi; avtomatik ijroni brauzer bloklasa Play orqali davom ettiriladi.
6. Pleyer ko‘rish joyini taxminan 10 soniyada, pauza/seek, sahifa yashirilishi va chiqishda saqlaydi. Tugallash alohida saqlanadi va keyingi ko‘rish uni bekor qilmaydi. Videoni tashqi sahifada ko‘rish avtomatik kuzatilmaydi; **Darsni tugatdim** tugmasi bor.
7. Dars ostidagi savol-javobdan o‘quvchi va kurs egasi foydalanadi. Javoblar bir darajali, likes yo‘q. Ustoz javobi belgilangan. Savollar ko‘rinadigan sahifada 30 soniyada yangilanadi.

## Ruxsatlar va ma’lumotlar

`Enrollment.access_source=FREE` va `purchase=NULL` bepul kirishni bildiradi. Bu yozuvni faqat autentifikatsiyalangan o‘quvchi uchun server yaratadi. `PURCHASE` turi oldingi tasdiqlangan xarid, xaridor/kurs mosligi tekshiruvlarini saqlaydi. `REVOKED` enrollment’ni yangi bepul so‘rov qayta faollashtirmaydi. Kursni katalogdan olish `ARCHIVED` qiladi: oldingi o‘quvchilar kirishi saqlanadi.

Ochiq katalog faqat metadata va dars nomlarini qaytaradi. Video URL, progress va Q&A uchun faol enrollment yoki aynan shu kursning ustoz-egasi bo‘lish kerak. Boshqa ustoz kursni o‘zgartira olmaydi. Teacher, organization, narx, slug va access holatini mijoz tanlay olmaydi.

Progress `revision` orqali yoziladi. Ikki qurilma bir xil eski revision’dan yozsa, ikkinchisiga `409` va server snapshot’i qaytadi. Frontend oldinga siljigan pozitsiya hamda tugallashni birlashtirib qayta yuboradi. Internet uzilgandagi kichik progress outbox’i hisob/kurs/dars bo‘yicha browser’da saqlanadi va tarmoq qaytganda qayta yuboriladi; darsdan chiqilganda qolgan yozuvlarni ham ilova fonida hisob bo‘yicha qayta yuboradi. Bu to‘liq offline video/PWA keshini anglatmaydi.

## API chegaralari

- Katalog: `GET /api/catalog/courses/?q=&page=1`, `GET /api/catalog/courses/<id>/`; sahifada 12 ta, qidiruv ko‘pi bilan 100 belgi.
- Bepul yozilish: `POST /api/catalog/courses/<id>/enroll/` (`{}`).
- Ustoz: `GET/POST /api/teacher/courses/`, `GET/PATCH /api/teacher/courses/<id>/`.
- Nashr: `POST /api/teacher/courses/<id>/publication/` (`{"published": true/false}`).
- Bo‘lim: `POST .../sections/`, `PATCH .../sections/<id>/`.
- Dars: `POST .../sections/<id>/lessons/`, `PATCH .../sections/<id>/lessons/<id>/`.
- Kutubxona: `GET /api/learning/courses/?page=1`, kurs dasturi: `GET /api/learning/courses/<id>/`.
- Video va resume: `GET /api/learning/courses/<id>/lessons/<id>/`.
- Progress: `PUT .../lessons/<id>/progress/` (`revision`, `positionSeconds`, `durationSeconds`, `completed`).
- Q&A: `GET/POST .../lessons/<id>/questions/`; yangi root savollar boshida, cursor `after`; sahifada 20 ta.
- Javoblar: `GET .../questions/<id>/replies/?after=0`; alohida 20 talik cursor sahifasi, eskidan yangiga.

Kursda ko‘pi bilan 50 bo‘lim va 300 dars yaratiladi. Savol/javob 4000 belgidan oshmaydi. Videolarni server proxy qilmaydi; pleyer tashqi xizmatga bevosita ulanadi. Redis, Celery yoki WebSocket serveri talab qilinmaydi. Katalog qidiruvi kichik beta uchun chegaralangan title/summary substring qidiruvi; modeldagi PostgreSQL GIN indeks keyingi full-text qidiruv uchun qoladi.

## Deploy va tekshirish

`courses.0003` migratsiyasi bepul enrollment manbasi va progress revision/duration maydonlarini qo‘shadi. Oldingi enrollment’lar `PURCHASE` holatida qoladi, xaridlar va progress o‘chirilmaydi. Render build odatdagidek `python manage.py migrate` bajaradi.

Google frontend manzili `GOOGLE_FRONTEND_URL`dan olinadi (`https://anordesk.uz`); `GOOGLE_REDIRECT_URI` berilmasa shu manzilga `/api/auth/google/callback/` qo‘shiladi. Vercel `/api` va `/media`ni mavjud Render backendiga yo‘naltiradi; browser so‘rovlari joriy domen orqali ketadi. Oldingi Render dashboard env qiymatlari blueprint defaultini bosishi mumkin: haqiqiy qiymatlar yangi domen bilan mos bo‘lsin.

Tekshiruvlar: backend katalogidan `python manage.py test`; repo ildizidan `npm run build`, `npm run lint`, `node tests/learning.mjs` va boshqa `tests/*.mjs`. CI’da PostgreSQL 17 ishlatiladi, jumladan parallel enrollment/progress testlari ham bajariladi. Lokal SQLite tezkor tekshiruvlarda mumkin, lekin PostgreSQL-only testlar unda skip bo‘ladi.

Sinflar, kitob reader’i, Messenger va to‘lov integratsiyasi bu bosqichga kiritilmagan.
