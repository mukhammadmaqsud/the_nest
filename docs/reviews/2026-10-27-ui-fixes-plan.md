# AnorDesk — sakkizta UI va funksional tuzatish rejasi

Sana: 2026-10-27. Tekshirilgan asos: `93e4256`.

Holat: foydalanuvchi amaliy ishni boshlashga ko‘rsatma berdi. Sakkizta band hamda quyidagi ikki qo‘shimcha band bajarilmoqda. Yakuniy tekshiruv dalillari pastga qo‘shiladi.

## Ishlash chegarasi

- Mavjud qorong‘i uslub, foydalanuvchi tanlagan aksent, umumiy tugma va modal komponentlarini saqlash.
- Butun sahifalarni qayta yozish o‘rniga ko‘rsatilgan muammolarni tuzatish.
- Landing ushbu ish doirasiga kirmaydi.
- Shaxsiy profil, suhbatlar, yozuvlar va savat ustida tekshiruvlar uchun alohida sinov ma’lumotlaridan foydalanish.
- Mavjud klaviatura, Back/Escape, fokus, hisoblar izolyatsiyasi va saqlash oqimlarini saqlash.

## 1. RuddyAI scrollbari

**Topilma:** `ruby.css` ichida `.ruby-scroll` va `.ruby-history-list` uchun faqat `scrollbar-width: thin` bor. Rang, yo‘lak va WebKit ko‘rinishi bir xil boshqarilmagan. Umumiy `scrollbar-thin` uslubi mavjud.

**O‘zgarish:** suhbat oynasi va tarix ro‘yxatiga umumiy tizimga mos, qorong‘i fonda ko‘rinadigan ixcham scrollbar berish. Uzun yozuvli textarea va javobdagi kod/jadvalning alohida scrollini ham tekshirish. Kerak bo‘lsa faqat RuddyAI doirasida uslub qo‘shish.

**Tayyor mezoni:** oq yo‘lak qolmaydi; uzun suhbat aylantiriladi; yangi javobga avtomatik ergashish ishlaydi; eski javobni o‘qish uchun yuqoriga chiqqanda sahifa majburan pastga sakramaydi. Chromium/Firefox va mobil aylantirish tekshiriladi.

**Asosiy joylar:** `src/modules/ruby/ruby.css`, `RubyAI.tsx`, `src/styles/globals.css`.

## 2. Maxfiy profilni ulashish

**Topilma:** `ProfileShareActions.tsx` maxfiy hisob haqida matn ko‘rsatadi, lekin Telegram, WhatsApp, SMS, nusxalash va native share imkoniyatlarini baribir chiqaradi. Shu komponent Messenger, to‘liq profil va shaxsiy profil ichida ishlatiladi.

**O‘zgarish:** “Ulashish” tugmasi qoladi. Maxfiy hisobda bosilganda “Bu maxfiy hisob. Uni ulashib bo‘lmaydi” mazmunidagi ixcham tushuntirish ochiladi. Ulashish havolalari, URL maydoni va nusxalash tugmalari bu holatda chiqmaydi. Native share va copy handlerlarida ham tekshiruv bo‘ladi. Profil ochiqligi aniqlanmagan bo‘lsa, ulashish yoqilmaydi.

**Tayyor mezoni:** maxfiy hisobda tashqi ulashish yoki clipboard chaqirilmaydi; ism/rasm yashirish siyosati saqlanadi; ochiq hisobni ulashish avvalgidek ishlaydi. Messenger ichidagi kichik profil ham, to‘liq profil ham tekshiriladi. Maxfiy profilning mavjud server himoyasi saqlanadi.

**Asosiy joylar:** `src/modules/profile/ProfileShareActions.tsx`, `src/modules/messenger/MessengerProfile.tsx`, `PublicProfile.tsx`, `ProfilePage.tsx`.

## 3. Daftarsiz varaqlar va varaq rangi

**Topilma:** `NotesList.tsx` daftarsiz guruh sarlavhasida ham, uning har bir varag‘ida ham o‘xshash `FileText` ishlatadi. Varaq va guruh iyerarxiyasi zaif. `Notebook.color` bor, ammo `Note` va `NotePatch` ichida rang yo‘q. Backend workspace validatsiyasi ham varaqdagi yangi rang maydonini hozir qabul qilmaydi.

