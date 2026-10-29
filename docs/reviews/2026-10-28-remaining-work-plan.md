# AnorDesk — keyingi ishlar rejasi

2026-10-28. Foydalanuvchi ishni davom ettirishga ko‘rsatma berdi. Ustoz rejimi pauzada; shaxsiy Gemini kaliti, limit va Beta izohlari qo‘shimcha talabga kiritildi.

Joriy implementatsiya va tekshiruv chegaralari: [O‘quvchi beta relizi](../student-beta-release.md).

## Yangilangan doira — faqat o‘quvchi

- Foydalanuvchining keyingi qarori: ustoz rejimi vaqtincha to‘xtatiladi. Hozirgi reliz rejasi faqat o‘quvchi rejimiga qaratiladi.
- Ustozning o‘quvchilar sahifasi, kurs yaratish va boshqa ustoz imkoniyatlarini rivojlantirish hozirgi bajarish navbatidan chiqarildi. Boshlangan ustoz qoralamasi keyingi o‘quvchi reliziga kiritilmasin.
- Amaldagi kodda yangi ustoz registratsiyasi `TEACHER_REGISTRATION_OPEN=0` orqali yopiladi. Bu mavjud ustoz hisoblarining kirishini avtomatik yopmaydi.
- **Kod va mahalliy testlarda bajarildi:** faqat o‘quvchi kirishini backend, Google callback, parol login, refresh/avvalgi sessiyalar va frontend route darajasida izchil qo‘llash. Mavjud ustoz hisoblari va ma’lumotlari o‘chirilmasin yoki o‘quvchiga jim aylantirilmasin; tegishli tushuntirish bilan vaqtincha kirishi yopilsin. Owner console vakolatiga ehtiyotsiz ta’sir qilmaslik.
- Kirish cheklovi chiqarildi va server teacherModeEnabled=false qaytarishi tekshirildi. `989a6b7` CI: 299 backend testi va 29 frontend test fayli muvaffaqiyatli. Keyingi UI soddalashtirish relizi alohida kuzatiladi.

## Joriy holat

- 2026-10-29 qo‘shimchasi: foydalanuvchi avtomatik zaxiralashni va NorPad/Timer offline rejimini tasdiqladi. Alohida yopiq Supabase bucket’ga kunlik tekshirilgan arxiv, retention va xususiy status; production app-shell cache, per-account cold offline qayta ochish va online sessiya tekshiruvdan keyin merge implementatsiya qilindi. Tafsilotlar `docs/student-beta-release.md`da. Production backup’ning birinchi haqiqiy muvaffaqiyat receipt’i tashqi tekshiruv bo‘lib qoladi; local storage bunday receipt o‘rnini bosmaydi.

- Avvalgi hisob boshqaruvi relizi: `30b8b61` — xususiy paneldan hisob va bog‘langan ma’lumotlarni butunlay o‘chirish. Shu relizdagi 283 backend testi va CI muvaffaqiyatli o‘tgan.
- Quyidagi ishlar implementatsiya qilindi va mahalliy tekshirildi. Kodning chiqarilishi CI va jonli tekshiruv bilan kuzatiladi; tashqi servis tasdiqlari alohida qoladi.
- AI kunlik hisob modellari va `0023` migratsiyasi, qolgan so‘rovlar/Beta, session-only shaxsiy Gemini kaliti, yengil workspace revision so‘rovi, owner paneli uchun baza diagnostikasi/zaxira nusxa implementatsiya qilindi. Ustoz sahifasi qoralamasi relizdan chiqarildi.
- Oldingi qoralamadagi build xatolari hal qilindi. 298 backend testi o‘tgan; xavfsiz restore command va oxirgi o‘zgarishlar tegishli testlar/CI bilan qayta tekshiriladi. Nusxa alohida bazaga tiklandi; UI 1440/1024/768/390px’da ko‘rildi.
- Ish davom etmoqda. CI va jonli tekshiruvdan keyingina reliz bajarildi deb belgilanadi. Tashqi DB/backup, jismoniy qurilma va Search Console natijasiga ulanish hali yo‘q.

## 1. RuddyAI — har bir hisobga 10 ta so‘rov

Talab: bitta odam ko‘pi bilan 10 ta so‘rov yuborishi mumkin. Boshlang‘ich talqin — **bir hisobga kuniga 10 ta**, mavjud kunlik siyosatga mos. Foydalanuvchi boshqa davr belgilasa, shu asosda o‘zgartiriladi.

