# AnorDesk — ishga tushirishga tayyorlik auditi

2026-10-28 · Asia/Tashkent · kod: `4513dab`

**Keyingi tuzatishlar:** quyidagi audit boshlang‘ich holatni qayd etadi. Hisoblarni boshqarish ishida Google/parol bog‘lanishi va umumiy NAT uchun OAuth limiti tuzatildi; xususiy owner paneli, bir martalik parol tiklash hamda username siyosati qo‘shildi. [Faollashtirish va cheklovlar](../account-management.md). Production baza/backup, haqiqiy AI kvotasi va Render Free quvvati haqidagi tekshirilmagan holatlar saqlanadi.

Hozir keng rasmiy e’lonni tavsiya qilmayman. Asosiy o‘quvchi vazifalari test muhitida ishladi, lekin hisob bog‘lash xavfsizligi va Google kirish limiti tuzatilishi, production baza/zaxira holati tasdiqlanishi kerak. Shundan keyin 10–20 kishilik pilotdan jami 100 kishilik bepul betaga bosqichma-bosqich o‘tish ma’qul. Bu 100 bir vaqtdagi foydalanuvchiga kafolat emas.

**Qamrov va dalil chegaralari.** Jonli saytning landing, FAQ, login, katalog, PWA ko‘rsatmalari va anonim API javoblari ko‘rildi. Ichki oqimlar aynan joriy kod bilan alohida PostgreSQL 17 + Redis 7.4 + Daphne serverida haqiqiy API/WebSocket orqali tekshirildi. Ichki ko‘rik uchun HTTP javob fixture’lari ishlatilmadi; foydalanuvchi/kurs ma’lumotlari test bazasida yaratildi. Google/Gemini credentials va production DB/admin kirishi mavjud emas. Production foydalanuvchilari yoki ma’lumotlari o‘zgartirilmadi. Production’da katta yuklama yaratilmadi. Auditda ilova kodi/deployment sozlamalari o‘zgartirilmadi.

**Qayta bajarilgan tekshiruvlar.** Build va lint o‘tdi, 28 frontend test fayli hamda 236 backend test o‘tdi. Joriy commit CI’si ham success. Yangi auth reproduksiyalari mavjud testlar qamramagan muammolarni ko‘rsatdi.

**Ko‘rik bosqichlari.**

| # | Qism | Holat |
|---|---|---|
| 1 | Landing va FAQ | Jonli: yaxshi |
| 2 | Kirish va hisob xavfsizligi | Bloklovchi muammo |
| 3 | Bosh sahifa | Test serverida yaxshi |
| 4 | NorPad | Test serverida o‘tdi |
| 5 | Timer | Test serverida o‘tdi |
| 6 | RuddyAI | Jonli provider tasdiqlanmagan |
| 7 | Messenger | Test serverida o‘tdi |
| 8 | Marketplace, Workspace va dars | Qisman tayyor |
| 9 | Ustoz paneli | Qisman tayyor |
| 10 | Profil, sozlamalar va chiqish | Test serverida yaxshi |
| 11 | PWA kirishi va o‘rnatish | Qisman tekshirildi |

**Avval hal qilinadigan topilmalar.**

**P0 — Email-parol va Google hisob bog‘lanishi.** Jonli saytda parol registratsiyasi ochiq. Tasdiqlanmagan email bilan yaratilgan hisobga keyin haqiqiy Google egasi kirganda o‘sha hisob bog‘lanadi, lekin oldingi parol bekor qilinmaydi. Mahalliy sinovda eski parol bilan login 200 va Workspace o‘qish 200 bo‘ldi. Hech qanday haqiqiy Google yoki production hisobga bunday urinish qilinmadi.
Kerakli ish: Rasmiy e’londan oldin xavfsiz bog‘lash siyosatini joriy qilish. Tezkor mavjud cheklov: GOOGLE_AUTH_ONLY=1; testda parol login 403 bo‘ldi. Bu parol bilan kiradigan mavjud foydalanuvchilarga ta’sir qiladi, shuning uchun migration/kommunikatsiya hisobga olinishi kerak.
Dalil: `backend/core/google_auth.py:84; backend/core/views.py:186,221; backend/core/test_login.py`.

