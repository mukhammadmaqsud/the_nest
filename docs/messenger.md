# AnorDesk Messenger

Messenger matn, emoji va mahalliy SVG stikerlar uchun Django Channels WebSocket ulanishidan foydalanadi. Xabarlar, suhbatlar, tarix, read receipt, tahrirlash, qadash va o‘chirish **HTTP polling ishlatmaydi**. Autentifikatsiyali `GET /api/messenger/config/` boshlang‘ich WSS manzili va ruxsat etilgan stiker ID’larini beradi. NorPad/Timer sinxronlash mexanizmi alohida qoladi.

Autentifikatsiyalangan hisob uchun bitta `MessengerProvider` butun ilova bo‘ylab ulanishni saqlaydi. Dashboard, NorPad yoki Timer’da ham yangi xabar ilova ichidagi bildirishnomada ko‘rinadi; Messenger va mobil uch chiziqli menyuda ko‘k nuqta chiqadi. Serverdagi `hasUnread` belgisi inbox’ning birinchi 40 ta suhbatiga kirmagan o‘qilmagan suhbatlarni ham hisobga oladi. Faqat ko‘rinib turgan faol suhbat o‘qilgan deb belgilanadi. Tahrirlash, qadash, read receipt va takroriy yuborish yangi xabar bildirishnomasini chiqarmaydi. Ilova yopiq paytdagi OS push bildirishnomalari qo‘shilmagan.

Composer uch qatorgacha o‘sadi; uzunroq matn ichki scroll bilan yoziladi, scrollbar yashirilgan. Xabar amallari ekran chegarasidan chiqmaydigan, xabar yoniga joylashgan menyuda ochiladi. “O‘chirish” markazdagi tasdiqlash oynasini ochadi: boshlang‘ich tanlov faqat o‘zidan o‘chirish, alohida checkbox sherik uchun ham o‘chirishni yoqadi. Xuddi shu tanlov bilan butun suhbatni ham o‘chirish mumkin. Tahrirlangan matnda “tahrirlangan” belgisi ko‘rinadi.

Qidirish yoki natijani ochish ikkala hisobning “Suhbatlar” ro‘yxatiga bo‘sh yozishma qo‘shmaydi. `open` bo‘sh draft uchun ID beradi, ammo peerga hodisa yubormaydi; birinchi yuborilgan xabar inbox’ga qo‘shadi. Bo‘sh suhbatda oltin tojli kubsimon anor stikeri turadi va ustiga bosish salom yuboradi. Ustoz/o‘quvchi belgilari qidiruv, ro‘yxat va chat headerida ko‘rinadi. Mavjud suhbat cached holatda darhol ochiladi; faqat tanlangan qatorda kutish indikatori, tarix yo‘q bo‘lsa skeleton ko‘rinadi. Keyingi tanlov va back oldingi ochilish javobini bekor qiladi.

Yangi profillar, jumladan ustozlar, boshlang‘ich holatda ochiq; mavjud maxfiy profillar avtomatik ochilmaydi va profil sozlamasidan maxfiylikni o‘zgartirish mumkin. Public profil kompakt kartochkalar, rol belgisi va “Xabar yozish” tugmasini beradi. Ochilmagan avatar ism bosh harfiga almashtiriladi; bu tashqi media saqlashini yoki eski yo‘qolgan faylni tiklamaydi.

Username qidiruvi inputi ulanish holatidan qat’i nazar yozishga ochiq. Ulangan paytda qidiruv ham WebSocket orqali bajariladi. Socket hali ulanmagan yoki broker ishlamayotgan paytda foydalanuvchi kiritgan so‘rov uchun `GET /api/messenger/people/?q=@username` ochiq profillar katalogini qidiradi; bu endpoint Redis yoki ASGI talab qilmaydi va chat ma’lumotlarini bermaydi. Qidiruv 300 ms debounce bilan bajariladi, eski HTTP so‘rovlar bekor qilinadi, natijalar 20 ta bilan chegaralangan. `@` va katta-kichik harf normalizatsiyasi ikki transport uchun bir xil. Bo‘sh qidiruv DB’ga bormaydi; maxfiy, o‘chirilgan, nofaol va o‘z profili natijaga kirmaydi. Faqat ID, ism, username va rol qaytariladi, javob cache qilinmaydi. HTTP katalog alohida 120/min hisob limiti bilan mavjud default cache’dan foydalanadi; xabarlar uchun Redis limiti alohida qoladi.

