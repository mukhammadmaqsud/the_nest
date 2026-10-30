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
No personal provider keys, automatic paid retries or Messenger context are introduced.
NorPad context is limited to a page explicitly selected by the learner (see below).

Verify mode injection, cross-mode follow-ups, quiz context, old request replay,
Markdown safety/export, authentication and quotas, plus compact mobile layouts.
Provider fixtures verify integration; model wording and grading still require
evaluation with real learning material.

## NorPad page assistance

The compact RuddyAI action in the NorPad header flushes the current editor and
opens `/app/ruddy?note=…`. It attaches the page without spending a request or
erasing an existing AI draft. The composer also offers a local, searchable page
picker in the shared settings panel. Summary, organised notes and a three-question
practice round fill an editable prompt; generation starts only on Send.

Each send snapshots the selected device-local page, including unsynced changes,
as `{id,title,text,truncated}`. Only that page's plain text goes to Gemini. The
title is bounded to 200 characters and text to 12,000; longer pages show an explicit
partial-source notice. Code indentation, tables and folded content remain readable.
The server never fetches a workspace using a supplied page ID. Material is user
reference data, not a system role or permission to read or modify other pages.

Migration `0026_ruddy_note_context` adds a nullable JSON field to existing study
turns. The exact submitted snapshot is saved in the owned AI conversation and is
part of request-ID validation, failed-request recovery and private data backups.
History retains reference material within the existing 18,000-character budget.
Existing clients and source-free conversations retain their request and response
format. Config exposes `maxNoteContext`; the new composer waits for this capability
before sending an attachment during a staged frontend/backend deployment.

The source chip on a saved question expands the original snapshot, with a link
to the current page when it still exists. Detaching stops adding fresh snapshots;
it does not erase prior conversation context. Privacy copy explains this and the
provider's terms. Account changes clear attachments, drafts and export links.

After review, **Add to page** appends formatted output to the latest local
document, preserving its existing nodes, title, notebook, code, colors and folded
sections. Repeated clicks in the session do not append again. A deleted or unknown
source document is never recreated or replaced. The separate new-page action
retains Markdown formatting and uses the source notebook when available. There
are no automatic page edits or extra quota pools: the existing 10 requests per
account per day, minute cap and service-wide quota apply.

Validation includes backend provider fixtures, request-ID changes, isolation,
quota use and backup/restore, plus browser flows on desktop, Android UA and 320px.
Provider fixtures establish integration; no private production account or live
Gemini key is available in the development environment.

## Suhbatlarni mahkamlash

Tarix menyusidagi Mahkamlash / Mahkamlashni bekor qilish faqat shu hisobning suhbatiga `PATCH {pinned: boolean}` yuboradi. `RubyConversation.pinned_at` nullable maydon (`0017_ruby_conversation_pin` migratsiyasi), API’da `pinnedAt` sifatida qaytadi. Mahkamlash idempotent va xabar sanasini o‘zgartirmaydi; model chaqiruvi yoki quota ishlatmaydi.

Tarix javobining mavjud `items` va `next` maydonlari eski mijozlar uchun xronologik qoladi. Qo‘shimcha `pinned` massivida faqat shu hisobning mahkamlangan suhbatlari bor. Yangi mijoz uni joriy sahifa bilan ID orqali takrorsiz birlashtirib, mahkamlanganlarni yuqorida vaqt bo‘yicha ko‘rsatadi. Shu sabab birinchi 30 talikka kirmagan eski pin ham topiladi. Suhbat tanlash, draftlar va hisob almashish himoyasi saqlanadi.
