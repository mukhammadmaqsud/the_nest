# AnorDesk: Google kirishi va Drive zaxirasi

## Google Cloud’da yaratish

1. https://console.cloud.google.com/ sahifasida loyiha yarating yoki mavjudini tanlang.
2. **APIs & Services → Library → Google Drive API → Enable** ni bosing.
3. **Google Auth Platform → Branding** da ilova nomini `AnorDesk` qilib, support email va developer emailni kiriting. Kerak bo‘lsa homepage va privacy policy URLlarini qo‘shing; uydirma URL kiritmang.
4. **Audience** da `External` ni tanlang. Testing holatida ishlatsangiz, **Test users** ga kiradigan Google akkauntlarni kiriting. Barcha foydalanuvchilar uchun Google talab qiladigan nashr/verification bosqichlarini yakunlang. External Testing holatida offline Drive ruxsati odatda 7 kundan keyin qayta ulashni talab qiladi.
5. **Data Access** da `openid`, email, profile va `https://www.googleapis.com/auth/drive.appdata` scope’larini qo‘shing. Drive ruxsati faqat shu ilovaning yashirin app-data zaxirasiga tegishli; boshqa Drive hujjatlarini o‘qimaydi.
6. **Clients → Create client → Web application** ni tanlang.
7. **Authorized redirect URIs** ga aynan shuni kiriting:

   ```text
   https://the-nest-flax.vercel.app/api/auth/google/callback/
   ```

   Lokal tekshirish uchun qo‘shimcha:

   ```text
   http://localhost:5173/api/auth/google/callback/
   ```

   Redirect oxiridagi `/` ham muhim. Hozirgi server OAuth oqimida JavaScript origin talab qilinmaydi; UI maydonini to‘ldirsangiz origin `https://the-nest-flax.vercel.app` bo‘ladi.
8. Client ID va Client secretni oling. **Client secretni chatga, GitHub’ga yoki frontend `VITE_*` o‘zgaruvchisiga kiritmang.**

## Render’da sozlash

Backend xizmati: `the-nest-api` / `the-nest-4ghc.onrender.com`.
Render → xizmat → **Environment** da quyidagilarni kiriting:

| Nom | Qiymat |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Google yaratgan Client ID |
| `GOOGLE_CLIENT_SECRET` | Google yaratgan maxfiy Client secret |
| `GOOGLE_FRONTEND_URL` | `https://the-nest-flax.vercel.app` |
| `GOOGLE_REDIRECT_URI` | `https://the-nest-flax.vercel.app/api/auth/google/callback/` |
| `GOOGLE_AUTH_ONLY` | `1` |

Saqlang va backendni qayta deploy qiling. Build yangi `0006_googleidentity` migratsiyasini ishlatishi kerak. `DJANGO_SECRET_KEY`ni saqlang: Drive refresh tokenlari shu kalitdan hosil qilingan kalit bilan shifrlanadi; uni o‘zgartirsangiz foydalanuvchilar Drive’ni qayta ulaydi.

`DATABASE_URL` Render’dagi doimiy PostgreSQL bazasiga ulangan bo‘lishi kerak. Ephemeral SQLite production uchun yetarli emas: qayta deployda yozuvlar yo‘qolishi mumkin. Bu ish muhitidan Render’dagi haqiqiy database sozlamasi tekshirilmagan.

Vercel uchun Google secret kerak emas. Mavjud `/api/*` rewrite backendga boradi. Frontend va backend yangi kodni olgach tekshiring.

Google credentiallari qo‘yilmaguncha avvalgi kirish saqlanadi, foydalanuvchilar bloklanmaydi. Credentiallar to‘liq kiritilganda Google-only rejim standart ravishda yoqiladi: UI email/parol formasini yashiradi, backend ham eski login va register endpointlarini rad etadi. Faqat frontend tugmasini yashirishga tayanmaydi.

## Qanday ishlaydi

