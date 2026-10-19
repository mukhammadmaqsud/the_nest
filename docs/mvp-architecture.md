# AnorDesk MVP: model va modul chegaralari

Marketplace — hammaga ochiq e’lon qilingan kurslar katalogi. Workspace — shu foydalanuvchining tasdiqlangan xaridlari va NorPad/Timer kabi shaxsiy vositalari. Ochiq katalogdagi kursni ko‘rish uning videosiga kirish huquqini bermaydi. Oldingi brend nomini qaytarmaymiz: yozuvlar vositasi **NorPad**.

Bu o‘zgarish MVP uchun boshlang‘ich model/migratsiya poydevorini beradi. Teacher Panel, viewer, checkout, Q&A va Messenger HTTP API/React ekranlari alohida keyingi ishlar. Model yoki indeksning mavjudligi ushbu funksiyalar foydalanishga tayyorligini anglatmaydi.

## Modellar

| Modul | Model | Vazifasi |
| --- | --- | --- |
| `core` | `Organization` | Keyingi o‘quv markazlari uchun minimal nom/slug bog‘lanishi; tenant huquqlari va billing hali qurilmagan |
| `courses` | `CourseCategory`, `Course` | Ochiq katalog, ustozga tegishlilik, nullable organization, narx/valyuta, draft/published/archived |
| `courses` | `CourseSection`, `Lesson` | Kurs → tartiblangan bo‘lim → tartiblangan video dars; faqat tashqi HTTPS media URL |
| `courses` | `CoursePurchase` | Alohida checkout urinishlari; kurs narxi o‘zgarsa ham avvalgi xarid summasi/valyutasi saqlanadi |
| `courses` | `Enrollment` | O‘quvchi/kurs uchun bitta kirish huquqi, uni bergan xaridga bog‘langan |
| `courses` | `LessonProgress` | Kirish huquqi va darsga tegishli yagona ko‘rish holati/tugallash sanasi |
| `courses` | `LessonQuestion` | Darsdagi savol va bir darajali javoblar; likes/reactions yo‘q |
| `messaging` | `DirectConversation`, `Message` | Bitta ustoz–o‘quvchi juftligi va alohida, cursor bilan olinadigan matnli xabarlar |

Mavjud GoogleIdentity, User, Profile, Workspace va ularning ma’lumotlari qayta tuzilmaydi. Hozirgi `Profile.role` ustoz/o‘quvchi ajratishini saqlaydi. Yangi entity’lar UUID nusxalarini har joyda qo‘shish o‘rniga odatiy BigAutoField PK’dan foydalanadi. Chatdagi `client_id` esa aynan qayta yuborilgan xabarni takrorlamaslik uchun UUID.

## Marketplace va sotib olingan kontent

Ochiq katalogning metadata so‘rovi:

```python
Course.objects.published().select_related(
    'teacher__profile', 'category', 'organization',
).order_by('-published_at', '-id')
```

`published()` faqat e’lon qilingan va nashr sanasi kelgan kurslarni qaytaradi. Katalog serializer’i faqat title, summary, cover, narx va ustozning ochiq ma’lumotlarini beradi; dars `video_url`larini yoki foydalanuvchi modelining barcha maydonlarini chiqarmaydi.

PostgreSQL qidiruvi uchun title/summary bo‘yicha `simple` konfiguratsiyali qisman GIN indeks bor. Bu tilga bog‘liq stemming’siz o‘zbekcha/ruscha/inglizcha so‘zlarni indekslaydi; typo/fuzzy yoki semantik qidiruv emas. Katta description, chat va videolar indeksga kiritilmaydi.

```python
from django.contrib.postgres.search import SearchQuery, SearchVector

Course.objects.published().alias(
    search_document=SearchVector('title', 'summary', config='simple'),
).filter(search_document=SearchQuery(query, config='simple'))
```

Qidiruv matni uzunligi hamda natija sahifasi API’da chegaralanadi. Postgres uchun GIN migratsiyasi SQLite’da faqat model state’ini saqlab, SQL operatsiyasini o‘tkazib yuboradi. SQLite bu qidiruv API’sini bajarmaydi; uning haqiqiy testi PostgreSQL’da ishlaydi.

Workspace’dagi “Mening kurslarim” so‘rovi:

```python
Enrollment.objects.accessible_to(request.user).select_related(
    'course', 'course__teacher__profile',
)
```

