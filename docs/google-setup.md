# AnorDesk: Google Sign-In va PostgreSQL sinxronlash

Google faqat foydalanuvchini tasdiqlaydi. NorPad yozuvlari, papkalar va Focus Timer ma’lumotlari AnorDesk’ning PostgreSQL bazasida saqlanadi va barcha qurilmalarga sinxronlanadi.

## Google Cloud’da OAuth Web Client yaratish

1. https://console.cloud.google.com/ sahifasida loyiha yarating yoki mavjudini tanlang.
2. **Google Auth Platform → Branding** da ilova nomini `AnorDesk` qilib, support email va developer emailni kiriting. Google so‘ragan homepage va privacy policy manzillarini haqiqiy sahifalarga bog‘lang.
3. **Audience** da `External` ni tanlang. Testing holatida **Test users** ga foydalanadigan Google akkauntlaringizni qo‘shing. Ommaviy ishlatish uchun Google talab qiladigan publication bosqichlarini yakunlang.
4. **Data Access** da faqat `openid`, `email`, `profile` autentifikatsiya scope’larini ishlating. Boshqa Google xizmat API’larini yoqish talab qilinmaydi.
5. **Clients → Create client → Web application** ni tanlang.
6. **Authorized redirect URIs** ga aynan shu manzilni kiriting:

   ```text
   https://anordesk.uz/api/auth/google/callback/
   ```

   Lokal tekshirish uchun qo‘shimcha:

   ```text
   http://localhost:5173/api/auth/google/callback/
   ```

   Oxiridagi `/` ham muhim. Server authorization-code oqimida JavaScript origin talab qilinmaydi; maydonni to‘ldirsangiz origin `https://anordesk.uz` bo‘ladi.
7. Client ID va Client secretni oling. Mavjud `AnorDesk Web` clienti bo‘lsa, yangisini yaratish shart emas. Secret saqlanmagan bo‘lsa, o‘sha clientdagi **Add secret** orqali yangisini yarating va Render’dagi qiymatni yangilang. **Secretni chatga, GitHub’ga yoki frontend `VITE_*` o‘zgaruvchisiga kiritmang.**

## Render’da sozlash

Backend xizmati: `the-nest-api` / `the-nest-4ghc.onrender.com`.
Render → xizmat → **Environment** da OAuth uchun quyidagi to‘rtta o‘zgaruvchini kiriting:

| Nom | Qiymat |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Google yaratgan Client ID |
| `GOOGLE_CLIENT_SECRET` | Google yaratgan maxfiy Client secret |
| `GOOGLE_FRONTEND_URL` | `https://anordesk.uz` |
| `GOOGLE_REDIRECT_URI` | Ixtiyoriy override: `https://anordesk.uz/api/auth/google/callback/`; berilmasa `GOOGLE_FRONTEND_URL`dan hosil qilinadi |

Oddiy email/parol kirishini ham saqlash uchun `GOOGLE_AUTH_ONLY=0` qo‘ying. Bu standart rejim: Google kalitlarini kiritish mavjud parolli kirishni o‘chirmaydi. Forma AnorDesk hisobining parolini tekshiradi; Google hisobining egasi yoki Gmail manzili haqiqiyligini tasdiqlamaydi. Google tasdig‘i faqat Google OAuth orqali olinadi.

Faqat Google orqali kirish ataylab kerak bo‘lsa, avval mavjud parolli hisoblar Google bilan bog‘lana olishini tekshiring, keyin `GOOGLE_AUTH_ONLY=1` qo‘ying. Bu aniq yoqilgan rejim sozlama yetishmaganda ham parolli kirishga qaytmaydi: Google vaqtincha ishlamasa, login/register yopiq qoladi va sahifada xizmat mavjud emasligi ko‘rsatiladi.

`https://anordesk.uz/api/auth/google/config/` javobidagi `enabled: true` kalitlar borligini bildiradi, lekin Google client/secret yoki redirect URI to‘g‘riligini o‘zi tasdiqlamaydi. Yangi brauzer sessiyasida Google tugmasi orqali kirib tekshiring. Google-only rejimiga o‘tgach `googleOnly: true` bo‘lishi kerak. AnorDesk formasi Google parolini so‘ramaydi — u faqat Google’ning o‘z sahifasida kiritiladi.