Qidiruv natijasi har doim suhbat ochish tugmasi; profilga avtomatik yo‘naltirish yo‘q. Bosilganda bitta ochish so‘rovi saqlanadi, takroriy bosishlar bloklanadi. Ulanish hali tayyor bo‘lmasa, ayni handshake davom etadi yoki qayta ulanish boshlanadi; `ready` kelgach suhbat WebSocket orqali ochiladi. 45 soniyadan keyin kutish tugatiladi. Xato suhbat tanlanmagan paytda ham inbox’da ko‘rinadi va qayta urinish mumkin. Focus/visibility hodisalari davom etayotgan handshake’ni bekor qilmaydi. Profilga faqat ochilgan suhbat headeridagi aniq havola orqali o‘tiladi. Tarmoq xatosi “hech kim topilmadi” deb ko‘rsatilmaydi; query saqlanadi, qayta urinish va internet tiklanganda qayta qidirish mumkin. Katalog chat uchun REST fallback emas: yangi suhbat yaratish, xabar yuborish va boshqa amallar WebSocket talab qiladi.

## Production: Render + Vercel + Neon

1. Backend requirements’ni yangilang va `python manage.py migrate --noinput` bajaring. `messaging.0002_realtime_messenger` eski ustoz/o‘quvchi suhbatlari va xabarlarini saqlab, istalgan ikki hisob uchun yagona tartiblangan participant juftligiga o‘tkazadi. Qadash, o‘qish chegaralari, versiya, stiker va o‘chirilgan xabar markerlarini qo‘shadi. Migratsiya orqaga qaytmaydi: yangilashdan oldin odatiy DB backup oling.

   `messaging.0003_message_edits_and_focus_stickers` mavjud xabarlarni saqlab, `revision`, `edited_at`, `sticker_data` maydonlari va kengaytirilgan stiker ID cheklovini qo‘shadi. Yangi frontendni shu migratsiya bilan yangilangan backend bilan deploy qiling.

   `messaging.0004_conversation_visibility_and_stickers` ishtirokchiga xos inbox preview, tarixni tozalash chegaralari va xabarni yashirish belgilarini qo‘shadi. Mavjud preview’lar ikkala ishtirokchiga ko‘chiriladi. `core.0010_alter_profile_is_public` faqat yangi profil defaultini o‘zgartiradi, mavjud foydalanuvchi tanlovini saqlaydi.
2. Render backend bilan bir regiondagi Redis-compatible TCP xizmatini ulang. `REDIS_URL=redis://…` yoki TLS uchun `rediss://…` ni Render Environment’da maxfiy qiymat sifatida saqlang. Redis REST endpointi mos kelmaydi. Credentialni `VITE_*`, Git yoki chatga yozmang. Broker uchun 64 MB boshlang‘ich chegara va `noeviction` siyosati mos; rate-counter va channel/group kalitlari qisqa TTL’li, xabar tarixi PostgreSQL’da qoladi. Free tier chegaralari va uyqu rejimini provayderingizda tekshiring.
3. Render → Settings → **Start Command** ni quyidagiga almashtiring (`render.yaml` ham yangilangan; dashboard orqali yaratilgan xizmatda buyruqni qo‘lda yangilash kerak bo‘lishi mumkin):

   ```sh
   daphne --websocket-max-message-size 24000 --websocket-max-frame-size 24000 -b 0.0.0.0 -p $PORT --websocket_connect_timeout 10 --ping-interval 25 --ping-timeout 15 config.asgi:application
   ```

   Bitta ASGI process boshlang‘ich 512 MB server uchun mo‘ljallangan; Redis bir nechta process/instance o‘rtasidagi broadcast’ni ham ta’minlaydi. `gunicorn config.wsgi` WebSocket’ni qabul qilmaydi. Celery yoki alohida polling worker kerak emas. ASGI uchun PostgreSQL persistent connection’lari o‘chirilgan.