**O‘zgarishlar:**

- “Daftarsiz varaqlar” guruhini alohida guruh belgisi, sarlavha, son va aniq ichki joylashuv bilan ajratish. Har varaqda bittadan izchil varaq belgisi bo‘ladi. Kerak bo‘lsa “Hali daftarga biriktirilmagan” izohini qisqa yordamchi matn sifatida berish.
- Varaq menyusiga “Varaq rangi” qo‘shish. Mavjud daftar palitrasini qayta ishlatish, standart rangga qaytish imkonini berish.
- Rang ro‘yxatdagi varaq belgisida ko‘rinadi; qog‘oz foni yoki matn rangini o‘zgartirish bilan aralashtirilmaydi. Tanlangan varaq holati rangdan tashqari ham bilinadi.
- `Note.color?` maydonini store, patch, saqlash/validatsiya, nusxalash va savatdan tiklash oqimidan o‘tkazish. Eski rangsiz yozuvlar o‘z holicha ochiladi. Server faqat tekshirilgan hex rangni qabul qiladi.
- Rang varaqni boshqa daftarga ko‘chirish, qayta yuklash, boshqa qurilmada ochish va sinxronlashda saqlanadi. Varaq va daftarni ichidagi varaqlari bilan tiklash ham qamrab olinadi.

**Tayyor mezoni:** guruhni varaqdan ajratish oson; rangni tanlash va standartga qaytarish ishlaydi; nusxada va tiklangan varaqda rang yo‘qolmaydi; eski kontent va formatlash saqlanadi.

**Asosiy joylar:** `src/modules/norpad/NotesList.tsx`, `NoteActions.tsx`, `NotebookSettings.tsx`, `norpad.css`, `src/store/useNorPadStore.ts`, `src/lib/notebookColors.ts`, `workspaceMerge.ts`, `backend/core/workspace_validation.py`, `norpad_trash.py`.

## 4. NorPad kutubxona headeri va qidiruv

**Topilma:** rasmdagi joy — kutubxonaning logo, yangi varaq/daftar va qidiruv qismi. `NotesList.tsx` yaratish tugmalarini shu yerga qo‘yadi; `norpad.css` va umumiy tugma/mobil qoidalari birgalikda o‘lchamni belgilaydi. Qidiruv matni `#d4d4d8`, placeholder alohida nazorat qilinmagan.

**O‘zgarish:** headerdagi ortiqcha vizual og‘irlikni kamaytirish; “Yangi varaq” va “Yangi daftar” amallarini o‘lchami hamda mazmuni bilan aniq ajratish. Qidiruvning balandligi, chetlari, ichki masofasi, ikonasi, matn va placeholder kontrastini bir tizimga keltirish. Qidiruvni tozalash va natijasiz holatni saqlash.

**Tayyor mezoni:** tugmalar desktopda ixcham, telefonda bosish maydoni kamida 44px; qidiruv yozuvi o‘qiladi, placeholder esa yozilgan matndan farqlanadi. Fokus aniq ko‘rinadi, iOS’da fokuslanganda noqulay zoom bo‘lmaydi. Yangi varaq kerakli daftar yoki daftarsiz bo‘limda yaratilishi va qidiruv natijalari ishlashi tekshiriladi.

**Asosiy joylar:** `NotesList.tsx`, `norpad.css`, `src/styles/mobile.css`, `globals.css`.

## 5. RuddyAI suhbatlar ro‘yxati va mahkamlash

**Topilma:** `History.tsx` menyusida faqat nomlash va o‘chirish bor. `RubyConversation` modelida, API summary/detail javobida va frontend turida mahkamlash metama’lumoti yo‘q. Tarix hozir 30 tadan, `updated_at` bo‘yicha cursor bilan keladi.

**O‘zgarishlar:**

