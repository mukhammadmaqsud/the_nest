# NorPad

Daftarlar rangli muqova va varaq soni bilan, varaqlar esa matn parchasi va tahrir vaqti bilan ajratiladi. Daftarlar boshida yopiq; qidiruv sarlavha va matndan izlab, mos daftarlarni ochib ko‘rsatadi. Daftar amallari yangi varaq yaratish, nomlash va o‘chirishni o‘z ichiga oladi. Daftarni o‘chirish varaqlarni yo‘qotmaydi: ular “Daftarsiz varaqlar”ga ko‘chadi.

Varaq menyusida boshqa daftarga ko‘chirish, to‘liq nusxa yaratish va tasdiqlab o‘chirish mavjud. Menyu amallari muharrirning kutayotgan 400 ms qoralamasini oldin saqlaydi. Matn, jadvallar va turli marker ranglari Tiptap JSON ko‘rinishida avvalgi Workspace sinxronlash orqali hisobning boshqa qurilmalariga ham boradi. Saqlangan yozuvlar formatini o‘zgartiruvchi migratsiya yoki yangi xizmat talab qilinmaydi.

Marker oltita rang va belgilashni olib tashlashni taklif qiladi. Varaq ko‘rinishida oddiy, chiziqli, katakli va nuqtali fonlar hamda mavzu, iliq, okean va binafsha tuslari bor. Varaq ko‘rinishi shu brauzerda hisob bo‘yicha saqlanadigan afzallik; matnga qo‘shilmaydi va qurilmalararo sinxronlanmaydi. Brauzer saqlashga ruxsat bermasa ham muharrir ishlaydi.

Interfeys ekran kengligidan tashqari NorPad konteynerining haqiqiy kengligiga ham qaraydi: platforma sidebari ochiq planshetda ham joy toraysa bitta panel ko‘rinadi. Kenglik 760 px yoki kichik bo‘lsa, daftarlar va muharrir navbat bilan ochiladi. Back/Escape muharrirdan kutubxonaga, ochiq menyu yoki dialogdan esa bir bosqich orqaga qaytadi. Tor holatda format tugmalari yonlama suriladi; klaviatura ochilganda mobil pastki navigatsiya matn yozish joyini egallamaydi. Animatsiyalar reduced-motion sozlamasini hisobga oladi.

Tekshiruvlar: `node tests/norpad-store.mjs`, `node tests/norpad-title.mjs`, Workspace flush/sync/merge/device testlari. Brauzer tekshiruvi haqiqiy lokal Django/PostgreSQL bilan 320, 390, 768 va 1440 px ekranlarda bajariladi; fizik telefonning klaviaturasi va tizim Back tugmasini ham qurilmada tekshirish mumkin.
