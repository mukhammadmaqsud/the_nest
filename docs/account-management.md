# Hisoblarni boshqarish

Boshqaruv sahifasi: `https://anordesk.uz/api/auth/owner-console/`.
Bu serverda ishlaydigan alohida sahifa; ilova menyusiga yoki frontend paketiga panel havolasi qo‘shilmagan. Panel uchun Django adminning ruxsatlar, formalar, CSRF va amal tarixi mexanizmlari ishlatiladi. Oddiy `/admin/` sahifasi ochilmagan.

## Render’da faollashtirish

1. Backend xizmati → **Environment** → yangi o‘zgaruvchi: `OWNER_CONSOLE_EMAILS`. Qiymati: panel egasining Google emaili. Bir nechta egani vergul bilan ajratish mumkin. Parol yoki Google secret yozilmaydi.
2. **Save, rebuild, and deploy**. Mavjud `DJANGO_SECRET_KEY`, baza va Google sozlamalarini o‘zgartirmang.
3. AnorDesk’ga aynan shu email bilan **Google orqali** kiring. Xuddi shu brauzerda yuqoridagi boshqaruv manzilini oching.

Qiymat berilmasa, panel hammaga yopiq. Emailning o‘zi yetarli emas: Google identity, imzolangan Google-provider refresh cookie, faol hisob/profil va bekor qilinmagan qurilma sessiyasi tekshiriladi. Oddiy parol kirishi, Django admin sessiyasi, foydalanuvchi roli yoki soxta frontend ma’lumoti panelni ochmaydi. Ruxsatsiz so‘rovlar login formasi yoki yo‘naltirish o‘rniga 404 oladi; sahifa cache va indeksga qo‘yilmaydi. URLni bilish kirish huquqini bermaydi. Allowlist’dan emailni olib tashlash va qayta deploy qilish panel kirishini bekor qiladi. Hisobga doimiy `staff`/`superuser` vakolati yozilmaydi.

## Foydalanuvchiga yordam

**Foydalanuvchilar** ichida email yoki username qidiring va hisobni oching. Panel shaxsiy daftarlar, AI suhbatlari yoki Messenger xabarlarini ko‘rsatmaydi. Rolni almashtirish va parol hashini ko‘rish funksiyalari berilmagan. Hisobni butunlay o‘chirish alohida tasdiqlash sahifasida bajariladi.

Amallar:

- **Parol tiklash havolasi** — faqat email-parol hisoblari uchun. Egasi ekanini mavjud ishonchli aloqa orqali tekshiring; sababni yozib tasdiqlang. Username yoki profil rasmi egalik dalili emas. Havola 15 daqiqa amal qiladi; foydalanuvchi parolni o‘zi tanlaydi. Havolani o‘zingiz xususiy aloqa orqali yetkazasiz: avtomatik email jo‘natish sozlanmagan. Yangi havola eskisini bekor qiladi. Parol yangilanganda barcha eski sessiyalar tugatiladi, foydalanuvchi odatiy login orqali qayta kiradi.
- **Eski ulanishlarni tugatish** — foydalanuvchi ilovani qayta o‘rnatib ikki qurilma chekloviga tushganida ishlatiladi. Tasdiqlangan support amali barcha eski ulanishlarni, jumladan yo‘qolgan asosiy qurilmani bekor qiladi. Bu oddiy foydalanuvchiga boshqa asosiy qurilmani chiqarish huquqini bermaydi. Daftarlar va suhbatlar saqlanadi.
- **Hisobni vaqtincha bloklash / faollashtirish** — kirish holatini boshqaradi. Bloklash faol sessiyalarni ham tugatadi, ma’lumotlarni o‘chirmaydi. O‘chirilgan profilni qayta tiriltirmaydi.

Panel egalari hamda doimiy staff/superuser hisoblari bu support amallaridan himoyalangan. Har bir tasdiqlangan amal sabab bilan admin tarixiga yoziladi. Parol tiklashning yakunlanishi ham qayd etiladi; raw token yoki yangi parol tarixga yozilmaydi. Tiklash proof’i URL fragmentidan darhol chiqarilib HttpOnly cookie’ga almashtiriladi; bazada faqat uning hashi saqlanadi. Ishlatilgan/eskirgan ruxsat, hisob paroli yoki emaili o‘zgarishi, Google’ga bog‘lanishi, bloklanishi yoki ruxsat bergan egadan vakolat olib tashlanishi havolani yaroqsiz qiladi.

