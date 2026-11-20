# AnorDesk Agent Workflow Rules

Ushbu qoidalar AnorDesk loyihasida ishlovchi barcha AI agentlar (Antigravity va boshqalar) uchun majburiy hisoblanadi.

## 1. Muhandislik Darajasi va Standartlar (Senior Staff Engineer)
- Loyihada doimo Senior Staff Engineer (Master) darajasida fikrla va harakat qil.
- Kod yozish yoki arxitektura bo'yicha qaror qabul qilishdan oldin taxminlarga tayanma:
  - **Context7**: React, TypeScript, Zustand, Vite, Django, Channels va boshqa kutubxonalarning eng so'nggi rasmiy hujjatlarini tekshir.
  - **Modern Web Guidance**: Zamonaviy HTML/CSS va brauzer standartlari (accessibility, web APIs, semantic markup) talablariga qat'iy rioya qil.

## 2. O'zgarishlarni Rejalashtirish va Qat'iy Cheklovlar
- Har qanday katta yoki strukturaviy o'zgarishdan oldin qisqa, aniq va amaliy harakat rejasini taqdim et va tasdiqlat.
- **Taqiqlangan hududlar (Ruxsatsiz tegilmasin):**
  - **Ustoz (Teacher) rejimi pauzasi**: Mavjud o'qituvchi logikasi va cheklovlariga tegma.
  - **Dizayn tizimi**: Mavjud ultra-minimalist qorong'u rejim (dark-mode) va anor-qizil (Deep Violet/Anor accent) rang tizimini, UI tokenlarini buzma.
  - **Ma'lumotlar bazasi (DB/Supabase)**: Haqiqiy foydalanuvchi ma'lumotlariga, ishlab chiqarish jadvallariga yoki tasdiqlanmagan destruktiv migratsiyalarga aslo tegilmasin.
  - Belgilanmagan begona fayllarni ortiqcha o'zgartirma yoki o'chirma.

## 3. Majburiy Verifikatsiya va Sifat Tekshiruvi (Definition of Done)
Har bir o'zgarish kiritilgandan so'ng, commit qilishdan oldin quyidagi tekshiruvlar 100% yashil bo'lishi shart:
1. **Frontend Linter:** `npm run lint` (`oxlint`) — 0 ta xato.
2. **TypeScript & Build:** `npm run build` (`tsc -b && vite build && node scripts/prerender-landing.mjs`) — muvaffaqiyatli yakunlanishi kerak.
3. **Frontend Testlar:** Barcha mavjud unit testlar (`tests/*.mjs`) 100% PASS bo'lishi shart.
4. **Backend Tizim Tekshiruvi:** `python manage.py check` — 0 issues (0 silenced). Python fayllar uchun `py_compile` orqali sintaksis tasdiqlansin.

## 4. Xavfsiz Git Oqimi (Safe Commit & Push)
- Faqat va faqat barcha testlar, lint va build muammosiz o'tgandagina git commit va `git push origin main` qil.
- Agar biror test yoki tekshiruv yiqilsa:
  - Hech qachon push qilma.
  - Xatoning aniq sababini, faylini va satrini aniqla.
  - Tuzatish rejasini ber va tasdiq bilan bartaraf et.
