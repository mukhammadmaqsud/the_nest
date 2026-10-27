# RuddyAI

Keep AnorDesk's existing warm theme and compact mobile composer. Use a small,
rounded geometric cube consistently in navigation, the header and answers. The
four modes, in order, are Umumiy, Mentor, Reja and Mashq. Select them from the
unframed text picker in the composer's lower left. The neutral composer has a
soft 24px radius and a circular send action; the menu uses compact neutral rows,
short descriptions and a small selected checkmark. The anchored menu supports
keyboard navigation and closes with outside click, Escape or one mobile Back step. The empty composer stays
under 100px tall; the menu scrolls within the available viewport on short screens.

The conversation sidebar starts closed on both desktop and mobile and opens from
the history button in the header. Saved conversations remain available there.

The browser sends a mode identifier; the server selects its own role from
`backend/core/ruddy_prompts.py`. Umumiy is conversational, Mentor teaches with
tables, lists and callouts, Reja produces actionable schedules, and Mashq runs
short interactive rounds followed by an evidence-based weakness report.

Answers keep the existing saved JSON envelope, with Markdown inside bodies.
Render Markdown without raw HTML or remote images, constrain tables on small
screens, and preserve formatting when copying an answer to NorPad. Keep smooth
answer reveal and reduced-motion support.

Existing conversations, request IDs and quota counters remain valid. Legacy
explain/summary modes map to Mentor; old URLs redirect or alias to RuddyAI.
Internal `ruby` model, settings and storage names remain compatibility identifiers.
No provider keys, automatic paid retries, private notes or chats are introduced.

Verify mode injection, cross-mode follow-ups, quiz context, old request replay,
Markdown safety/export, authentication and quotas, plus compact mobile layouts.
Provider fixtures verify integration; model wording and grading still require
evaluation with real learning material.

## Suhbatlarni mahkamlash

Tarix menyusidagi Mahkamlash / Mahkamlashni bekor qilish faqat shu hisobning suhbatiga `PATCH {pinned: boolean}` yuboradi. `RubyConversation.pinned_at` nullable maydon (`0017_ruby_conversation_pin` migratsiyasi), API’da `pinnedAt` sifatida qaytadi. Mahkamlash idempotent va xabar sanasini o‘zgartirmaydi; model chaqiruvi yoki quota ishlatmaydi.

Tarix javobining mavjud `items` va `next` maydonlari eski mijozlar uchun xronologik qoladi. Qo‘shimcha `pinned` massivida faqat shu hisobning mahkamlangan suhbatlari bor. Yangi mijoz uni joriy sahifa bilan ID orqali takrorsiz birlashtirib, mahkamlanganlarni yuqorida vaqt bo‘yicha ko‘rsatadi. Shu sabab birinchi 30 talikka kirmagan eski pin ham topiladi. Suhbat tanlash, draftlar va hisob almashish himoyasi saqlanadi.