- Limitni server va baza darajasida saqlash: refresh, qayta kirish, server/Redis restarti yoki ikkinchi qurilma hisobni nollamasin.
- NorPadga eksport, pin/unpin va tarixni o‘qish AI so‘rovi hisoblanmasin.
- Yangi suhbat yoki boshqa rejim/URL bilan limitdan o‘tib bo‘lmasin. Bir xil yakunlangan `requestId`ni qayta o‘qish ikkinchi marta hisoblanmasin.
- Parallel so‘rovlar bilan 11-chi provider chaqirig‘i bajarilmasin. Xato, rollback va qayta urinishlar hisobi tekshirilsin.
- Interfeysda qolgan so‘rovlar, limit tugagani va yangilanish vaqti aniq ko‘rsatilsin. Kunlik, qisqa muddatli va umumiy xizmat limitlari alohida tushuntirilsin.
- Mavjud umumiy kunlik budjet chegarasi (default 200) alohida himoya sifatida qoladi. Uni oshirish alohida budjet qarori; 100 kishining har biriga 10 ta javob kafolati deb ko‘rsatilmaydi.
- Hozirgi UTC yangilanish vaqti yoki Toshkent vaqti bilan yangilanish tanlovi hujjatlashtirilsin; davr jim o‘zgartirilmasin.

Tayyor mezoni: ikki qurilma/parallel so‘rov, restart, yangi kun, 10/11-so‘rov, hisoblar izolyatsiyasi va idempotent tarix bilan testlar; mobil/desktop ko‘rik.

## 2. Asosiy baza va zaxira nusxa

- Production baza PostgreSQL yoki SQLite ekanini aniq tasdiqlash. Supabase avatar storage’i asosiy baza bilan aralashtirilmasin.
- Xususiy owner panelida xavfsiz diagnostika: baza turi va xizmatlar sozlanganligi; ulanish URL/parol/API kalitlari chiqarilmasin.
- Mavjud production ma’lumotlarini ko‘chirmasdan baza sozlamasini o‘zgartirmaslik. SQLite aniqlansa, avval nusxa, so‘ng saqlangan ma’lumotlar bilan PostgreSQL’ga ko‘chirish rejasi.
- Izchil baza snapshot’ini olish; savat va boshqa yumshoq o‘chirilgan yozuvlarni ham kiritish. Login sessiyalari/tiklash ruxsatlari tiklanganda qayta jonlanmasin.
- Nusxani faqat verified owner yuklab ola olsin; CSRF, private/no-store, maxfiy fayl huquqlari va checksum tekshirilsin.
- Baza nusxasiga avatar fayllari va tashqi videolar kirmasligini tushuntirish. Storage fayllari uchun alohida zaxira tartibi kerak.
- Alohida bo‘sh sinov bazasiga tiklash, yozuvlar soni/aloqalari va asosiy funksiyalarni tekshirish. Jonli bazaga sinov tiklashi bajarilmasin.
- Production nusxasi, tashqi xususiy saqlash joyi, avtomatik jadval va retention alohida tasdiqlansin. Paneldan qo‘lda yuklab olish avtomatik backup o‘rnini bosmaydi.

Tasdiq: egasi yangi xususiy diagnostika sahifasidan production bazasi PostgreSQL ekanini yubordi. Render/baza boshqaruvi bu sessiyaga ulanmagan. Avtomatik offsite nusxa va production backup/restore bajarildi deb da’vo qilinmasin.

## 3. Sinxronlash va server yuki

- To‘liq workspace ma’lumotlarini tez-tez yuklash o‘rniga account-scoped yengil revision endpoint.
- O‘zgarish bo‘lsa to‘liq snapshot; faol oynada kamroq, idle oynada yanada kamroq tekshirish; yashirin oynada keraksiz GET to‘xtasin.
- Saqlanmagan o‘zgarishlarni yuborish, offline outbox, logout flush, ikki qurilma conflict/merge va yangi hisobga kechikkan javob o‘tmasligi saqlansin.
- In-flight so‘rovlar navbat bo‘lib ko‘paymasin. Eski backendda revision endpoint yo‘q bo‘lsa mos fallback ishlasin.
- GET uchun workspace qatorini keraksiz bloklashni kamaytirish.

