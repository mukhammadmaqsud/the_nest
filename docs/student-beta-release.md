# O‘quvchi beta relizi

## Kirish siyosati

Hozir faqat o‘quvchi rejimi ochiq. `TEACHER_MODE_ENABLED` default `0`; yangi ustoz registratsiyasi shu flag va `TEACHER_REGISTRATION_OPEN` birga yoqilgandagina ochiladi. Password/Google kirishi, avvalgi access/refresh tokenlari va Messenger WebSocket tekshiruvlari pauzani hisobga oladi. Ustoz hisoblari, rollari, kurslari va shaxsiy ma’lumotlari o‘zgartirilmaydi. Frontend eski teacher sessiyasi bo‘lsa pauza izohi va chiqish amalini ko‘rsatadi.

Verified Google owner uchun xususiy boshqaruv konsoli alohida ishlaydi. Bu istisno ustozning oddiy platforma API’lariga kirishini ochmaydi. Ustoz rejimini keyin ochish alohida reliz: frontend pauza ekranini ham muvofiqlashtirish kerak.

## RuddyAI limiti va shaxsiy kalit

- AnorDesk kaliti bilan bitta hisobga kuniga ko‘pi bilan **10 ta provider urinish**. Pastroq server limiti bo‘lsa, haqiqiy qiymat ko‘rsatiladi; yuqori env qiymati 10 dan oshira olmaydi.
- Kun UTC 00:00 da yangilanadi (Toshkent 05:00). Asosiy composer’da kichik qolgan/jami hisoblagich bor. To‘liq limit, reset vaqti, shaxsiy kalit, Beta va maxfiylik ma’lumoti RuddyAI yon panelining «Sozlamalar» ko‘rinishida. API maydoni ham shu panel ichida ochiladi; alohida modal yoki asosiy sahifada izohlar devori yo‘q.
- Kunlik foydalanuvchi va umumiy hisob bazada, row-lock va unique constraint bilan saqlanadi. Redis qayta ishga tushishi hisobni nollamaydi. Oldingi Redis hisoblari dastlab ko‘chiriladi; limitga yetgan hisob ham qayta nollanmaydi.
- Umumiy `RUBY_AI_GLOBAL_DAILY_LIMIT` default 200 bo‘lib qoladi. Bu xarajat himoyasi: har bir 100 foydalanuvchiga albatta 10 tadan javob kafolati emas. Avtomatik budjet oshirilmaydi.
- Tezlik himoyasi ikkala rejimda ham 3/minute. Provider xatolari yuborilgan urinish hisoblanadi; noto‘g‘ri input, pin, eksport, tarix va bir xil tugallangan request ID’ni qayta o‘qish hisoblanmaydi.
- **O‘z API kalitim** faqat Gemini kalitini qabul qiladi. Shaxsiy rejim platformaning kunlik 10 ta limiti va umumiy AI budjetini ishlatmaydi. Google loyihasining narxi, model ruxsati va kvotasi amal qiladi. Noto‘g‘ri kalitda AnorDesk kalitiga yashirin fallback yo‘q.
- Kalit React/Zustand’ning persist qilinmaydigan sessiya xotirasida; reload/logout/account switch’da tozalanadi. Faqat study POST’ida `X-Ruddy-API-Key` header’i bilan serverga, keyin fixed HTTPS Gemini endpoint’iga beriladi. URL, prompt/history, DB, local/sessionStorage va ilova loglariga yozilmaydi. Backend tashqi URL yoki model tanlashni mijozga bermaydi.
- `RUBY_AI_ENABLED=0` ikkala rejimni ham o‘chiradi. Platforma kaliti bo‘lmasa, lekin xizmat yoqilgan bo‘lsa, shaxsiy kalitdan foydalanish mumkin.
- UI’da Beta va o‘qishga moslanganligi aytiladi. Mahsulot Gemini’ni server yo‘riqnomalari bilan ishlatadi; model alohida fine-tune qilingan yoki AnorDesk tomonidan o‘qitilgan deb da’vo qilinmaydi.

## Server yuki

2026-10-29: login/qidiruv spam’i uchun umumiy atomik Redis budjetlari, erta middleware, parol/Google parallel ishlov chegaralari va frontend `Retry-After` qo‘shildi. Aniq limitlar, failover va proxy/edge cheklovlari: [So‘rovlarni cheklash](request-protection.md).

