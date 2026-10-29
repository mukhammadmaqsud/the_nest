# So‘rovlarni cheklash

2026-10-29. Login, qidiruv va takroriy API so‘rovlari bo‘yicha tekshiruv.

## Nima o‘zgardi

- Render’da `CACHES.default` mavjud Redis’dan foydalanadi, `anordesk-http` namespace’i bilan. DRF’ning o‘qish/o‘zgartirish orasida poygaga ochiq tarix ro‘yxati o‘rniga bir nechta counter’ni atomik tekshiradigan Lua ishlatiladi. Limitlar worker, jarayon va access token yangilanishida qayta nollanmaydi. AI kunlik bazaviy limiti o‘zgarmaydi.
- Kiruvchi `/api/` trafik Session/CSRF/user ORM’dan oldin tekshiriladi: IP uchun 600/10 s va 6000/min. Imzolangan, muddati tugamagan access token mavjud bo‘lsa shu sessiya uchun 60/10 s va 240/min. Bu tezkor tekshiruv API’ga ruxsat bermaydi; view ichidagi to‘liq autentifikatsiya saqlanadi. Revoked eski `sid` yangi login sessiyasining limitini sarflamaydi.
- Credential POST’lar 16 KiB, query string 2048 belgidan katta bo‘lsa parser/ORM/hashing’dan oldin 413/414. Oddiy workspace/rasm upload uchun mavjud kattaroq limitlar saqlanadi. Login paroli 128 belgidan oshmasligi kerak; registration bilan bir xil.
- Login/register/parol tiklash: IP + normallashtirilgan email uchun 20/hour, IP uchun 120/min va 300/hour; ingress qisqa burst’i 24/10 s. Email Gmail aliaslari bitta hisoblanadi. Bir vaqtda ko‘pi bilan 2 ta parol ishlovi; boshqa so‘rov `503 server_busy`, `Retry-After: 2` bilan qaytadi va hash/SQL ishlovi boshlanmaydi.
- Google start/callback uchun mavjud alohida 300/min va 600/hour saqlanadi. Provider callback ishlovlari global 8 ta parallel lease bilan cheklangan; bandlikda ilova ichidagi/oddiy login sahifasiga tushunarli busy xabari bilan qaytariladi. Imzolangan bir xil OAuth state’ni takrorlash provider almashinuvini cheksiz takrorlamaydi (10 daqiqalik window, signed cookie muddati ham 10 daqiqa). Password storm Google’ning alohida ish joylarini band qilmaydi.
- Ochiq login/config/CSRF endpoint’lari yuborilgan keraksiz Bearer header uchun user bazasini o‘qimaydi. Parol va refresh view’larida haqiqiy `401` semantikasi, teacher pause, Google-only, CSRF va qurilma tekshiruvlari saqlanadi.
- Odam qidirish: account uchun 60/min **HTTP va WebSocket birgalikda**. Transportni almashtirish yangi quota bermaydi. Kurs katalogi authenticated foydalanuvchilar uchun ham 60/min; mehmonlarda IP asosida. Bog‘lanish/profile info qidiruvi alohida 120/min.
- Messenger’da eski umumiy 180/min va action limitlari saqlanadi, rate tekshiruvi sessiya ORM tekshiruvidan **oldin**. Uch ketma-ket quota rad javobidan keyin spam socket yopiladi (4429). Yangi socket ulanishlari ham IP uchun 120/10 s va 600/min bilan chegaralanadi; autentifikatsiya uchun mavjud 10 s deadline qoladi.
- Boshqa mavjud profile, history, trash, devices, contacts, course write/progress throttlelari ham umumiy atomik cache ishlatadi. Maxfiy owner manzilidagi erta rad javobi 404 bo‘lib qoladi.
- Frontend `Retry-After`ni saqlaydi: yangi qidiruv matni yoki background polling kutish vaqtini chetlab o‘tmaydi. Mutatsiya avtomatik takrorlanmaydi; NorPad outbox saqlanadi. Boshqa hisobga kelgan kechikkan javob yangi hisobni mahalliy bloklamaydi.

## Redis va proxy

`REQUEST_LIMITS_ENABLED=1` Render uchun default. Lokal development’da odatdagi LocMem ishlaydi, ingress/concurrency himoyasini sinash uchun flag alohida yoqiladi. Redis counter’lari fixed window: chegara atrofida ikki window burst’i bo‘lishi mumkin; alohida qisqa/uzun budjetlar va concurrency lease buning ta’sirini kamaytiradi. Ban rad javoblari bilan uzaytirilmaydi.