Bu queryset `ACTIVE` enrollment, `PAID` xarid, ayni xaridor va ayni kurs mosligini tekshiradi. Pending, failed, cancelled yoki refunded xarid kirish huquqini bermaydi. `ARCHIVED` kurs katalogdan chiqadi, oldingi tasdiqlangan xaridni avtomatik bekor qilmaydi. Dars viewer, progress va Q&A endpointlari ham shu kirish tekshiruvini bajarishi kerak. Ustozning o‘z kursini boshqarish huquqi esa alohida owner tekshiruvidir.

`CoursePurchase` to‘lov provayderiga integratsiya emas. Keyingi to‘lov service’i quyidagilarni bajaradi:

- Checkout narxi/valyutasini serverdagi kursdan oladi; keyin ushbu snapshotni mijoz o‘zgartira olmaydi.
- Provayder callback imzosi, receipt, summa va valyutani tekshiradi. Mijoz yuborgan `status=PAID` hech qachon qabul qilinmaydi.
- Tasdiqlash va enrollment berishni bitta DB transaction’da, takroriy callback’larni xavfsiz qayta ishlaydigan qilib bajaradi. Provider/reference uniqueness bitta receipt’ni ikki xaridda ishlatishni to‘xtatadi.
- Qaytarilgan xaridni saqlab qoladi. Qayta xaridda o‘sha enrollment’ni yangi tasdiqlangan purchase’ga bog‘lab, oldingi buyurtma va progress tarixini yo‘qotmaydi.
- Narxi nol bo‘lgan kurs uchun ham server tasdiqlagan yozuv kerak; narxning o‘zi yoki frontend flag’i kirish huquqi emas.

## Teacher Panel, darslar va Q&A

Har bir yozish endpointida `request.user.profile.role == TEACHER` va `course.teacher_id == request.user.id` tekshiriladi. `limit_choices_to` admin/model validatsiyasiga yordam beradi, lekin ruxsat tizimining o‘rnini bosa olmaydi. `Organization` MVP yozish API’sida server boshqaradigan `null` bog‘lanish bo‘ladi; istalgan organization ID’sini yuborish orqali ustoz markazga kurs qo‘sha olmaydi.

Dars viewer tartibi `section__position`, `position`, `id` bo‘yicha. Bir bo‘lim ichida dars pozitsiyasi, bir kurs ichida bo‘lim pozitsiyasi takrorlanmaydi. Reorder service’i o‘zgartirishlarni transaction ichida vaqtinchalik bo‘sh pozitsiyalar orqali bajaradi; o‘rtadagi uniqueness xatosi sabab yarim tartib qolmasligi kerak.

Q&A yozish/o‘qishda ustoz-owner yoki tasdiqlangan enrollment tekshiriladi. Parent ayni darsdagi root savol bo‘ladi. Teacher reply ham oddiy author bilan saqlanadi; kim ustoz ekanini Course.teacher belgilaydi. Hidden root va uning javoblari oddiy foydalanuvchi ro‘yxatiga chiqmaydi. Root savollar va reply’lar alohida chegaralangan sahifalarda olinadi; barcha javoblarni unbounded nested JSON qilib yubormaymiz.

Model `clean()` cross-row moslikni (progress kursi, savolning parent’i, chat sender’i) tekshiradi. Django `save()`/`bulk_create()` buni avtomatik chaqirmaydi: yozish service’lari ushbu qoidalarni serializer/service validatsiyasi va transaction’da bajarishi shart. MaxLengthValidator’lar TextField qiymatlariga ham aniq qo‘yilgan; xabar/savol 4000 belgidan, kurs description 20000 belgidan oshmaydi.

## Messenger

```python
threads = DirectConversation.objects.for_member(request.user).order_by('-last_activity_at', '-id')
messages = Message.objects.for_member(request.user).filter(
    conversation_id=conversation_id, id__gt=after_id,
).order_by('id')[:50]
```

Yangi thread ochishda qabul qiluvchining ochiq va faol profili, ustoz–o‘quvchi rollari tekshiriladi. Mavjud yozishmalar har ikkala qatnashchiga tegishli; boshqa foydalanuvchi thread ID’sini bilsa ham kirish huquqiga ega emas. Sender har doim `request.user`dan olinadi. POST’da client yaratgan `client_id` UUID qabul qilinib, shu sender/thread uchun bir xil kalit bilan qayta yuborish yangi xabar yaratmaydi.