`GET /api/workspace/revision/` faqat shu hisob revision’ini qaytaradi, `private, no-store`. Oddiy GET qatorni `FOR UPDATE` bilan bloklamaydi. Frontend faol oynada taxminan 10–12 soniyada yengil revision tekshiradi; o‘zgarish bo‘lsagina to‘liq workspace oladi. Bir daqiqadan ko‘p idle holatda tekshiruv oralig‘i taxminan bir daqiqa. Hidden oynada remote polling yo‘q; saqlanmagan mahalliy o‘zgarishlar yuborilishda davom etadi. Fokus/online qaytganda darhol tekshiriladi. Eski backendning 404/405 javobida to‘liq GET fallback bor; konfliktlar, outbox, logout flush va hisob izolyatsiyasi saqlanadi.

## Baza va nusxa

Xususiy panel: `/api/auth/owner-console/system/`. Baza turi va konfiguratsiya mavjudligini ko‘rsatadi; credential yoki connection URL chiqarmaydi. Bu provider, uptime yoki avtomatik backup tasdig‘i emas. Production SQLite bo‘lsa, mavjud ma’lumotni ko‘chirmasdan DATABASE_URL’ni almashtirmang.

Paneldagi tasdiqlangan POST izchil, siqilgan `.json.gz` data nusxani beradi. PostgreSQL’da repeatable-read/read-only snapshot, yumshoq o‘chirilgan yozuvlar ham kiritiladi. JWT revocation ID’lari saqlanadi, raw JWT’lar maskalanadi; qurilma, brauzer sessiyasi va parol tiklash proof’lari ko‘chirilmaydi. Bu shaxsiy ma’lumotli fayl: tashqi xususiy joyda saqlanadi. Profil rasmi fayllari va tashqi videolar alohida storage’da qoladi. Fayl tayyorlanishi admin tarixiga yoziladi; yuklab olish to‘liq tugagani yoki tashqi nusxa saqlangani taxmin qilinmaydi.

CLI, backend katalogidan:

```bash
python manage.py backup_database --output /private/backups/anordesk-YYYYMMDD.json.gz
```

Fayl va `.sha256` 0600 huquqi bilan yaratiladi; mavjud fayl qayta yozilmaydi.

2026-10-29: avtomatik offsite zaxiralash qo‘shildi. Render ASGI serverida `DATABASE_BACKUP_ENABLED` default `1`; boshqa muhitlarda default `0`. Jadval boshqaruv buyruqlari, migratsiya yoki testlarda ishga tushmaydi. Mavjud server-only Supabase kaliti bilan `anordesk-backups` **alohida yopiq bucket** yaratiladi/tekshiriladi; avatar yoki public bucket ishlatilsa upload rad etiladi. Yangi pulli resurs buyurtma qilinmaydi; Supabase loyihasining mavjud storage/egress limiti amal qiladi.

- Birinchi tekshiruv startup’dan 30 soniya keyin, keyingilari 15 daqiqada. Har UTC kuniga bitta muvaffaqiyatli nusxa; database lease parallel server jarayonlarini to‘sadi. Xatoda keyingi tekshiruv qayta urinadi.
- Render Free uxlaganda vaqt bo‘yicha kafolat yo‘q. Server qayta uyg‘onsa o‘tkazib yuborilgan kunni ushlaydi; o‘sha kunlarning eski holatlari qayta yaratilmaydi. Mustaqil cron/always-on rejim keyingi hosting qarori bo‘lishi mumkin.
- `.json.gz` TLS orqali yuboriladi; qayta yuklab o‘qishdagi SHA-256/hajm tekshiruvidan keyin `.sha256` yoziladi va bazada muvaffaqiyat receipt’i saqlanadi. Nusxa 50 MB’dan katta bo‘lsa upload rad etiladi va owner status’da xato ko‘rinadi.
- `DATABASE_BACKUP_RETENTION_DAYS=14` (kamida 7). So‘nggi kamida 7 ta tekshirilgan nusxa himoyalanadi. Eski fayllarni o‘chirish faqat yangi nusxa tasdiqlangandan keyin va faqat shu backup prefix’ida ishlaydi. Xato avvalgi yaxshi nusxalarni o‘chirmaydi.
- Xususiy `/system/` sahifasida oxirgi urinish, tekshirilgan nusxa vaqti, hajm, checksum, stale/xato va «Hozir zaxiralash» bor. POST verified owner/CSRF himoyasida. Muvaffaqiyatli vaqt ko‘rinmaguncha production offsite nusxa bor deb da’vo qilinmasin.
- Operator kerak bo‘lsa `python manage.py backup_database --offsite` bilan ham ishga tushira oladi. Tiklash uchun Supabase yopiq bucket’dan arxiv va sidecar’ni serverdan tashqariga olib, quyidagi command ishlatiladi. Ochiq/signed download URL yaratilmaydi.