4. Render `RENDER_EXTERNAL_HOSTNAME` orqali `wss://<backend-host>/ws/messenger/` manzilini avtomatik hosil qiladi. Custom API domeni yoki boshqa hosting uchun `MESSENGER_WEBSOCKET_URL=wss://api.example.com/ws/messenger/` ni bering. **Vercel `/api` rewrite’i WebSocket upgrade’ini proxy qilmaydi**: brauzer HTTPS API bootstrap’dan keyin Render’ga to‘g‘ridan-to‘g‘ri WSS bilan ulanadi. Frontendda backend domeni hardcode qilinmagan.
5. `WEBSOCKET_ALLOWED_ORIGINS=https://anordesk.uz,https://www.anordesk.uz` — qo‘shimcha frontend domenlarini shu envga yozing. Origin to‘liq scheme/host/port bilan tekshiriladi; wildcard ishlatmang. Google OAuth/CSRF/CORS manzillari odatdagidek saqlanadi. Maxsus Content Security Policy bo‘lsa, `connect-src` ichiga backend WSS originini kiriting.
6. Backend va frontendni deploy qiling. Ikkita haqiqiy hisobda quyidagi smoke tekshiruvni bajaring. Redis manzili kiritilmagan yoki HTTP so‘rov eski WSGI serverida bajarilayotgan bo‘lsa, Messenger bootstrap’i `503` va `{"code":"messenger_setup_required","missing":["redis","asgi"]}` qaytaradi (`missing` faqat yetishmayotgan qismlarni sanaydi, credentiallarni oshkor qilmaydi). Boshqa login/kurs endpointlari Redisga bog‘lanmaydi. Messenger uchun in-memory yoki HTTP polling fallback yo‘q.

Suhbatlar bo‘sh bo‘lsa UI “Hozircha suhbatlar yo‘q” deb ko‘rsatadi. Sozlash yetishmasa “Messenger hali faollashtirilmagan” chiqadi; “Qayta urinish” tugmasi yoki cheksiz avtomatik so‘rovlar bilan almashtirilmaydi. Render sozlamalari tuzatilgach oynaga qaytish (`focus`/`visibilitychange`) yoki internet tiklanishi konfiguratsiyani qayta tekshiradi. Vaqtinchalik tarmoq/server xatosida esa qayta ulanish va qo‘lda qayta urinish saqlanadi. Bu holatni tuzatish uchun yuqoridagi `REDIS_URL` va Daphne Start Command’ni Render dashboard’da tekshiring; Git’ga push qilish qo‘lda yaratilgan servis sozlamalarini o‘z-o‘zidan o‘zgartirmaydi.

Self-hosting uchun `compose.yaml` PostgreSQL + Redis + Daphne + frontendni ishga tushiradi. `deploy/nginx.conf` `/ws/` uchun Upgrade/Connection headerlari va 75 soniyalik proxy timeout’ni beradi. Nginx’ni SSL terminator ortida ishlatsangiz mavjud forwarded-proto va HTTPS sozlamalarini hostingga moslang.

### Redis va bo‘sh turgan ulanish

`redis-py 8.1.0` dependency aniq versiyaga mahkamlangan. Uning default socket read timeout’i 5 soniya; Channels ham bo‘sh navbatni `BZPOPMIN` bilan 5 soniya kutadi. Bu chegaralar bir xil bo‘lsa, xabar kelmagan sog‘lom ulanish ham `redis.exceptions.TimeoutError` bilan uzilishi mumkin. Channel layer uchun `socket_connect_timeout=3`, `socket_timeout=15` berilgan: blocking receive javob berishga ulguradi. HTTP bootstrap’dagi qisqa broker tekshiruvi va rate-counter cache’i uchun ikkala timeout 3 soniya. Chat idle holatidagi regressiya testi 11 soniya kutib, so‘ng xabarni boshqa hisobga yetkazishni tekshiradi.

Bootstrap brokerga haqiqiy read so‘rovi bajaradi. URL kiritilgan, ammo broker bilan aloqa yo‘q bo‘lsa, `503 {"code":"messenger_broker_unavailable"}` qaytadi; operator logida faqat exception turi yoziladi, credentiallar chiqmaydi. Bunday holatda foydalanuvchi qidiruvi ishlashi mumkin, lekin chat ochish urinishida ulanish xatosi ko‘rinadi. Faqat HTTP `101` handshake real hisob autentifikatsiyasi yoki xabar yetib borishini tasdiqlamaydi; smoke test ikki hisob bilan bajariladi.

## Protokol va xavfsizlik