**P1 — Bir IP uchun Google kirish limiti.** AuthThrottle Google start va callback bilan birga auth=20/hour savatidan foydalanadi. Bir public IP’dan 10 ta muvaffaqiyatli Google oqimi tugadi; 11 va 12 start 429 bo‘ldi. Bu bitta Wi-Fi, o‘quv markazi yoki umumiy NAT uchun kirishni to‘sadi. Google token almashuvi testda mock qilingan; throttling va account/session yozish real koddan o‘tdi.
Kerakli ish: Google OAuth oqimiga alohida, umumiy NAT’ni hisobga oladigan bounded limit ajratish; parol brute-force himoyasini saqlash.
Dalil: `backend/config/settings.py:58; backend/core/views.py:32; backend/core/google_auth.py:40,113`.

**P1 — Production baza va zaxirani tiklash tasdiqlanmagan.** Render Free ekani aytildi. Baza qaysi provayderda ekani va backup/restore borligi aniq emas; Supabase env faqat avatar storage uchun ham bo‘lishi mumkin. Menda production DB/Render boshqaruviga ulanish yo‘q. Kod DATABASE_URL/POSTGRES_HOST yo‘qligida SQLite’ga qayta oladi.
Kerakli ish: Real DB engine/host, doimiy saqlanish, zaxira va tiklash sinovini tasdiqlash; faqat shundan so‘ng production’da vaqtinchalik SQLite fallback’ini taqiqlash. Hech qanday production kalit/URLni chatga yuborish kerak emas.
Dalil: `backend/config/settings.py:36; docs/avatar-storage.md`.

**P1 — Render Free sovuq start va doimiy ishlash.** Render rasmiy hujjatiga ko‘ra Free web service 15 daqiqa faol trafik bo‘lmasa uxlaydi; qayta uyg‘onish taxminan bir daqiqa olishi mumkin. Ushbu audit davomida server faol edi, cold start real o‘lchanmadi.
Kerakli ish: Barqaror rasmiy ishga tushirish uchun doim yoqilgan backend ma’qul. Free qolsa, kichik beta, kechikish xabari va monitoring bilan boshlash; 100 parallel faol odamga kafolat bermaslik.
Dalil: `https://render.com/docs/free`.

**P1 — AI budjeti va real provider tekshiruvi.** Koddagi default umumiy limit kuniga 200 urinish, har foydalanuvchiga 10. 100 foydalanuvchiga 10 tadan ishlatish imkonini bu umumiy default bermaydi. Xatoli provider urinishlari ham hisoblanadi. Jonli deployment limitlari/kvotasi tekshirilmadi.
Kerakli ish: Haqiqiy Google/Gemini bilan pilot sinov, rejalashtirilgan budjetga mos limitlar va foydalanuvchiga aniq tushuntirish. Cheksiz AI deb e’lon qilmaslik.
Dalil: `backend/config/settings.py:103; backend/core/ruby_ai.py:97`.

**P2 — Kurslar va kelajak bo‘limlari.** Jonli katalogda kurs yo‘q. Ustozning o‘quvchi boshqaruvi, Workspace sinflar/kitoblar hali tayyor emas. Demo kurslar faqat test bazasiga qo‘yildi.
Kerakli ish: Bepul o‘quvchi beta e’lonini NorPad/Timer va tasdiqlangan vositalarga yo‘naltirish; kurs va mentorlik va’dasi uchun haqiqiy kontent/oqim tayyorlash.
Dalil: `live-health.json; 04-live-catalog-390.png; 15-local-teacher-students-placeholder.png`.

**P2 — Fon sinxronlash xarajati.** WorkspaceSync har 1.5 s siklda, har uchinchisida to‘liq Workspace GET qiladi: har tab uchun taxminan 4.5 s. 100 faol tab taxminan 22 GET/s bo‘lishi mumkin. 140KB workspace bilan bu bir necha MB/s trafik; haqiqiy hajm ishlatilishiga bog‘liq.
Kerakli ish: Katta auditoriyadan oldin hidden/idle tab polling’i, yengil revision tekshiruvi va to‘liq snapshot trafikini optimallashtirish.
Dalil: `src/components/WorkspaceSync.tsx:145`.

**Yuklama natijalari — faqat alohida test muhiti.**

