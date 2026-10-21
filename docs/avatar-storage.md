# Profil rasmlari: Supabase Storage

Profil rasmlari Supabase Storage’da saqlanadi. AnorDesk’ning mavjud PostgreSQL bazasi va Render’dagi `DATABASE_URL` o‘zgarmaydi. DB’da rasm baytlari yoki base64 emas, kichik fayl identifikatori saqlanadi.

## Supabase sozlash

1. Supabase Free loyihasini yarating, masalan `anordesk-media`. Render bilan bir hududga yaqin Europe/Frankfurt qulay; boshqa hududdagi loyiha ham ishlaydi. PostgreSQL parolini xavfsiz joyda saqlang; bu parol Storage API kaliti emas.
2. **Storage → New bucket**: nomi `avatars`, **Public bucket** yoqilgan. Imkon bo‘lsa fayl hajmini 2 MB va MIME turlarini `image/jpeg`, `image/png`, `image/webp` bilan cheklang. Backend ham ushbu cheklovlarni tekshiradi.
3. Project Settings’dan **Project URL** va **API Keys → Secret keys** dagi `sb_secret_…` kalitini oling. Eski **Legacy API keys → service_role** JWT kaliti ham ishlaydi. `anon`/publishable kaliti kerak emas. Secret/service_role kaliti maxfiy: chat, repozitoriy yoki frontendga joylamang.
4. **Render → the_nest → Environment** orqali quyidagilarni saqlang:

   ```dotenv
   SUPABASE_URL=https://PROJECT_REF.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=SERVER_ONLY_SERVICE_ROLE_KEY
   SUPABASE_AVATAR_BUCKET=avatars
   ```

5. Backendni deploy qiling; odatdagi build `migrate` orqali `core.0012` migratsiyasini qo‘llaydi. Oddiy kirish uchun amaldagi `GOOGLE_AUTH_ONLY=0` qiymatini o‘zgartirish kerak emas.

Bucket public bo‘lsa rasmlar URL orqali ochiladi, ammo rasm yozish uchun backendning maxfiy kaliti talab qilinadi. `anon` roliga umumiy yozish/o‘chirish policy’sini qo‘shmang. AnorDesk maxfiy profilning avatar URL’i va boshqa yopiq ma’lumotlarini qidiruv yoki public profil API’sida bermaydi. Public URL’ni avval bilgan odam shu faylni ochishi mumkin; profil maxfiyligini o‘zgartirish bucketni private qilmaydi.

## Ishlash tartibi

- Backend JPEG/PNG/WebP, 2 MB gacha, o‘lchamlari 4096×4096 gacha bo‘lgan rasmlarni qabul qiladi. EXIF yo‘nalishini to‘g‘rilaydi, 512×512 chegarasiga kichraytiradi va metadatasiz WebP saqlaydi.
- Har rasm yangi tasodifiy fayl nomiga ega: almashtirilgan rasm brauzer keshidagi eskisiga aralashmaydi. DB saqlangach eski faylni tozalashga uriniladi; tozalashdagi uzilish yangi saqlashni bekor qilmaydi.
- Profil javobidagi CDN URL keyinchalik Render fayl tizimi bo‘shasa ham ishlaydi. Avatar URL’ini tuzish uchun storage kalitini o‘qish yoki Supabase’ga so‘rov yuborish kerak emas.
- Supabase ulanmagan, bucket private yoki upload muvaffaqiyatsiz bo‘lsa, production yangi avatar uchun aniq 503 qaytaradi va oldingi avatar saqlanadi. Bio va boshqa profil maydonlarini tahrirlash ishlashda davom etadi.
- `SUPABASE_SERVICE_ROLE_KEY` o‘zgaruvchisi yangi `sb_secret_…` va eski `service_role` JWT kalitlarini qabul qiladi. Yangi secret kaliti faqat `apikey` headerida, eski JWT esa `apikey` va `Authorization: Bearer` headerlarida yuboriladi.
- DEBUG rejimidagi mahalliy ishlab chiqishda Supabase sozlanmasa, mahalliy fayl saqlash ishlaydi.

## Eski rasmlar

`/media/avatars/<filename>` yo‘li mavjud mahalliy avatarlarni production’da ham beradi. Render Free deployidan keyin allaqachon yo‘qolgan faylni URL yoki DB yozuvidan tiklab bo‘lmaydi: foydalanuvchi uni Supabase ulangach qayta yuklashi kerak. Buzilgan rasm o‘rnida ilova ism bosh harfini ko‘rsatadi.

## Tekshirish

Profil sozlamasidan rasm yuklang, boshqa ochiq profil/Messenger oynasida ko‘rinishini tekshiring, keyin backend redeployidan so‘ng qayta oching. API javobidagi avatar manzili `https://PROJECT_REF.supabase.co/storage/v1/object/public/avatars/…webp` bo‘lishi kerak. Maxfiy profilni mehmon yoki boshqa hisobdan ko‘rganda faqat username va suhbat so‘rovi imkoniyati qoladi.

Avtomatik testlar Supabase HTTP javoblarini mock qiladi: haqiqiy loyiha kalitlari talab qilinmaydi. Dashboard sozlamalari va haqiqiy production upload alohida tekshiriladi.

Upload rad etilsa Render logida `Avatar storage unavailable: reason=… status=…` yozuvi chiqadi. `not_configured`/`invalid_configuration` — server sozlamalari, `invalid_credentials`/`credentials_rejected` — server kaliti, `bucket_missing`/`bucket_private` — bucket, `upload_rejected` — faylni qabul qilishdagi HTTP xatosi, `network_error` — tarmoq, `image_conversion_failed` — rasmni o‘girish muammosi. Javob va loglarda maxfiy kalit yoki Supabase xatosining to‘liq matni berilmaydi.

Profil oynasi ushbu server kodlarini foydalanuvchiga tushunarli xabarga aylantiradi: sozlama/kirish/saqlash joyi muammosida administratorga murojaat qilish, tarmoq uzilishida qayta urinish, rasmni qayta ishlash muammosida boshqa faylni tanlash tavsiya etiladi. Eski server yoki noma’lum kod uchun umumiy xabar saqlanadi; ilova taxminiy sababni aniq sabab sifatida ko‘rsatmaydi.