- Endpoint: `/ws/messenger/`. Birinchi 10 soniya ichida `{ "action": "authenticate", "token": "<in-memory access JWT>" }` yuboriladi. JWT URL/query string/subprotocol/localStorage’da saqlanmaydi. HTTPS sahifadan faqat WSS ruxsat etiladi. Begona/mavjud bo‘lmagan Origin, tokenli query string va autentifikatsiyasiz amallar rad etiladi.
- JWT imzo/muddat va active account tekshiruvlaridan o‘tadi; Google-only rejimida `provider=google` va GoogleIdentity ham talab qilinadi. JWT muddati tugasa socket yopiladi; frontend odatdagi HttpOnly refresh sessiyasidan foydalanib qayta ulanadi. Har amalda soft-deleted/disabled hisob qayta tekshiriladi. Mavjud HTTP JWT revocation siyosati o‘zgarmaydi.
- `ready`dan so‘ng har bir amal `{id: UUID, action, ...payload}` yuboradi. `result`/`error` shu `id`ni qaytaradi. `conversation.updated` faqat ikki ishtirokchining server tanlagan user group’lariga yuboriladi; ayni hisobning barcha ochiq Messenger tablari/qurilmalari yangilanadi.
- Amallar: `inbox` (40 ta, `(timestamp,id)` cursor va global `hasUnread`), `search` (`query`, username prefix, 20 ta), `open` (`userId`), `history` (`conversationId`, ixtiyoriy `before` message ID, 40 ta), `send` (`conversationId`, `clientId`, faqat `body` yoki `sticker`; `focus-score` uchun ISO `day`), `edit` (`conversationId`, `messageId`, `body`, `revision`), `read` (`conversationId`, `messageId`), `pin` (xabar ID yoki `null`), `deleteMessage` (`conversationId`, `messageId`, majburiy `forEveryone`), `deleteConversation` (`conversationId`, `forEveryone`), `ping` (25 soniyalik heartbeat). `conversation.updated` hodisasi `kind`, global `hasUnread`, ishtirokchiga xos `listed` va `clearedThrough` holatini ham qaytaradi. Yangi klient `deleteMessage` amalini ishlatadi: eski server uni rad etadi, shuning uchun turli vaqtda deploy bo‘lgan versiyalar local o‘chirishni global o‘chirishga aylantirmaydi; eski klient uchun `delete` defaulti hammadan o‘chirish bo‘lib qoladi, `deleteConversation` defaulti esa faqat o‘zidan o‘chirish.
- Qidiruv va yangi suhbat faqat ochiq, faol profillarni qabul qiladi. Istalgan ikki foydalanuvchi yozisha oladi; ustoz/o‘quvchi roli cheklovi yo‘q. Avval ochilgan suhbat profil private bo‘lsa ham ishtirokchilarga ko‘rinadi. Email, private bio va media URL’lari chat DTO’siga kiritilmaydi.
- Matn 4000 belgi; faqat oldindan belgilangan 13 ta stiker ID. Picker’da eski “O‘qish yulduzi”, “Barakalla”, “Katta yutuq” o‘rniga “Bandman”, “Men ketdim”, “Keyinroq” va 🗿 mavjud; eski ID’lar tarix mosligi uchun saqlangan. Anor kubsimon, toji oltin rangda. Binary frame, 24 KB’dan katta JSON va noto‘g‘ri payload rad etiladi. Upload endpointi yoki rasm/video yuborish yo‘q. Stikerlar frontenddagi yengil SVG; bazada ID va Timer kartochkasi uchun kichik natija metadatasi saqlanadi. React matnni escape qiladi; HTML render qilinmaydi.
- `focus-score` yuborilishidan oldin frontend Timer workspace’ini saqlaydi. Server foydalanuvchining saqlangan workspace tarixidan tanlangan kunning `focusSeconds` va `sessions` qiymatlarini hisoblaydi; klient yuborgan soxta jami vaqt qabul qilinmaydi. Xabar shu paytdagi natija nusxasini saqlaydi: keyingi o‘qish yoki ayni `clientId` bilan retry oldingi kartochkani o‘zgartirmaydi.
- Redis rate limit bitta hisobning barcha socket/processlari uchun umumiy: 180 amal/minut, 60 send/minut, boshqa amal turiga 120/minut. Xatoda klient mavjud yuborilmagan xabarni ayni `clientId` bilan qayta yuborishi mumkin. DB uniqueness/row lock bir vaqtdagi retry’ni ham bitta xabarga birlashtiradi.
- Har suhbatda bitta pinned message; ikkala ishtirokchi qadashi/bekor qilishi mumkin. Faqat muallif o‘z matnini tahrirlaydi; stiker va o‘chirilgan xabar tahrirlanmaydi. `revision` eskirgan qurilmadagi tahrir yangi matnni bosib ketishiga yo‘l qo‘ymaydi; takroriy ayni matn idempotent. Qadalgan xabar tahrirlansa preview ham yangilanadi.
- Ikkala suhbat ishtirokchisi undagi istalgan xabarni hammadan o‘chira oladi; begona hisob bunga ruxsat olmaydi. O‘chirish matn, stiker va Timer metadatasini tozalab, versiyalangan tombstone saqlaydi; qadalgan xabar o‘chirilsa pin ham yechiladi. Inbox preview oxirgi o‘chirilmagan xabarga o‘tadi. Versiyalar va client tombstone merge’i eski history/ack javoblaridan xabar yoki eski matn tiklanib qolishiga yo‘l qo‘ymaydi.
- Faqat o‘zidan xabar o‘chirish ikkinchi ishtirokchidagi matn va pinni saqlaydi; ayni hisobning barcha qurilmalarida xabar yashiriladi. Suhbatni faqat o‘zidan o‘chirish server belgilagan `clearedThrough` chegarasigacha tarixni yashiradi, inbox preview va unread’ni tozalaydi. Keyingi yangi xabar suhbatni qaytaradi, ammo eski tarix qaytmaydi. Suhbatni ikkala tomondan o‘chirish eski xabarlarning matn/stiker metadatasini ham tozalaydi. Participant row lock send/clear poygasini tartiblaydi, eski `clientId` retry suhbatni qayta chiqarmaydi. Inbox preview’lari ikkita FK bilan saqlanadi: paginated inbox uchun har qatorga alohida history so‘rovi kerak emas.
- Ulanish exponential backoff bilan qayta tiklanadi; mobile focus/visibility/online hodisalari uni uyg‘otadi. Qayta ulanishda inbox va faol thread qayta olinadi, oldingi tarix sahifalari bekor qilinadi. Bu uzilish paytida qilingan delete/pin/read’larni ham tiklaydi. Redis qayta ishga tushib group kalitlarini yo‘qotsa, heartbeat broker epoch o‘zgarishini aniqlab socket’ni qayta ulaydi; idempotent retry ham holatni qayta broadcast qiladi. Heartbeat — socket salomatligi uchun; u xabarlarni HTTP orqali poll qilmaydi.
- Draft ochiq Messenger sahifasining xotirasida, yuborilishi muvaffaqiyatsiz xabarlar hisobning global provider xotirasida turadi; brauzerni yopib qayta ochishga mo‘ljallangan offline chat outbox qo‘shilmagan. Hisobdan chiqish yoki boshqa hisobga o‘tish socket va pending request’larni yopadi. UI xabar tarixi ichida native scroll ishlatadi, o‘quvchi eski xabarlarni ko‘rayotganda yangi xabar uchun majburan pastga sakramaydi.