- Ro‘yxat sarlavhasi, yangi suhbat tugmasi, suhbat nomi/metadata va uch nuqta menyusini mavjud platforma uslubida tartibga keltirish. Bir paytda faqat faol suhbat ajratiladi; hover, fokus va ochiq menyu holatlari tushunarli bo‘ladi.
- Menyuga “Mahkamlash” / “Mahkamlashni bekor qilish” qo‘shish. Mahkamlanganlar yuqorida, kichik pin belgisi va aniq guruh sarlavhasi bilan ko‘rinadi.
- Serverda nullable mahkamlash vaqti yoki unga teng metadata, migratsiya, himoyalangan PATCH va API javobi qo‘shiladi. Frontend store va turlari yangilanadi. Eski suhbatlarda standart holat — mahkamlanmagan.
- Mahkamlash faqat o‘z hisobining suhbatiga qo‘llanadi; yangi AI javobi yaratmaydi va quota ishlatmaydi. Xato bo‘lsa UI muvaffaqiyat bo‘lgandek qolmaydi.
- Pagination qayta tekshiriladi: eski yoki keyingi sahifadagi mahkamlangan suhbat ham yuqorida topilishi kerak; takroriy yoki yo‘qolgan qator bo‘lmaydi. API eski mijozlar uchun mos qoladi. Mahkamlash vaqti suhbatning oxirgi xabar sanasi bilan aralashtirilmaydi.

**Tayyor mezoni:** pin/unpin, refresh, qayta kirish, boshqa qurilma, nomlash/o‘chirish va 30 tadan ko‘p suhbat bilan ishlaydi. Hisob almashganda metadata va kechikkan javoblar boshqa hisobga ko‘chmaydi. Suhbat draftlari va panelning yopiq boshlanishi saqlanadi.

**Asosiy joylar:** `src/modules/ruby/History.tsx`, `ruby.css`, `ruby.ts`, `src/store/useRubyStore.ts`, `backend/core/models.py`, `ruby_history.py`, yangi migratsiya.

## 6. Savatni birdan tozalash

**Topilma:** `TrashDialog.tsx` va serverda faqat bittalik tiklash/butunlay o‘chirish bor. Ro‘yxat 100 tadan keladi. Daftar ichidagi o‘chirilgan varaqlar guruhlanadi; eski arxiv nusxalari ham mavjud.

**O‘zgarish:** savatga “Savatni tozalash” qo‘shish. Tasdiq oynasi barcha o‘chirilgan daftarlar va ularning varaqlari, shuningdek alohida varaqlar tiklab bo‘lmaydigan tarzda o‘chishini tushuntiradi. Bo‘sh savatda tugma faol bo‘lmaydi. Ishlayotganda ikki marta bosish bloklanadi.

**Server talabi:** bittalik DELETE’larni ketma-ket yuborish o‘rniga account-scoped, CSRF bilan himoyalangan, revision tekshiradigan bitta tranzaksiyali amal. Barcha sahifalardagi savat elementlari va ularga tegishli eski arxiv versiyalari tozalanadi. Faol daftar/varaqlar, boshqa hisob va Timer tarixi tegilmaydi. `409` bo‘lsa ro‘yxat yangilanadi va foydalanuvchi yana ko‘rib tasdiqlaydi; destruktiv amal avtomatik takrorlanmaydi.

**Tayyor mezoni:** bekor qilish hech narsani o‘chirmaydi; tasdiqdan keyin barcha savat bo‘shaydi; 100 tadan ortiq yozuv, daftar ichidagi varaqlar, eski nusxalar, hisob izolyatsiyasi, xato va parallel qurilma holatlari tekshiriladi. Sinov uchun real foydalanuvchi savati ishlatilmaydi.

**Asosiy joylar:** `src/modules/norpad/TrashDialog.tsx`, `trash.ts`, `backend/core/norpad_trash.py`, `backend/config/urls.py`, `backend/core/test_norpad_trash.py`.

## 7. NorPad qator va paragraf oralig‘i

**Topilma:** `globals.css` ichidagi `.norpad-prose p` desktopda `line-height: 1.95`, `margin-bottom: 1.2em`; mobilida `1.8` va `1em`. Ro‘yxatlar `line-height: 1.9` va ichki paragraf masofasini oladi. Bu oddiy yozuv va punktlarda ortiqcha bo‘shliq beradi.