Ishchi muhit CPU quota 4 vCPU, RAM limiti 32 GiB; Render Free bilan tenglashtirilmadi. Har hisobda 32 ta sintetik varaq (~140KB Workspace) bo‘ldi. Bu qisqa burst sinovi, uzoq muddatli soak/cold-start yoki haqiqiy Google/Gemini sinovi emas.

| Sinov | Hisob | So‘rov | Natija | p95 |
|---|---:|---:|---|---:|
| mixed authenticated read burst | 10 | 50 | {'200': 50} | 114.2 ms |
| mixed authenticated read burst | 50 | 250 | {'200': 250} | 556.1 ms |
| mixed authenticated read burst | 100 | 500 | {'200': 500} | 1127.6 ms |
| one real workspace save per user | 100 | 300 | {'200': 300} | 1220.5 ms |
| WS authenticate + inbox + ping | 100 | 100 ulanish | 100/100 o‘tdi | to‘liq ketma-ketlik 8088 ms |

Jami 1100 HTTP so‘rov 200 bo‘ldi. 100 ta parallel mixed-read bosqichi 4.71 s, 100 ta saqlash (CSRF+GET+PUT) bosqichi 2.96 s davom etdi. WS sinovi 8.17 s davom etdi; ulanishlar uzoq ushlab turilmadi. Bu natijalar production Render Free yoki Supabase connection limitini tasdiqlamaydi.

**Jonli holat.** Asosiy sahifa/auth/robots/sitemap/manifest 200. Google config enabled=true, googleOnly=false, teacherRegistrationOpen=false. Katalog 200, items=[]. Recovery anonim 401 qaytaradi — bu kutilgan himoya. Noma’lum API 404, DEBUG traceback ko‘rinmadi. Bu monitoring yoki uzluksiz uptime testi emas.

**UX va accessibility chegaralari.** 390 va 1440px’da ko‘rik qilindi; ichki asosiy sahifalarda gorizontal overflow qayd etilmadi. Native dialog bekor qilish, Timer holati va semantik progress mavjud. To‘liq keyboard/screen-reader/contrast auditi va haqiqiy Android/iOS o‘rnatish tekshiruvi qilinmadi; WCAG mosligi da’vo qilinmaydi. Demo kurs muqovasi/video xatosi audit muhitida kuzatildi, production kontent xatosi sifatida tasdiqlanmadi.

**Rasmlar va har bir bosqich izohi.**

**1. Landing va FAQ — Jonli: yaxshi.**
Mobil va desktop bosh sahifa, asosiy havolalar va FAQ ochildi; gorizontal overflow kuzatilmadi. Bu funksional sig‘im kafolati emas.

![Landing va FAQ: 01-live-landing-1440.png](../../../design-review/launch-readiness-oct28/01-live-landing-1440.png)

![Landing va FAQ: 01-live-landing-390.png](../../../design-review/launch-readiness-oct28/01-live-landing-390.png)

![Landing va FAQ: 02-live-faq.png](../../../design-review/launch-readiness-oct28/02-live-faq.png)

**2. Kirish va hisob xavfsizligi — Bloklovchi muammo.**
Jonli Google konfiguratsiyasi enabled=true, googleOnly=false. Alohida bazada email oldindan parol bilan ochilib, keyin Google bilan bog‘langanda eski parol hisobga va Workspace’ga kirishini saqlashi takrorlandi. Bir IP’dan 10 Google oqimidan so‘ng 11-chisi 429 bilan to‘xtadi. Haqiqiy foydalanuvchi bilan Google consent/callback yakunlanishi bu auditda tekshirilmadi.

![Kirish va hisob xavfsizligi: 03-live-login-1440.png](../../../design-review/launch-readiness-oct28/03-live-login-1440.png)

![Kirish va hisob xavfsizligi: 03-live-login-390.png](../../../design-review/launch-readiness-oct28/03-live-login-390.png)

**3. Bosh sahifa — Test serverida yaxshi.**
Yangi hisobning bo‘sh statistikasi, tezkor amallari va so‘nggi yozuvi ko‘rindi. Mobil sahifa ochildi. Bu yerda ko‘rinayotgan hisoblar faqat test hisoblaridir.

![Bosh sahifa: 05-local-dashboard.png](../../../design-review/launch-readiness-oct28/05-local-dashboard.png)

![Bosh sahifa: 16-local-mobile-dashboard.png](../../../design-review/launch-readiness-oct28/16-local-mobile-dashboard.png)