Google hisoblari parol havolasi orqali qayta ochilmaydi. Ularning Google kirishi Google’ning hisobni tiklash jarayoni orqali tiklanadi; AnorDesk panelidan yo‘qolgan qurilma sessiyalarini tozalash mumkin. Google’ga ilk bor bog‘lanishda avvalgi tasdiqlanmagan parol va sessiyalar bekor qilinadi. Allaqachon Google’ga bog‘langan hisoblarning eski parol tokenlari ham qabul qilinmaydi. Google’ga bog‘lanmagan parol hisoblari saqlanadi.

## Butunlay o‘chirish

Hisob ichida **«Hisob va barcha ma’lumotlarni o‘chirish»** ni oching. Sahifa bog‘langan yozuvlar sonini ko‘rsatadi. Egasi aynan to‘liq o‘chirishni so‘raganini tekshiring, username’ni kiriting va ikkala tasdiqni belgilang. Oddiy bloklashdan farqli ravishda bu amal profil, NorPad/Timer ma’lumotlari va savat/arxivlar, AI savol-javoblari, Messenger suhbatlari, kontaktlar/bloklar, dars natijalari, kursga yozilish/xarid yozuvlari, Google bog‘lanishi, email tarixi, qurilmalar, brauzer sessiyalari va JWT tokenlarini bazadan jismonan o‘chiradi. Yumshoq o‘chirilgan yozuvlar ham olinadi.

Shu hisob ishtirok etgan Messenger suhbatlari ikki tomon uchun o‘chadi. Hisob yaratgan kurslar va ularga tegishli darslar, savol-javoblar, boshqa o‘quvchilarning yozilishlari ham o‘chadi. Bu oqibatlar tasdiqlash sahifasida mavjud yozuvlarga qarab ko‘rsatiladi. Boshqa hisoblarning mustaqil daftar, AI suhbati, kurs va suhbatlariga tegilmaydi. Amaldagi panel egalari, staff/superuser hamda operatorning o‘z hisobini bu yo‘l bilan o‘chirish taqiqlangan; tayyor Django bulk-delete yo‘li yopiq qoladi.

DB amali bitta tranzaksiyada bajariladi. Bog‘lanma o‘chirishga to‘sqinlik qilsa, barcha DB o‘zgarishlari bekor bo‘ladi va rasm o‘chirilmaydi. Profil rasmi DB tasdiqlangach storage’dan tozalanadi. Provider vaqtincha ishlamasa, natija sahifasi **«Profil rasmini tozalash kutilmoqda»** deb ko‘rsatadi va qayta sinash tugmasi beradi. Navbat bazada saqlanadi; keyingi migratsiyada kichik partiya qayta tekshiriladi yoki `python manage.py cleanup_account_files --limit 20` bajariladi. Boshqa profil ham aynan o‘sha rasm faylidan foydalansa, umumiy fayl saqlanadi va bu holat sahifada tushuntiriladi.

Tarixda o‘chirilgan hisobning ID’si, operator, vaqt va yozuvlar soni qoladi; tasdiqlash uchun yozilgan username, email, eski parol va shaxsiy matnlar yangi o‘chirish tarixiga ko‘chirilmaydi. Bu jonli platforma va unga tegishli storage’dagi o‘chirishdir; tashqi video servislaridagi kontent, foydalanuvchi yuklab olgan nusxalar va bazaning tashqi backup siyosatini bu tugma boshqarmaydi.

## Bitta email — bitta hisob

`core.0019` migratsiyasi Django’ning mavjud User jadvaliga `account_unique_mailbox` funksional unique indeksini o‘rnatadi. Bu tekshiruv faqat API’da emas, baza darajasida ishlaydi: parallel Google/parol registratsiyalari ham ikkinchi hisob yarata olmaydi. Email bo‘shligi/harf registri va Gmail’dagi nuqta, `+qo‘shimcha`, `googlemail.com` variantlari bir manzil hisoblanadi. Boshqa domenlarda nuqta va `+` olib tashlanmaydi. Bo‘sh emailli ichki test/system yozuvlari indeksga kirmaydi. Ushbu indeks core migratsiyasiga tegishli; tayyor auth modelini jonli tizimda almashtirish talab qilinmaydi.

