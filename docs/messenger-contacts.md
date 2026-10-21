# Kontaktlar, profil va alohida Messenger

## Foydalanuvchi uchun

- Messenger tepasida menyu, bo‘lim nomi va yangi kontakt tugmasi turadi. Profil, kontaktlar, sozlamalar, bloklanganlar, SMS taklifi va alohida Messenger yon menyuda ochiladi. Menyu va uning qoraytiruvchi foni faqat Messenger hududi ichida joylashadi; platformaning asosiy sidebarini yoki mobil pastki navigatsiyasini yopmaydi va bloklamaydi. Sidebar yig‘ilganda/o‘lcham o‘zgarganda chegaralar avtomatik moslashadi. Escape, ichki fonni bosish yoki fokusning tashqariga o‘tishi menyuni yopadi; platformaning boshqa boshqaruviga berilgan fokus qaytarib olinmaydi. `/chat` bosh sahifasida takroriy tashqi sarlavha yo‘q; o‘rnatish taklifi mavjud bo‘lsa menyuda chiqadi. Hisobdan chiqish ham shu yerda.
- Suhbat sarlavhasi yoki chat menyusidagi profil amali ixcham profil oynasini ochadi. Menyudagi “Mening profilim” ham shu ko‘rinishda. Xabar qoralamasi va faol suhbat saqlanadi; to‘liq profil va tahrirlash uchun alohida havolalar bor. Telefon va boshqa ma’lumotlar mavjud server maxfiylik qoidalari bilan olinadi. Maxfiy profil oldingi chat kartochkasidagi ism bilan to‘ldirilmaydi. Yuklanmagan/xatoli profil uchun kutish/qayta urinish ko‘rsatiladi.
- Bo‘sh joy 680 px yoki undan tor bo‘lsa, Messenger bir ustunga o‘tadi va suhbatdan ro‘yxatga qaytish tugmasi chiqadi. Bu o‘lchov butun brauzerga emas, Messenger uchun ajratilgan joyga bog‘liq; asosiy AnorDesk yon paneli ochiq bo‘lganda ham ishlaydi. Profil oynalari ekran balandligiga mos scroll qiladi, yopish tugmasi tepada qoladi. Ichki ulashish oynasida Escape faqat o‘sha oynani yopadi.
- Messenger → **Kontakt qo‘shish**: @username orqali topish, faqat o‘zingiz ko‘radigan nom bilan saqlash, saralangan deb belgilash. **Kontaktlarim** ro‘yxatidan suhbat ochiladi. Kontaktga saqlash maxfiy profilni ochmaydi va yozish ruxsatini bermaydi.
- **Kontakt qo‘shish → SMS orqali taklif qilish**: xalqaro raqam kiritiladi, o‘qish va maqsadlar uchun muhit haqidagi rasmiy taklif matni va platformaning bosh sahifasi havolasi ko‘rinadi. `sms:` havolasi foydalanuvchining qurilmasidagi SMS ilovasini ochadi; yuborishni foydalanuvchi tasdiqlaydi va operator o‘z tarifidan oladi. AnorDesk SMS gateway ishlatmaydi, xabar yuborilganini da’vo qilmaydi, taklif raqamini serverga yoki kontakt bazasiga yubormaydi. SMS ilovasi bo‘lmagan kompyuterda profil havolasini nusxalab ulashish mumkin. Android va iOS uchun composer havolalari moslashtirilgan; haqiqiy jo‘natish qurilmada tekshiriladi.
- **Kontaktni boshqarish**: nom/saralashni o‘zgartirish, kontaktdan chiqarish, bloklash yoki blokdan chiqarish. Bloklash ikkala tarafdan yangi xabar va suhbat so‘rovlarini to‘xtatadi; oldingi tarix saqlanadi. **Bloklanganlar** bo‘limida boshqariladi. Blok boshqa odamning blok yozuvini o‘chirmaydi.
- **Profil → Sozlamalar**: ixtiyoriy telefon raqami (`+998901234567`), uni kim ko‘rishi va kim yoza olishini tanlash. Raqam boshlang‘ich holatda faqat egasiga ko‘rinadi. “Kontaktlarim” ko‘rish ruxsati uchun raqam egasi ko‘ruvchini saqlagan bo‘lishi kerak. Maxfiy profil boshqa odamga raqamni ham ko‘rsatmaydi. Raqam tekshirilmagan: login, parolni tiklash, telefon orqali qidirish va tasdiqlangan shaxs belgisi uchun ishlatilmaydi.
- Yozish siyosati: **Hamma** (ochiq profilga yozish), **Avval suhbat so‘rovi**, **Faqat kontaktlarim**. Maxfiy profilga har doim avval qabul qilingan so‘rov kerak. “Faqat kontaktlarim”da oluvchi jo‘natuvchini saqlagan bo‘lishi shart; jo‘natuvchining oluvchini saqlashi ruxsat bermaydi. Oldingi qabul qilingan aloqa ham kontaktlar siyosatini chetlab o‘tmaydi.
- **Ulashish**: profil oynasi, Telegram, WhatsApp, SMS, qo‘llab-quvvatlangan qurilmada tizimning ulashish oynasi, nusxalanadigan havola. Maxfiy hisob ulashilganda username ishlatiladi. Nusxalash ruxsati bo‘lmasa qo‘lda tanlash mumkin. Escape, tashqarini bosish va yopish tugmasi ishlaydi, fokus tugmaga qaytadi.
- **Alohida Messenger**: `https://anordesk.uz/chat`. Sidebar va pastki asosiy navigatsiyasiz ochiladi, o‘z login/profil sahifalari bor. Mos brauzerda “O‘rnatish” yoki brauzerning “Bosh ekranga qo‘shish” amali bilan alohida oynada ishlatiladi. Bu PWA; native App Store/Play Store ilovasi emas. Profil/suhbat/kontaktlar mavjud AnorDesk hisobi va backend bilan umumiy.

