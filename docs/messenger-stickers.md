# Wordless everyday stickers

The picker offers only the four approved poses: hello, okay/thumbs up, laughter
and surprise, in a compact two-column grid. Goodbye, palms-together thanks,
sadness, apology, hearts, crossed arms, deadlines and work/study poses are not
selectable. Regular sticker art and picker tiles have no visible captions.
Localized accessible names and hover titles remain. The separate focus-result
card is no longer offered inside the sticker picker; existing cards still render.

`anordesk-everyday.webp` is a transparent sprite atlas generated from the existing
AnorDesk character. Source cells are stable even when a pose is retired; picker
order is independent of atlas position. The original legacy atlas and all its
message IDs remain intact. The new atlas is encoded as WebP for delivery, without
editing its approved character artwork during format conversion.

Migration `messaging.0007_everyday_stickers` extends the message choices and
database content constraint. All thirteen legacy IDs and the nine generated
everyday IDs remain valid for saved history and device outboxes. Only the four
approved IDs appear in `stickerIds`; `allStickerIds` validates older pending data.
Deleting a picker option must not silently discard a queued message or change a
saved pose's coordinates. Unknown future artwork falls back without crashing chat.

New clients advertise `everyday-v1` in `X-Messenger-Sticker-Set` for HTTP and the
first authenticated WebSocket frame. The server sends canonical sticker IDs to
those clients. Older clients receive a meaningful emoji in a normal text message
instead of an unknown sticker ID that their renderer cannot handle. Projection
never mutates saved rows or shared broadcasts. It covers action responses,
history, inbox previews, pinned messages and live events. Ownership, deletion,
rate limits and duplicate-send protection remain enforced before projection.

If a reachable server advertises an older sticker list, the picker disables the
new poses until the connection refreshes. No new paid service or asset endpoint
is needed. Render's existing build command runs the migration before starting.

Validation: 371 PostgreSQL/Redis backend tests, frontend checks, and real local
ASGI browser flows for sends, history reload, 1440/390/320px layouts, accessibility
names, wordless tiles and IndexedDB offline replay. Tests exercise modern and
legacy HTTP/WebSocket recipients simultaneously, canonical storage, idempotent
retries, all nine supported everyday IDs and unknown-ID rejection.