- Google authorization-code oqimi, PKCE, imzolangan qisqa muddatli state-cookie va nonce ishlatiladi.
- Backend Google ID tokenining imzosi, issuer, audience va amal qilish vaqtini tekshiradi. `email_verified` ham majburiy; shunchaki `@gmail.com` yozish yetarli emas.
- Google `sub` identifikatori akkauntni qurilmalar orasida bir xil hisobga bog‘laydi.
- Avvalgi Gmail akkaunti ayni Google email orqali kirsa, uning yozuvlari va roli saqlanadi. Google tasdiqlagan Workspace domeni ham bog‘lanadi. Avvalgi uchinchi tomon emailini (masalan, boshqa pochta provayderi) avtomatik bog‘lashga ruxsat berilmaydi; bu akkauntni boshqa odam egallashining oldini oladi. Bunday akkauntlar uchun alohida xavfsiz migratsiya kerak.
- Drive ruxsati bilan OAuth refresh tokeni backendda shifrlab saqlanadi. Ruxsat berilmasa Google login ishlaydi, Drive backup ulanmaydi.
- Ish maydoni ochiq va serverga ulangan paytda serverdagi oxirgi saqlangan yozuvlar har daqiqada Google Drive `appDataFolder` ichidagi `anordesk-workspace.json` fayliga zaxiralanadi. Profil → Settings → Google Drive orqali qo‘lda ham zaxiralash mumkin.
- Drive fayli odatiy “My Drive” ro‘yxatida ko‘rinmaydi. Bu ilovaning shaxsiy app-data fayli. Drive ruxsati bekor qilinsa qayta ulash ko‘rsatiladi; AnorDesk serveridagi yozuvlar o‘chirilmaydi.
- Qurilmalararo tezkor sinxronlash server orqali: saqlash har 1.5 soniyada, server o‘zgarishlarini olish taxminan har 4.5 soniyada va oynaga qaytganda. Tarmoq kechikishi qo‘shimcha vaqt talab qilishi mumkin.
- Bir vaqtda turli yozuvlar tahrirlansa birlashtiriladi. Ayni yozuvning bir maydoni turlicha o‘zgarsa ikkala matn saqlanib, bittasi “Tiklangan nusxa” nomi bilan chiqadi. Bu birgalikda harfma-harf tahrirlash emas.
- Internet yo‘q paytda o‘zgarishlar shu qurilmada qoladi; qayta ulanilganda yuklanadi. Telefon brauzerini darhol yopish saqlashni to‘xtatishi mumkin; qayta ochganda mahalliy o‘zgarishlar tiklanadi.
- Drive hozir zaxira nusxasi; Google Drive’dan avtomatik tiklash bu versiyada yo‘q. Avatar va profil fayllari workspace zaxirasiga kirmaydi.

## Haqiqiy tekshirish

1. Google bilan kiring, Drive scope’iga ruxsat bering. Profil bo‘limini to‘ldiring.
2. Shu Google akkaunt bilan telefon va kompyuterda kiring.
3. Telefonda yozuv yarating; kompyuterda yangilamasdan taxminan 5 soniyada ko‘rinishini tekshiring.
4. Har ikkala qurilmada turli yozuvlarni tahrirlang; ikkisi saqlansin.
5. Ayni yozuvni bir paytda o‘zgartiring; ikki variantdan biri yo‘qolmasin.
6. Google Drive bo‘limida “Hozir zaxiralash” ni bosing va oxirgi zaxira vaqtini tekshiring.
7. Telefonda internetni vaqtincha o‘chirib yozing, keyin yoqing; kompyuterga o‘tishini tekshiring.

Lokal sozlashda Python virtual muhitini ishga tushiring, requirementsni o‘rnating va `python backend/manage.py migrate` ni bajaring. Google sozlamalarini backend processga env orqali bering, `GOOGLE_FRONTEND_URL=http://localhost:5173` va shu originli callbackni ishlating. Vite’ni localhost:5173, Djangoni 127.0.0.1:8000 bilan ishga tushiring. Maxfiy qiymatlarni kuzatiladigan fayllarga yozmang.