`DATABASE_URL` doimiy PostgreSQL bazasiga ulangan bo‘lishi kerak. Production’da ephemeral SQLite ishlatmang: qayta deploy yozuvlarni yo‘qotishi mumkin. Mavjud `DJANGO_SECRET_KEY`, allowed hosts, CORS va CSRF origin sozlamalarini saqlang. Google secret frontendga kerak emas; Vercel’dagi `/api/*` rewrite backendga boradi.

Saqlang va backendni qayta deploy qiling. Build `python manage.py migrate` ni bajarsin. `0008_remove_google_drive_backup` migratsiyasi eski Google credential/zaxira ustunlarini olib tashlaydi, `GoogleIdentity.user` va `subject` hamda Workspace yozuvlarini saqlaydi. Qo‘llangan tarixiy migratsiyalarni o‘chirmang. Server bazasi va media uchun odatiy operatsion zaxiralashni alohida tashkil qiling.

## Autentifikatsiya

- Authorization-code OAuth2 oqimi PKCE (`S256`), imzolangan 10 daqiqalik state-cookie va nonce bilan himoyalangan.
- Backend Google ID tokenining imzosi, issuer, audience va amal qilish vaqtini tekshiradi; `email_verified` majburiy.
- Google `sub` identifikatori telefon va kompyuterda ayni hisobga bog‘lanadi.
- Tasdiqlangan Gmail yoki Google Workspace emaili mavjud hisobga xavfsiz bog‘lanadi, yozuvlari va roli saqlanadi. Google authoritative bo‘lmagan uchinchi tomon emaili mavjud hisobni avtomatik egallay olmaydi; unga alohida xavfsiz migratsiya kerak.
- Google access/refresh tokenlari saqlanmaydi; callbackdagi ID token faqat kirishni tekshirish uchun ishlatiladi. Keyin AnorDesk o‘zining JWT access tokeni va HttpOnly refresh cookie’si orqali sessiyani yuritadi.
- Google-only rejimida backend email/parol login va register’ni hamda eski parolli sessiyalarni rad etadi.

## Qurilmalararo sinxronlash

- NorPad yozuvlari/papkalari va Focus Timer sessiyalari, vazifalari, kunlik natijalari PostgreSQL’dagi bitta foydalanuvchi Workspace’ida saqlanadi.
- Muharrirning mahalliy o‘zgarishlari qisqa kechikish bilan store’ga yoziladi; serverga saqlash taxminan har **1.5 soniyada** tekshiriladi.
- Masofadagi yangilanishlar taxminan har **4.5 soniyada**, `window.focus`, ko‘rinadigan `visibilitychange`, `pageshow` va internet qaytishida olinadi. Bu polling asosidagi yaqin real-time sinxronlash; tarmoq kechikishi qo‘shimcha vaqt talab qilishi mumkin.
- Bir vaqtdagi turli yozuv/papka o‘zgarishlari birlashtiriladi. Ayni yozuvning bir maydoni ikki qurilmada turlicha o‘zgarsa, ikkala variant saqlanib, biri “Tiklangan nusxa” bo‘ladi.
- Taymer countdown’i boshqa qurilmada qilingan pause/start o‘zgarishini bosib ketmaydi. Sessiya ID’lari bir xil umumiy taymer tugashini ikki marta hisoblashdan himoyalaydi; history va kunlik natijalar birlashtiriladi.
- Internet yo‘q paytda o‘zgarishlar per-account mahalliy outbox’da qoladi; qayta ulanilganda serverdagi yangi holat bilan birlashtirib yuklanadi. Hisob almashganda boshqa hisobning drafti yuborilmaydi.

## Tekshirish

1. Google bilan kiring. Profilni to‘ldirish ixtiyoriy; barcha ruxsat etilgan bo‘limlar darhol ochiladi.
2. Ayni Google akkaunt bilan telefon va kompyuterda kiring.
3. Telefonda yozuv/papka yarating; kompyuterda sahifani qayta yuklamasdan ko‘rinishini tekshiring.
4. Har ikkala qurilmada turli yozuvlarni, keyin ayni yozuvni tahrirlang; matnlar yo‘qolmasin.
5. Fokus vazifasi/taymer holatini o‘zgartiring; boshqa tabga o‘tib qayting va yangilanishni tekshiring.
6. Internetni vaqtincha o‘chirib yozing, keyin yoqing; yozuvlar boshqa qurilmaga o‘tsin.