Migratsiya eski takroriy guruhlarni tekshiradi. Guruhda aynan bitta Google identity bo‘lsa, o‘sha hisob emailni saqlaydi. Qolgan hisoblar **o‘chirilmaydi**: eski email `EmailQuarantine` tarixiga yoziladi, hisobning kirishi yopiladi, paroli yaroqsiz qilinadi va sessiya/tiklash ruxsatlari bekor qilinadi. Daftarlar, varaqlar, AI va Messenger suhbatlari, profil username’i hamda hisob ID’lari o‘zgarmaydi. Google tasdig‘i bo‘lmagan yoki bir nechta Google identity mavjud guruhda asosiy hisob taxmin qilinmaydi — takroriy yozuvlar tekshirilguncha kirishi yopiladi. PostgreSQL’da tozalash va indeks yaratish bitta tranzaksiyada hisob yozuvchilarini bloklab bajariladi; eski release shu paytda ikkinchi hisob qo‘sha olmaydi.

Panelda original email bo‘yicha qidirsangiz, yopilgan yozuv ham **«Takroriy hisob: kirish yopilgan. Yozuvlar saqlangan»** belgisi bilan ko‘rinadi. Shunchaki «Faollashtirish» uni ochmaydi. Zarur bo‘lsa, **«Emailni tekshirib hisobni tiklash»** amalida hisob va email egaligini tekshirib sabab yozing. Boshqa hisob band qilgan emailga tiklash taqiqlanadi. Parol hisobi bo‘sh, tekshirilgan emailga tiklanadi va egasi yangi parol tanlashi uchun bir martalik havola beriladi. Google hisobi faqat o‘zining avvalgi Google emailiga tiklanadi va Google orqali kiradi. Hech bir amal ikki hisobning shaxsiy ma’lumotlarini avtomatik qo‘shmaydi.

Migratsiya maxfiy ma’lumotlarni saqlash va himoya holatini o‘zboshimcha qaytarmaslik uchun qaytarilmaydigan deb belgilangan. Production’da migratsiyani orqaga aylantirib `EmailQuarantine` tarixini yo‘qotmang; tiklashni tasdiqlangan support amali orqali bajaring. Baza backup’i alohida talab bo‘lib qoladi.

## Username qoidalari

Registratsiya va username o‘zgartirish bitta server siyosatidan foydalanadi. 3–40 ta lotin harfi, raqam, `_` yoki `-`; kamida bitta harf yoki raqam kerak. Harf registri, ajratgichlar, oxiridagi raqamlar va keng tarqalgan raqamli almashtirishlar hisobga olinadi. Boshlang‘ich ro‘yxatda AnorDesk, NorPad, RuddyAI, rasmiy xizmat nomlari, admin/support nomlari va nomaqbul so‘zlar bor.

Paneldagi **Username qoidalari** orqali qoida qo‘shish, tahrirlash yoki vaqtincha o‘chirish mumkin:

- **Aynan nom** — qisqa va ko‘p ma’noli so‘zlar uchun.
- **Nom boshida** — mahsulot nomi bilan o‘zini rasmiy hisobdek ko‘rsatishni cheklash uchun.
- **Nom ichida** — aniq nomaqbul so‘zlar uchun; oddiy ismlarni ham noto‘g‘ri cheklashi mumkin.

Bu semantik moderatsiyani to‘liq almashtirmaydi; yangi aylanib o‘tish usullariga qarab ro‘yxatni yuritish kerak. Yangi qoidalar mavjud username’larni majburan o‘zgartirmaydi. Mavjud hisob o‘sha username bilan bio va boshqa profil maydonlarini tahrirlashi mumkin, boshqa username tanlasa amaldagi siyosat tekshiriladi.

## Ishga tushirish tekshiruvi

`python manage.py check_account_runtime` baza turini va owner/Google konfiguratsiyasi mavjudligini maxfiy ulanish manzili yoki kalitlarni chiqarmasdan ko‘rsatadi. Bu backup mavjudligini isbotlamaydi. Supabase avatar storage — asosiy hisob va daftar bazasi degani emas. Production baza doimiy saqlanishi va zaxiradan tiklanishi alohida tekshirilishi kerak.

Google OAuth start/callback endi parol urinishlari uchun 20/hour limitni baham ko‘rmaydi: default 600/hour va 300/min, IP bo‘yicha. Parol login/registratsiyada account+IP uchun 20/hour, IP uchun 300/hour va 120/min himoya qoladi. Bular hozirgi Django process cache’ida ishlaydi; kelajakda bir nechta worker/replica ishga tushirishda umumiy throttle cache sozlanishi kerak. Mahalliy 100 ta mock Google oqimi sinovi Render Free quvvatiga kafolat emas.