**4. NorPad — Test serverida o‘tdi.**
Haqiqiy API orqali varaq yaratildi, sarlavha va matn yozildi, server PUT=200 javob berdi, sahifa qayta yuklanganda yozuv saqlandi. O‘chirish/tiklash, ranglar va konfliktlar avtomatik testlarda tekshirildi. Footerning «Bu qurilmada saqlandi» matni server sinxronlanishini yanada aniqroq tushuntirishi mumkin.

![NorPad: 06-local-norpad.png](../../../design-review/launch-readiness-oct28/06-local-norpad.png)

![NorPad: 17-local-mobile-norpad.png](../../../design-review/launch-readiness-oct28/17-local-mobile-norpad.png)

![NorPad: 19-local-norpad-saved-after-reload.png](../../../design-review/launch-readiness-oct28/19-local-norpad-saved-after-reload.png)

**5. Timer — Test serverida o‘tdi.**
Vazifa kiritish, ishga tushirish, qayta yuklangandan keyin faol holatni saqlash va pauza tekshirildi. To‘liq sessiya/break/drift/persistence holatlari yangi frontend test run’da o‘tdi; brauzerda 25 daqiqa kutib sessiyani tugatish sinovi qilinmadi.

![Timer: 07-local-timer.png](../../../design-review/launch-readiness-oct28/07-local-timer.png)

![Timer: 20-local-timer-after-reload.png](../../../design-review/launch-readiness-oct28/20-local-timer-after-reload.png)

**6. RuddyAI — Jonli provider tasdiqlanmagan.**
Interfeys va o‘chirilgan provider holati test serverida tekshirildi. Bu rasmdagi «hali ulanmagan» xabari mahalliy test sozlamasidir, jonli AI buzilganining dalili emas. Jonli Gemini kaliti, javobi va real kvotasi uchun kirilgan hisob kerak. Kod defaulti: foydalanuvchiga 10 urinish/kun, umumiy 200 urinish/kun, 3 urinish/daqiqa; deployment env qiymatlari boshqacha bo‘lishi mumkin.

![RuddyAI: 08-local-ruddy-provider-disabled.png](../../../design-review/launch-readiness-oct28/08-local-ruddy-provider-disabled.png)

**7. Messenger — Test serverida o‘tdi.**
Ikki test hisobining qabul qilingan suhbati bilan haqiqiy WebSocket orqali xabar yuborildi va qayta ochilganda qoldi. 100 ta mahalliy WS auth/inbox/ping ketma-ketligini ham bajardi. Jonli Redis va haqiqiy qurilmalar orasidagi xabar almashish kirilgan production hisob bilan tekshirilmadi.

![Messenger: 09-local-messenger.png](../../../design-review/launch-readiness-oct28/09-local-messenger.png)

![Messenger: 21-local-messenger-persisted-message.png](../../../design-review/launch-readiness-oct28/21-local-messenger-persisted-message.png)

**8. Marketplace, Workspace va dars — Qisman tayyor.**
Jonli katalog API’si 0 ta kurs qaytardi va interfeys ham bo‘sh holatni ko‘rsatdi. Test bazasida 3 ta aniq Demo kurs bor; Workspace’da chiqishi va darsni qo‘lda tugatish yozilishi tekshirildi. Demo YouTube video va muqovalari audit brauzerida ochilmadi. Buni jonli kursning buzilishi deb atamaymiz, lekin haqiqiy video ijrosi o‘tgan deb ham aytmaymiz. «Mening sinflarim» va «Mening kitoblarim» keyingi yangilanish sifatida ko‘rsatilgan.

![Marketplace, Workspace va dars: 04-live-catalog-1440.png](../../../design-review/launch-readiness-oct28/04-live-catalog-1440.png)

![Marketplace, Workspace va dars: 04-live-catalog-390.png](../../../design-review/launch-readiness-oct28/04-live-catalog-390.png)

![Marketplace, Workspace va dars: 10-local-workspace.png](../../../design-review/launch-readiness-oct28/10-local-workspace.png)

![Marketplace, Workspace va dars: 22-local-course-viewer.png](../../../design-review/launch-readiness-oct28/22-local-course-viewer.png)