Xabar saqlash service’i conversation `last_activity_at` qiymatini ham shu transaction’da oldinga yangilaydi (masalan `Greatest` bilan); oddiy `Message.save()` buni yashirin signal orqali bajarmaydi. Inbox sahifasi ikki FK/oxirgi faollik indekslaridan, xabarlar esa `(conversation, id)` indeksidan foydalanadi. Oxirgi xabar preview’i kerak bo‘lsa, cheklangan inbox sahifasiga Subquery qo‘shiladi; har thread uchun alohida so‘rov yuborilmaydi.

MVP’da ochiq thread taxminan 5 soniyada, inbox taxminan 30 soniyada yangilanadi. Tab yashirin yoki internet yo‘q bo‘lsa polling to‘xtaydi; qaytganda cursor’dan davom etadi. Bular API/UI bosqichidagi sozlamalar, hozir background polling worker qo‘shilmadi.

## Render/Neon resurslari

- Endpointlar odatda 20–50 yozuv, eng ko‘pi 100 yozuv oladi. Comments/messages uchun cursor pagination, katalog uchun `(published_at, id)` bo‘yicha barqaror sahifalash ishlatiladi. Har poll’da katta `COUNT(*)` yoki butun chat tarixi olinmaydi.
- `select_related`, sahifaga cheklangan `prefetch_related`/Subquery bilan N+1 so‘rovlar cheklanadi. Serializerlar `.all()` bilan butun bo‘lim/progress/xabar daraxtini ochib yubormaydi.
- Pul uchun `DecimalField`; narx, status, tartib, receipt, enrollment, progress va xabar retry uniqueness qoidalari DB constraint’lari bilan himoyalangan. Rol va cross-row ruxsatlar API/service’da ham tekshiriladi.
- Yangi MVP modellarida video/PDF/image binary yoki base64 yo‘q. Media — tashqi HTTPS URL; server video transcode/proxy qilmaydi. Mavjud Profile.avatar ImageField ham DB’da fayl baytlarini emas yo‘lini saqlaydi; yangi upload flow tashqi storage bilan alohida birlashtiriladi.
- Tashqi URLning o‘zi pulli videoni himoyalamaydi: private video hosting, ruxsat etilgan embed provayderlari yoki qisqa muddatli signed URL kerak bo‘lishi mumkin. API foydalanuvchi bergan URL’ni server orqali o‘zboshimcha yuklab olmaydi.
- Redis, Celery, Channels/WebSocket worker, qo‘shimcha search server qo‘shilmadi. PostgreSQL indekslari faqat zarur access yo‘llariga qo‘yilgan. Chat/progress NorPad/Timer Workspace JSON’iga yig‘ilmaydi.

## React modullari

Keyingi ekranlar mavjud `src/lib/api.ts` orqali Google/JWT/CSRF transportidan foydalanadi:

- `modules/marketplace`: auth talab qilmaydigan katalog, qidiruv va kurs tafsilotlari.
- `modules/courses`: `Mening kurslarim`, ruxsatli viewer, progress, dars Q&A.
- `modules/teacher`: ustozga tegishli kurs CRUD, darslar tartibi, o‘quvchilar va javoblar.
- `modules/messenger`: inbox, active thread, cursor/polling va idempotent send.
- Sidebar/hamburger va quick-access bar bitta tool registry’dan ikonka/route nomlarini oladi. Drag-and-drop faqat saralangan tool ID’larini saqlaydi; kurslar va chat yozuvlarini layout preferences ichiga kiritmaydi. Preference persistence nav/UI bosqichida alohida qo‘shiladi.

Har domenning API DTO/so‘rovlari o‘z `api.ts` faylida, component/local holati shu modulda saqlanadi. UI’dagi yashirilgan tugma xavfsizlik tekshiruvi emas. Public katalog DTO’si va ruxsatli lesson DTO’si alohida.

`/app` — Bosh sahifa (`modules/dashboard/Dashboard`): mavjud Timer statistikasi, muntazam o‘qish banneri, tezkor amallar, so‘nggi yozuvlar va “Darslarni davom ettirish”. `/app/workspace` — alohida `modules/workspace/WorkspaceHome`: Mening kurslarim/sinflarim/kitoblarim kartalari. `lib/workspaceNavigation.ts` tartibi aynan Bosh sahifa → Workspace → NorPad → Timer → Messenger → Marketplace; vositalar `/app/norpad`, `/app/timer`, `/app/messenger`, `/app/marketplace` manzillarida. Desktop hamda mobil menyu bitta ro‘yxatdan foydalanadi. Mobil quick-access’da birinchi to‘rtta band bor. “Menyu” ustida ochiladigan ixcham popover faqat unda yo‘q bandlarni — Messenger, Marketplace va Profil’ni ko‘rsatadi. Ular o‘ng–chap–o‘ng joylashib, pastdan yuqoriga ketma-ket ochiladi va teskari tartibda yopiladi; fonni qoraytirmaydi. `prefers-reduced-motion` holatida animatsiyalar o‘chadi. Tashqariga bosish, Escape, menyuni qayta bosish yoki sahifani almashtirish uni yopadi. Eski `/norpad`, `/timer`, `/messenger`, `/courses` yo‘llari query/hash bilan yangi manzillarga redirect bo‘ladi. Yaqindagi yozuv havolasi `?note=<id>` orqali mobil muharrirni darhol ochadi.