Tayyor mezoni: yangi revision API himoya/testlari, frontend polling/visibility testlari, ikki qurilma va offline tekshiruv, alohida muhitda oldingi/yangi trafik solishtiruvi.

## 4. Kurslar va ustoz bo‘limi — vaqtincha to‘xtatilgan

Quyidagi ustoz ishlari kelajak uchun saqlangan; hozirgi o‘quvchi relizining bajarilmagan vazifalari qatoriga kirmaydi.

- Ustozning bo‘sh o‘quvchilar sahifasini faqat o‘z kurslariga yozilgan o‘quvchilar, kurs nomi, tugallangan darslar va so‘nggi faoliyat bilan to‘ldirish.
- Qidiruv, pagination, loading/error/empty holatlar va mobil ko‘rinish.
- Maxfiy profil ma’lumotlarini ochmaslik; email/telefon/boshqa ustozning o‘quvchilari chiqmasin. Qidiruv yashirin profil ismi orqali ma’lumot sizdirmasin.
- Holat yozilish faolligini aniq bildirsin; pulli kurs kirish huquqini faqat `status`dan taxmin qilmaslik.
- Tayyor bo‘lmagan sinf/kitob teaserlarini Workspace’dan olib tashlash taklifi qoralamada boshlangan. Bu sinflar yoki kitob reader’i amalga oshirildi degani emas. Ularning to‘liq funksiyalari alohida doira va mezonlarga ega bo‘lishi kerak.
- Haqiqiy kurs kontenti egasi tomonidan tayyorlanadi; demo yoki uydirma kurslarni production’ga qo‘shmaslik.

Tayyor mezoni: teacher/student/anonymous permission testlari, boshqa ustozdan izolyatsiya, maxfiy profil, progress va pagination; mobil/desktop ko‘rik.

## 5. Haqiqiy telefonda ilovani tekshirish

- Android’da o‘rnatish → login → ichki sahifa → logout → Back/root ketma-ketligi.
- Oddiy brauzer root’i landingni ochishi; standalone ilova landingga qaytmasligi.
- Chrome Desktop site yoqilgan/o‘chirilgan holatlar, orientatsiya, pinch/zoom, klaviatura va touch-scroll.
- iOS tekshiruvi imkon bo‘lsa alohida.
- Brauzer/OS boshqaradigan desktop-site va accessibility zoom cheklovlarini sayt to‘liq bekor qila oladi deb va’da bermaslik.

Tashqi bog‘liqlik: jismoniy qurilma sinovi egasi bilan bajariladi. Emulyatsiya haqiqiy qurilma tekshiruvi o‘rniga yozilmasin.

## 6. Google qidiruvi va pilot

- Search Console’da ownership va indexing request oldin muvaffaqiyatli yuborilgan; joriy URL Inspection natijasi tekshirilsin.
- Jonli canonical, crawlable HTML, robots, sitemap va verification tekshiruvi. Bir xil indekslash so‘rovini qayta-qayta yubormaslik.
- Google natijasida chiqish va reytingni kod/deploy bilan kafolatlamaslik.
- 5–10 haqiqiy foydalanuvchi bilan Google kirish, yozuv saqlash/qayta ochish, Messenger, haqiqiy RuddyAI javobi va limit.
- So‘ng 10–20 kishilik pilot; keyin jami 100 kishilik beta. Free serverdagi cold start, xatolar va foydalanish kuzatilsin.
- Kuchliroq/paid serverga o‘tish mavjud reja bo‘yicha alohida; hozir hech qanday pulli resurs buyurtma qilinmagan.

## Davom etish tartibi

1. Git holati va shu rejani o‘qish; mahalliy qoralamani qayta ko‘rib chiqish.
2. Faqat o‘quvchi kirishi siyosatini barcha auth/sessiya yo‘llari bo‘yicha bajarish; ustoz qoralamasini reliz doirasidan ajratish.
3. AI limiti + ma’lumot saqlanishi; sinxronlash; baza nusxasi va tiklash sinovi. Ustoz rejimi ustida ishlanmaydi.
4. Build/lint/migratsiyalar, zarur frontend/backend testlar, mobil/desktop ko‘rik.
5. Kod va tashqi tekshiruvlarni alohida holat bilan qayd qilish; bajarilmagan bandni tugadi deb belgilamaslik.
6. Foydalanuvchi ishni davom ettirgach yakunlangan o‘zgarishlarni chiqarish va jonli tekshiruv.