**O‘zgarish:** oddiy matn uchun taxminan 1.6–1.7 qator oralig‘i, paragraflar orasida 0.6–0.75em boshlang‘ich qiymat bilan ko‘rib chiqish. Ro‘yxat ichki paragraflarini yanada ixchamlashtirish. Sarlavha, iqtibos, kod va jadval uchun mos iyerarxiya saqlanadi. Yakuniy qiymatlar brauzerda haqiqiy kontent bilan tanlanadi.

**Tayyor mezoni:** yangi va eski yozuvlarda Enter / Shift+Enter, uzun matn, punktlar va ichma-ich ro‘yxat o‘qiladi. Saqlangan hujjat yoki foydalanuvchi qo‘ygan bo‘sh qatorlar o‘chirilmaydi; tuzatish NorPad uslubida bajariladi va RuddyAI matniga ta’sir qilmaydi.

**Asosiy joylar:** `src/styles/globals.css`, `src/modules/norpad/Editor.tsx`, `norpad.css`.

## 8. Sidebar’dan chiqishni tasdiqlash

**Topilma:** sidebar ochiq/yopiq ko‘rinishlari `AccountActions compact` ishlatadi. Tugma hozir odatda darhol `signOut` chaqiradi. Sozlamalarda alohida `onSignOutRequested` orqali saqlanmagan draftlar himoyasi bor.

**O‘zgarish:** umumiy `AccountActions` oqimiga “Hisobdan chiqishga rozimisiz?” tasdiq oynasi qo‘shish. “Bekor qilish” va “Chiqish” bo‘ladi; dastlabki fokus xavfsiz bekor qilish amalida. Sozlamalardagi draft eslatmasi shu tasdiq bilan uyg‘unlashtiriladi — ketma-ket ikkita tasdiq oynasi chiqmaydi.

**Tayyor mezoni:** Cancel / Escape / Back sessiyani saqlaydi va logout so‘rovi yubormaydi. Faqat tasdiqdan keyin mavjud `flushWorkspace()` → `logout()` → tegishli login route ketma-ketligi ishlaydi. Saqlash yoki logout xatosida hisob holati noto‘g‘ri tozalanmaydi, yozuvlar saqlanadi va xato ko‘rsatiladi. Student/teacher, sidebar ochiq/yopiq hamda shu umumiy tugma ishlatiladigan Messenger holatlari tekshiriladi. Profilni bosish profilni ochishda davom etadi.

**Asosiy joylar:** `src/modules/profile/AccountActions.tsx`, `ProfileSettings.tsx`, `src/layouts/Sidebar.tsx`, `src/components/ui/Modal.tsx`, mavjud Back/Escape va workspace flush mexanizmlari.

## Bajarish tartibi va yakuniy tekshiruv

1. Maxfiy ulashish va hisobdan chiqish oqimlarini tuzatish — vazifalar **2, 8**.
2. NorPad header/guruh iyerarxiyasi va matn oralig‘i — **4, 3 ning ko‘rinish qismi, 7**.
3. Varaq rangini serverdan UI’gacha to‘liq qo‘shish — **3**.
4. RuddyAI scrollbar, tarix ko‘rinishi va serverda saqlanadigan mahkamlash — **1, 5**.
5. Savatni tozalashni alohida tranzaksiyali amal sifatida qo‘shish — **6**.
6. Quyidagi tekshiruvlar, so‘ng bitta yakuniy ko‘rib chiqish va deploy.

Backend note-color validatsiyasi va conversation pin migratsiyasi yangi frontenddan oldin yoki u bilan muvofiqlashtirib chiqariladi. Mavjud yozuvlar va suhbatlar uchun mos standartlar saqlanadi.

Tekshiruv: 390/768/1024/1440px va 320px tor ekran; tanlangan rang mavzulari; klaviatura/fokus/Back/Escape; ochiq va maxfiy profil; uzun suhbat/uzun daftar ro‘yxati; qayta yuklash va ikki qurilma; muvaffaqiyatsiz API javobi va sekin so‘rov. Native clipboard/share chaqiriqlari sinovda alohida kuzatiladi.