`GET /api/learning/recent/` haqiqiy `LessonProgress.updated_at` bo‘yicha har tasdiqlangan kursning oxirgi e’lon qilingan darsini, eng ko‘pi to‘rtta kursni bitta query’da qaytaradi. Sotib olinmagan, qaytarilgan, bekor qilingan, draft/future yoki boshqa hisobga tegishli kontent chiqmaydi; kursni katalogdan arxivlash mavjud paid access’ni bekor qilmaydi. Home’dagi karta `/app/workspace?course=<id>&lesson=<id>#workspace-courses` ga olib boradi. Workspace `GET /api/learning/courses/<course_id>/lessons/<lesson_id>/` orqali ruxsatni qayta tekshirib, dars nomi, saqlangan pozitsiya va HTTPS tashqi video havolasini ko‘rsatadi. Bu GET’lar progress yoki oxirgi kirish vaqtini o‘zgartirmaydi: to‘liq lesson viewer keyinchalik progress yozish service’ini ishlatadi. Xatolik holati bo‘sh ro‘yxatga almashtirilmaydi; foydalanuvchi retry qila oladi. Sinflar Stage 2’da bo‘lgani sabab hozir sinf tarixi yoki soxta kurslar yaratilmaydi; frontend DTO/link turi keyingi class manbasini qabul qilishga tayyor.

`/app/marketplace` — katalog uchun bo‘sh boshlang‘ich ekran. Messenger o‘quvchi uchun `/app/messenger`, ustoz uchun `/teacher/messenger` manzilida boshlang‘ich sahifa sifatida ochiladi. Chat yuborish, kontaktlar/polling, checkout, sinf obunasi va kitob reader’i hali ulanmagan.

Mobil interfeys matni tasodifan tanlanmasligi uchun global `user-select: none` ishlatiladi. Input, textarea va NorPad muharririda matn tanlash saqlanadi. Kurs tavsifi ekranini yaratganda o‘qiladigan matn konteyneriga `course-description` klassini qo‘ying: uning formatlangan matnini tanlash va nusxalash mumkin, ichidagi tugmalar esa UI sifatida qoladi.

## Stage 2 uchun tayyor chegaralar

`Organization` va nullable Course.organization markazga tegishlilikni keyin qo‘shish imkonini beradi. Lekin FK’ning o‘zi tenant isolation emas: Stage 2’da membership, rollar va organization bo‘yicha scope qoidalari alohida joriy qilinadi. Classes, subscriptions, class news/discussions, voice rooms, PDF reading progress va AI hozir yaratilmagan; ular User/Organization/Course bilan yangi bog‘lanishlar orqali ulanadi. Qo‘shimcha migratsiyalar bo‘ladi, mavjud xarid, chat va yozuv jadvallarini buzib qayta tuzish maqsad qilinmaydi.

## Tekshiruv va migratsiya

Repo ildizidan:

```bash
.venv/bin/python backend/manage.py check
.venv/bin/python backend/manage.py makemigrations --check --dry-run
.venv/bin/python backend/manage.py migrate
```

Virtual muhitni faollashtirgach, barcha backend testlarini **backend katalogidan** ishga tushiring; repo ildizidagi labelsiz discovery backend’ni topmasligi mumkin:

```bash
cd backend
python manage.py test
```

PostgreSQL testida DATABASE_URL’ni vaqtinchalik, test DB yaratish huquqi bo‘lgan bazaga bering. SQLite umumiy constraint/validation testlarini bajaradi, PostgreSQL-only qidiruv testi esa skip bo‘ladi. Ishlab turgan production bazani test uchun ishlatmang. `core.0009`, `courses.0001/0002`, `messaging.0001` yangi jadvallar/indekslarni qo‘shadi, mavjud foydalanuvchi va Workspace satrlarini qayta yozmaydi.
