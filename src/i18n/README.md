# Interfeys tili

Standart til — o‘zbekcha. `uz.json` va `en.json` bir xil kalitlarga ega.
Komponentlarda matnni `t('Save my profile')`, parametrli matnni esa
`t('minutes', { count: 15 })` bilan ko‘rsating. Sana va sonlar uchun
`formatDate` va `formatNumber` ishlating. Foydalanuvchi yozgan matnlar,
API maydon nomlari, rollar va URL yo‘llari tarjima qilinmaydi.

Kelajakdagi til tanlash tugmasi `setLanguage('en')` yoki `setLanguage('uz')`
funksiyasini chaqirishi mumkin. Tanlov shu brauzerda saqlanadi va sahifa
yangilanadi. Yangi matn qo‘shilganda ikkala lug‘atni ham yangilang.
`node tests/i18n.mjs` kalitlar va parametrlarning mosligini tekshiradi.