**9. Ustoz paneli — Qisman tayyor.**
Test ustozining ish maydoni va kurslar ro‘yxati ochildi; ustoz/owner ruxsatlari backend testlarida o‘tdi. «O‘quvchilarni boshqarish» hozir kutilyapti holatida. Jonlida yangi ustozlar qabuli yopiq; buni tayyor ustoz onboarding’i sifatida reklama qilmaslik kerak.

![Ustoz paneli: 13-local-teacher-dashboard.png](../../../design-review/launch-readiness-oct28/13-local-teacher-dashboard.png)

![Ustoz paneli: 14-local-teacher-courses.png](../../../design-review/launch-readiness-oct28/14-local-teacher-courses.png)

![Ustoz paneli: 15-local-teacher-students-placeholder.png](../../../design-review/launch-readiness-oct28/15-local-teacher-students-placeholder.png)

**10. Profil, sozlamalar va chiqish — Test serverida yaxshi.**
Profil va 6 ta sozlama guruhi desktop/mobilda ochildi, chiqish tasdiqlash dialogi va bekor qilish ishladi. Qurilma/recovery va maxfiy profil ruxsatlari backend testlarida o‘tdi. Jonli profil rasmi yuklashda Supabase bucket/credentials ishlashi bu auditda tekshirilmadi.

![Profil, sozlamalar va chiqish: 11-local-profile.png](../../../design-review/launch-readiness-oct28/11-local-profile.png)

![Profil, sozlamalar va chiqish: 12-local-settings.png](../../../design-review/launch-readiness-oct28/12-local-settings.png)

![Profil, sozlamalar va chiqish: 18-local-mobile-settings.png](../../../design-review/launch-readiness-oct28/18-local-mobile-settings.png)

![Profil, sozlamalar va chiqish: 23-local-logout-confirmation.png](../../../design-review/launch-readiness-oct28/23-local-logout-confirmation.png)

**11. PWA kirishi va o‘rnatish — Qisman tekshirildi.**
Jonli saytda emulyatsiya qilingan standalone oynasi landing o‘rniga loginga o‘tdi. Test serveridagi haqiqiy logout va root/Back navigatsiyasi login ichida qoldi. Brauzer o‘rnatish prompti bo‘lmaganda ko‘rsatma ochildi. Android/iOS’ga haqiqiy o‘rnatish, Chrome Desktop site va jismoniy pinch gesture sinovi qilinmadi. Mahalliy logout tasviridagi Google unavailable matni ataylab Google credentials berilmagan test muhitiga tegishli.

![PWA kirishi va o‘rnatish: 24-live-emulated-installed-login.png](../../../design-review/launch-readiness-oct28/24-live-emulated-installed-login.png)

![PWA kirishi va o‘rnatish: 25-local-installed-logout-auth.png](../../../design-review/launch-readiness-oct28/25-local-installed-logout-auth.png)

![PWA kirishi va o‘rnatish: 26-live-install-instructions.png](../../../design-review/launch-readiness-oct28/26-live-install-instructions.png)

**E’lon oldidan yakunlash tartibi.**

1. Hisob bog‘lash zaifligini yopish yoki mos Google-only siyosatiga o‘tish.
2. Google kirish limitini bir Wi-Fi/NAT bilan qayta sinash.
3. Real bazaning doimiyligi va backup’dan tiklanishini tasdiqlash.
4. 5–10 haqiqiy yangi foydalanuvchi bilan Google kirish, telefon/kompyuter, yozuv saqlash, Messenger va haqiqiy AI javobini tekshirish.
5. 10–20 kishilik pilotdan keyin jami 100 kishilik beta e’loni; monitoring va aniq fikr yuborish kanali bilan. Keng rasmiy relizdan oldin Free cold start va resurslarni qayta baholash.

**Manbalar va xom dalillar.**

- [Render Free rasmiy cheklovlari](https://render.com/docs/free)
- [Render Postgres backup hujjati](https://render.com/docs/postgresql-backups) — baza provayderi tasdiqlanmagan; Render Free Postgres haqidagi 30 kun/backup cheklovini aynan shu loyihaga tatbiq qilganimiz yo‘q.
- `live-health.json`, `auth-findings.json`, `local-http-load.json`, `local-ws-load.json`, `local-action-results.json`, `app-entry-results.json`, `public-browser-notes.json`, `local-tour-notes.json`.
- Skriptlar va rasmlar: `/workspace/design-review/launch-readiness-oct28/`.