## API va chegaralar

| Endpoint | Amallar |
| --- | --- |
| `/api/messenger/contacts/` | GET (q, cursor), POST (userId, label, favorite) |
| `/api/messenger/contacts/<user-id>/` | GET, PATCH (label, favorite), DELETE |
| `/api/messenger/blocks/` | GET (cursor) |
| `/api/messenger/blocks/<user-id>/` | GET (o‘z blok holati), PUT, DELETE |
| `/api/me/` | Mavjud PATCH: phoneNumber, phoneVisibility, messagePolicy |

REST autentifikatsiyasi JWT orqali; identity faqat tekshirilgan tokendan olinadi. Klient owner/role/phoneVerified maydonlari bilan ruxsatni oshira olmaydi. Kontaktlar va bloklar faqat egasiga tegishli, javoblar `private, no-store`. Maxfiy profillar username va ichki ID bilan qaytadi; boshqa profil maydonlari berilmaydi. Telefon raqami katalogga qo‘shilmagan. Profil javoblari ko‘ruvchiga bog‘liq bo‘lgani uchun cache qilinmaydi.

Bir sahifada 40 natija; bir hisobga 1000 kontakt va 10000 blok. Kontakt JSON tanasi 4 KiB bilan chegaralangan; chuqur/malformed JSON 400 beradi. Begona yozuvlar, o‘zini qo‘shish va noto‘g‘ri qiymatlar rad qilinadi. HTTP address book endpointlari 60/min hisob limiti va mavjud default cache’ni ishlatadi; ko‘p processli deployda bu cache’ni umumiy backendga ko‘chirish kerak. WS amallari mavjud Redis limitlaridan foydalanadi. DB uniqueness/check constraint va tranzaksiya row locklari juftlar va amallarni tartiblaydi. Bloklash va kontakt ruxsati o‘zgarishlari mavjud suhbatning har ikki klientiga versiyalangan hodisa beradi, har yangi send/request serverdagi holatni qayta tekshiradi.

`messenger.webmanifest`ning scope/start/id qiymatlari `/chat`. Service worker faqat shu yo‘ldagi navigatsiya uchun statik offline ogohlantirish beradi; xabarlar, tokenlar, profil, avatar va API javoblarini saqlamaydi yoki intercept qilmaydi. Offline xabar yuborish va ilova yopiq paytdagi push bu o‘zgarishga kirmaydi.

Frontend frame embedding, object embedding va base URL almashtirishga qarshi CSP direktivalari, nosniff va referrer headerlarini beradi. Bular to‘liq CSP yoki barcha hujumlarga kafolat emas. HTTPS/WSS va serverdagi ruxsat tekshiruvlari mavjud; end-to-end shifrlash qo‘shilmagan. Yangi JWT 15 daqiqalik, eski berilgan tokenlar avtomatik bekor qilinmaydi; refresh/logout revocation siyosati mavjudligicha qoladi.

## Tekshirish

`core.0013` va `messaging.0006`ni `manage.py migrate` bilan qo‘llang. Yangi tashqi xizmat yoki secret kerak emas; mavjud `GOOGLE_AUTH_ONLY=0` tanlovini Google sozlanguncha saqlang.

`messaging.test_contacts` owner isolation, private DTO, telefon ko‘rinishi yo‘nalishi, noto‘g‘ri payload/ID, pagination, soxta verified/role, bloklash va kontaktga asoslangan yozish ruxsatlarini tekshiradi. Realtime test haqiqiy Redis bilan HTTP blok hodisasi ikki socketga yetishini, soxta send frame rad etilishini va unblockdan keyin yuborishni tekshiradi. `tests/chat-app.mjs` SMS URI injection, Android/iOS composer, xavfsiz sign-in return, manifest va private API’ni cache qilmaslikni tekshiradi. Brauzerda 320/390/1440 px, ikki hisob, ulashish va clipboard fallback, fokus, real kontakt saqlash, blok/unblock va logout tekshiriladi. Haqiqiy telefon bilan SMS composer ochilishi va foydalanuvchining tasdiqlashi alohida tekshiriladi.
