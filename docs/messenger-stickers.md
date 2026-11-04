# Wordless everyday stickers

The picker offers nine wordless poses in a three-column grid: hello, okay/thumbs
up, laughter, surprise, studying, eating, a phone call, sleeping and congratulations.
Goodbye, palms-together thanks, sadness, apology, hearts, crossed arms and deadlines
are not selectable. Regular sticker art and picker tiles have no visible captions.
Localized accessible names and hover titles remain. A separate “Bugun dars qilgan
vaqtim” card above the grid restores the original total of ten selectable actions.
It previews today's Timer total, flushes workspace changes before sharing, and
saves an authoritative server snapshot. Its value does not change with later
study sessions. Sharing this result requires a connection; ordinary stickers can
use the account-scoped device outbox while offline.

`anordesk-everyday.webp` is a transparent sprite atlas generated from the existing
AnorDesk character. `anordesk-replies.webp` supplies five additional distinct poses
in a transparent three-column, two-row atlas. Source cells are stable even when a pose is retired; picker
order is independent of atlas position. The original legacy atlas and all its
message IDs remain intact. The new atlas is encoded as WebP for delivery, without
editing its approved character artwork during format conversion.

Migrations `messaging.0007_everyday_stickers` and `messaging.0008_conversation_stickers`
extend the message choices and database content constraint. All thirteen legacy
IDs, nine everyday IDs and five additional conversation IDs remain valid for
saved history and device outboxes. Only the nine approved poses appear in
`stickerIds`; `allStickerIds` validates all 27 IDs, including older pending data.
Deleting a picker option must not silently discard a queued message or change a
saved pose's coordinates. Unknown future artwork falls back without crashing chat.

New clients advertise `everyday-v2` in `X-Messenger-Sticker-Set` for HTTP and the
first authenticated WebSocket frame. The server sends canonical sticker IDs to
those clients. Clients advertising `everyday-v1` retain the nine original everyday
IDs and receive emoji equivalents for the five added poses. Unversioned older
clients receive a meaningful emoji for all fourteen newer IDs in a normal text
message instead of artwork that their renderer cannot handle. Projection
never mutates saved rows or shared broadcasts. It covers action responses,
history, inbox previews, pinned messages and live events. Ownership, deletion,
rate limits and duplicate-send protection remain enforced before projection.

If a reachable server advertises an older sticker list, the picker disables the
new poses until the connection refreshes. No new paid service or asset endpoint
is needed. Render's existing build command runs the migration before starting.

Validation: 372 PostgreSQL/Redis backend tests and frontend checks. Real local
ASGI browser flows cover sends, history reload, 1440/390/320px layouts, accessible
names, wordless tiles, the restored 75-minute study card and IndexedDB offline
replay. Tests exercise v2, v1 and legacy HTTP/WebSocket recipients, canonical
storage, idempotent retries, all fourteen newer IDs and unknown-ID rejection.