Backup foydalanuvchi ma’lumotlari va parol **hash**larini o‘z ichiga oladi; server parollari yoki raw JWT/API kalitlari yo‘q. Butunlay o‘chirilgan hisob oldingi nusxalarda retention tugaguncha bo‘lishi mumkin. Bu avatar/video fayllari uchun zaxira emas.

## NorPad va Timer offline

- Production worker faqat build manifest’dagi aniq public JS/CSS/static asset’lar va bo‘sh `app-shell.html`ni CacheStorage’ga oladi. API/auth javoblari, user rasmlari, Messenger xabarlari va tokenlar cache’ga olinmaydi. Noto‘liq yangi build oldingi ishchi worker/cache’ni almashtirmaydi.
- Hisobga kirib workspace yuklanganidan keyin shu qurilmada qayta ochish ishlaydi. Faqat oxirgi online tasdiqlangan **o‘quvchi** uchun minimal local identity bor; 7 kun online tekshiruv bo‘lmasa ishlatilmaydi. Bu API credential emas: offline holatda `isAuthenticated=false`, token yo‘q va server so‘rovlari refresh/CSRF’dan tashqari bloklanadi.
- Account-scoped server base va mavjud outbox orqali NorPad yaratish/tahrirlash, daftar/rang/tartib o‘zgarishlari va Timer sozlama/mashg‘uloti qayta ochilganda tiklanadi. LocalStorage’da mavjud qurilma ma’lumotlari ishlatiladi; umumiy store yoki boshqa hisob cache’i offline hisobga o‘tmaydi.
- Internet qaytganda avval haqiqiy sessiya tekshiriladi, so‘ng remote snapshot va pending o‘zgarishlar mavjud conflict/recovered-copy mexanizmi bilan birlashtiriladi. Auth 401 yoki device limit offline identity’ni ham bekor qiladi; saqlangan outbox o‘chirilmaydi.
- Yangi login, RuddyAI, Messenger, kurslar, profilni o‘zgartirish va server savati internet talab qiladi. Offline boshqa sahifalar mahalliy NorPad/Timer yo‘llarini ko‘rsatadi. LocalStorage/CacheStorage OS tomonidan o‘chirilishi mumkin; offline nusxa offsite backup o‘rnini bosmaydi.
- Oddiy brauzerning `/` manzili online landing bo‘lib qoladi, o‘rnatilgan ilova `/app?launch=installed`dan boshlanadi. `/chat` worker’i o‘zgartirilmaydi. Service worker sabab offline sinov development modulida emas, production preview’da bajariladi.

Tiklash faqat **alohida bo‘sh bazada**, shu kod/migratsiyalar bilan:

```bash
python manage.py migrate
python manage.py restore_database --input /private/backups/anordesk-YYYYMMDD.json.gz --sha256 EXPECTED_CHECKSUM --confirm-empty-database
```

Bu shell’ning DATABASE_URL’i avval alohida bo‘sh target bazaga sozlanadi; jonli source baza o‘zgartirilmaydi. To‘ldirilgan bazaga yoki checksum xato bo‘lsa command rad etadi. Muvaffaqiyatli tiklash barcha outstanding JWT’larni blacklist qiladi, device/session/reset grant’larni olib tashlaydi. Foydalanuvchilar qayta kiradi. Backup’ni oddiy `loaddata` bilan tiklash o‘rniga shu xavfsiz command ishlatilsin.

## Dalil va tashqi ishlar

Mahalliy PostgreSQL → alohida bo‘sh SQLite tiklashda yumshoq o‘chirilgan profil/workspace, Timer, savat, AI va siklik Messenger bog‘lanishlari tekshiriladi. Bu production bazasi yoki uning tashqi storage backup’i allaqachon olingan degani emas.

Brauzer tekshiruvlari: 1440/1024/768/390px; limit 1→0, yopilgan yuborish, shaxsiy kalit, storage/header izolyatsiyasi, reload’da tozalanish va owner download. Mahalliy provider javobi sintetik; haqiqiy Gemini sifati/kvotasi va jismoniy Android/iOS tekshiruvi alohida qoladi.

2026-10-28 kuni egasi production xususiy sahifasidan baza turi PostgreSQL, AI limiti 10/200, Redis va avatar sozlamalari mavjudligini tasdiqladi. Bu sessiyada uning Render/Google browser sessiyasi ulanmagan. Avtomatik backup kodi 2026-10-29 qo‘shildi; production offsite muvaffaqiyat receipt’i va production nusxasining haqiqiy tiklanishi alohida tasdiqlanadi. Baza provayderi, Search Console indexing natijasi va foydalanuvchilar piloti hali tashqi tasdiq talab qiladi. Pulli server sotib olinmagan.