Redis ishlamasa, o‘qish limitlari bitta jarayondagi ko‘pi bilan 4096 kalitli himoyaga tushadi. Xabar provider xatosi/kalit/URL’ni log qilmaydi. 5 s circuit breaker har yangi thread’da buzilgan Redis’ga yana ulanishni to‘sadi. Parol ishlovi umumiy lease mavjud bo‘lmasa fail-closed bandlik xabari qaytaradi. Google kirishi cache uzilishida bitta jarayon uchun ko‘pi bilan 2 ta parallel ishlov bilan davom etadi; pastroq `GOOGLE_MAX_CONCURRENT` qiymati ham saqlanadi. Redis sog‘lom, lekin umumiy joylar to‘lgan bo‘lsa bu zaxira yo‘l ishlatilmaydi. Bunday fallback jarayonlararo umumiy quota deb ko‘rsatilmaydi. Imzolangan state va bekor qilingan kirishlar ish joyini band qilishdan oldin tekshiriladi; PKCE, nonce, Google token imzosi va hisob tekshiruvlari saqlanadi.

`REQUEST_LIMIT_TRUSTED_PROXY_HOPS` Render’da default 1, lokal/direct serverlarda 0. Faqat ishonilgan o‘ng proxy suffix’i olinadi, client yuborgan barcha XFF prefiksi identifikator bo‘lib qolmaydi. IPv6 privacy manzillari /64 bo‘yicha birlashtiriladi. Hosting/proxy yo‘li o‘zgarsa real XFF append tartibi alohida tekshirilsin; noma’lum header’ni ko‘r-ko‘rona real user IP deb tanlamang. Umumiy tarmoq/Vercel egress uchun ingress limiti keng; imzolangan sessiya va account-scoped limiter individual foydalanishni ajratadi.

`render.yaml` HTTP uchun 60 s timeout’ni ham belgilaydi. Mavjud Render xizmati Blueprint’ga ulanmagan bo‘lsa, dashboard’dagi start command konfiguratsiyasi alohida sinxron bo‘lishi kerak.

## Tekshiruv va chegaralar

- Parallel thread’lar va haqiqiy Redis; alohida Python jarayoni bir xil limitni reset qila olmasligi; maxfiy qiymatlar cache key/log’larda bo‘lmasligi.
- Limit/katta body/band parol oqimida 0 SQL; bir xil access token o‘rniga boshqa token ishlatish limitni reset qilmasligi; header spoof, IPv6, cache outage va lease release.
- Bitta tarmoqdagi 100 ta Google kirish oqimi; teacher/refresh/status-code regressiyalari; WS’da rad etilgan frame bazani o‘qimasligi; HTTP/WS umumiy qidiruv limiti.
- Frontend query cooldown, server-busy backoff, background polling va account isolation; production build’dagi mobil qidiruv ko‘rigi.
- Mahalliy ASGI/Redis HTTP sinovi: parallel noto‘g‘ri loginlar, katalogning 60/61-so‘rovi, katta body va bosimdan keyin sog‘lom CSRF endpoint’i. Jonli serverga katta oqim yuborilmaydi.

Bu ilova darajasidagi resurs/so‘rov himoyasi. Internet kanalini to‘ldiradigan distributed DDoS, TLS/HTTP ulanishlari va trafik Render/Vercel’gacha yetib kelishidan oldin to‘xtatilishi hosting/CDN/WAF darajasida hal qilinadi. Bu sessiyada yangi edge firewall qoidasi yoki pulli resurs sozlanmagan. To‘g‘ridan-to‘g‘ri Render origin ham ilova limiteridan o‘tadi, ammo tashqi Vercel firewall’ini avtomatik meros olmaydi.

2026-10-29 Messenger/RuddyAI reliability: HTTP and WebSocket actions now share `messaging/limits.py` budgets. Broker/cache failure cannot invalidate a committed HTTP message. AI minute and daily limits are all durable PostgreSQL counters; AI no longer requires Redis to reserve its allowance. Existing ingress, authentication and directory protections remain enabled. See [Messenger delivery](messenger-recovery.md) and [RuddyAI](ruby-ai.md).