## Lokal ishga tushirish va tekshirish

```sh
# Alohida terminal yoki containerda Redis 7.4+:
redis-server --bind 127.0.0.1 --save '' --appendonly no
# backend directory, .venv faol bo‘lsin:
python manage.py migrate
# Local default REDIS_URL=redis://127.0.0.1:6379/0 (DEBUG=1).
daphne --websocket-max-message-size 24000 --websocket-max-frame-size 24000 -b 127.0.0.1 -p 8000 config.asgi:application
# Repo ildizidagi boshqa terminal:
npm run dev -- --host 127.0.0.1 --port 5173
```

Vite `/api`, `/media` va `/ws`ni backendga proxy qiladi. Full test uchun alohida lokal PostgreSQL `DATABASE_URL` va Redis bering. Production DB bilan test ishlatmang.

```sh
# backend directory:
python manage.py test --noinput
python manage.py makemigrations --check --dry-run
# repo root:
npm run build
npm run lint
node tests/messenger.mjs
# qolgan tests/*.mjs ham bajarilsin.
```

`messaging.test_realtime` haqiqiy Redis bilan origin/JWT/Google-only, ruxsatlar, live send/edit/pin/delete/read, versiya konflikti, Timer kartochkasining server natijasi, pagination ortidagi unread holati, sticker/payload validatsiyasi, expiration, reconnect history va idempotency’ni tekshiradi. PostgreSQL’da qo‘shimcha mustaqil process broadcast’i va parallel retry testi bajariladi. CI PostgreSQL 17 va Redis 7.4 ishlatadi.

Brauzer smoke: telefonda bir hisob, PC’da ikkinchi hisob → username bilan topish → matn/emoji/stiker yuborish → ikkinchi ekranda refreshsiz kelishi → pin → tahrirlash va live preview → sherik xabarini o‘chirish → internetni uzish/qayta ulash → o‘chgan xabar tiklanmasligi. Dashboard’da kelgan bildirishnoma, ikkala nav nuqtasi, o‘qilgach nuqta yo‘qolishi va sahifalar orasida bitta socket qolishini tekshiring. Timer’da saqlangan vaqt yuborilgan kartochkaga mos bo‘lsin. Bir hisobni ikki tabda ham tekshiring. Mobil back, xabar yonidagi menyu, picker Escape/outside click, uch qatorli composer, kichik ekran overflow’i va reduced-motion tekshirilsin. Lokal testlar live Render/Google credential yoki yuqori yuklama bo‘yicha kafolat bermaydi.