Maqsadli avtomatik tekshiruvlar mavjud `tests/ruby-ai.mjs`, `tests/norpad-store.mjs`, `tests/workspace-merge.mjs`, `tests/profile-sharing.mjs`, `tests/back-navigation.mjs`, `tests/workspace-flush.mjs` va backend `test_ruby_history.py`, `test_norpad_trash.py` hamda workspace validatsiya testlari asosida kengaytiriladi. O‘zgarish ta’sir qilgan xulqni tekshiradigan testlar yoziladi; CSS qiymatlarini shunchaki takrorlaydigan testlar qo‘shilmaydi. Yakunda build, lint, i18n va migratsiyalar mosligi tekshiriladi.

Keyingi ish boshlanishida avval joriy git holati va shu fayl qayta ko‘riladi. Bajarilgan bandlar dalili bilan belgilanadi; amalda tekshirilmagan band “tayyor” deb yozilmaydi.

## Qo‘shimcha talablar

9. Barcha scroll joylari: asosiy sahifalar, RuddyAI, NorPad, Messenger, sozlamalar, modallar, uzun textarea, jadval va kod bloklarini bir xil qorong‘i scrollbar tizimiga keltirish. Keraksiz ichma-ich scroll, oq yo‘lak, gorizontal toshish va yopiq/pastda qoladigan amallarni tekshirish. Mobil touch-scroll va kerakli gorizontal scroll saqlanadi.
10. Profil sozlamalari: mavjud oltita bo‘limni saqlagan holda nomlar, izohlar, forma guruhlari, profil ko‘rinishi/maxfiylik holati va saqlash holatini soddalashtirish. Desktop menyusida ham qisqa izohlar ko‘rinadi; profil formasida shaxsiy ma’lumotlar bilan o‘qish maqsadlari aniq ajratiladi. Draftlar, mustaqil saqlash, Back/fokus va o‘zgarishlarni bekor qilish himoyasi saqlanadi.

## Amalga oshirish va tekshiruv natijalari

- [x] 1–8: scrollbar, maxfiy ulashish, varaq rangi/iyerarxiyasi, NorPad header/qidiruv, pin/unpin, butun savat, matn oralig‘i, chiqish tasdig‘i qo‘shildi.
- [x] 9–10: umumiy scrollbar tizimi va profil sozlamalarining izohlari/guruhlari/saqlash holati yangilandi.
- [x] 27 ta frontend test fayli, 221 ta backend testi PostgreSQL 17 / Redis 7.4 bilan o‘tdi. Dastlab SQLite/Redis yo‘q muhitidagi ikki parallel test infratuzilma sabab yiqilgan; kerakli servislar bilan to‘liq to‘plam muvaffaqiyatli tugadi.
- [x] Build, lint, i18n va migratsiya mosligi.
- [x] Brauzer: 320/390/768/1024/1440px; ko‘rinish va toshish. 390/1440px’da rang saqlanishi, qidiruv, paragraf oralig‘i, pin/unpin, eskirgan revision, butun savat, maxfiy ulashish va logout bekor qilish/xato/tasdiq holatlari. Sozlamalarda mustaqil saqlash, draftlar, Back/fokus va teacher/standalone yo‘llari qayta tekshirildi. Sinov ma’lumotlari va API fixture’lari ishlatildi.
- Backend relizi: `1233db8`. Serverning yangi API marshruti tayyor bo‘lgach frontend chiqariladi; jonli reliz holati yakuniy javobda qayd etiladi.

Brauzer skriptlari va rasmlar: `/workspace/design-review/ui-fixes-oct27/`.

Qo‘shimcha jonli topilma: production’dagi noma’lum API yo‘li Django DEBUG tafsilotlarini ko‘rsatgan. Render muhitida DEBUG’ni majburan o‘chiradigan qoida va konfiguratsiya regressiya testi qo‘shildi; secret tekshiruvi saqlanadi. Bu o‘zgarish alohida reliz bilan kuzatiladi.