Lokal sozlashda `.venv` orqali requirementsni o‘rnating va `python backend/manage.py migrate` ni bajaring. Backend processga yuqoridagi OAuth o‘zgaruvchilarini env orqali bering; lokal frontend URL `http://localhost:5173` va callback shu originli bo‘lsin. Vite localhost:5173, Django 127.0.0.1:8000 orqali ishlaydi. SQLite lokal smoke tekshiruv uchun ishlashi mumkin; PostgreSQL integratsiya testlarida `DATABASE_URL`ni vaqtinchalik test bazasiga yo‘naltiring.

Tekshiruvlar: `python backend/manage.py test`, `npm run build`, `npm run lint` va har bir `tests/*.mjs` skriptini `node` bilan ishga tushirish.

## Domen almashtirilganda

Vercel production build eski `VITE_API_URL` qiymatini ishlatmaydi: barcha API va Google start so‘rovlari joriy domenning `/api/` proxysi orqali ketadi. `vercel.json` rewrite’lari custom domenda ham ishlashi kerak.

Render’da oldindan saqlangan env qiymatlari koddagi defaultlarni bosib ketadi. `GOOGLE_FRONTEND_URL=https://anordesk.uz` va `GOOGLE_REDIRECT_URI=https://anordesk.uz/api/auth/google/callback/` qilib yangilang, Google Cloud OAuth Client’dagi Authorized redirect URIs ro‘yxatiga ham aynan shu callbackni qo‘shing. Backend qayta deploy qilinsin. `www` orqali kirishlarni Vercel’da `anordesk.uz`ga yo‘naltiring, shunda OAuth state va refresh cookie bir domenda qoladi.

## Hisobga kirgandan keyin saytni qayta ochish

`/` sahifasi avval HttpOnly refresh cookie orqali sessiyani tiklaydi. Kirgan foydalanuvchi profil to‘liqligidan qat’i nazar o‘z roliga mos ish maydoniga o‘tadi. Tugallanmagan profil uchun yopish mumkin bo‘lgan eslatma chiqadi; u bo‘limlarni to‘sib qo‘ymaydi. Sessiya yo‘q yoki muddati tugagan bo‘lsa landing ko‘rinadi. Internet/server vaqtincha ishlamasa, bu hisobdan chiqish deb qabul qilinmaydi: qayta urinish tugmasi chiqadi.

Email bilan kirish eski yoki Google bilan bog‘langan hisobning ichki username’iga bog‘liq emas; email registri hisobga olinmaydi. Parolsiz Google hisobiga parol bilan kirib bo‘lmaydi. Takroriy email egasi noaniq bo‘lsa, hisob avtomatik tanlanmaydi. Bir nechta tab qo‘llaydigan brauzerlarda Web Locks refresh-cookie yangilanishini navbatga qo‘yadi. Eskirgan CSRF cookie/token sabab rad etilgan so‘rov yangi token bilan faqat bir marta qaytariladi; boshqa ruxsat xatolari qayta yuborilmaydi va boshqa hisobga o‘tishda eski so‘rov ijro etilmaydi.

Web app manifest’da `start_url=/app` va `display=standalone` belgilangan. Telefon va kompyuterda o‘rnatilgan ilova shu kirish nuqtasidan foydalanuvchining roliga mos yo‘naltiriladi. Manifest va ikonalar Vercel SPA rewrite’idan chiqarilgan. Eski bosh sahifa shortcutlari ham `/` dagi sessiya tekshiruvidan foydalanadi. Bu o‘zgarish offline autentifikatsiya yoki service worker cache’ini qo‘shmaydi.

Refresh cookie 30 kun amal qiladi va muvaffaqiyatli sessiya tiklashda yangilanadi. Cookie’lar domen bo‘yicha saqlanadi: eski Vercel domenidan yangi `anordesk.uz`ga birinchi o‘tishda yangi domenda hisobga kirish kerak; tokenlar localStorage’da saqlanmaydi. CSRF/config, refresh va logout cheklovi `bootstrap` guruhiga kiradi, Google start/callback hamda login/register uchun `auth` cheklovi alohida qoladi.
