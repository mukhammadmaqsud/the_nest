# Messenger delivery and device storage

The database is the delivery authority. Redis/WebSocket supplies live notifications; a broker outage no longer disables sending, opening, read receipts, contact requests, edits or deletion.

## Transport and permissions

- `GET /api/messenger/inbox/?before=<JSON cursor>`
- `GET /api/messenger/conversations/<id>/history/?before=<message id>`
- `POST /api/messenger/action/` with `action` and the existing action payload. Allowed actions: `open`, `send`, `edit`, `deleteMessage`, `deleteConversation`, `clearHistory`, `chatPreferences`, `contactRequest`, `contactRespond`, `pin`, `read`. Ambiguous legacy `delete` is not exposed.

Every endpoint uses the existing account authentication, Google/device/revocation policy and service membership/profile/block/private-request checks. POST requires CSRF. Action limits are shared with WebSocket through `messaging/limits.py`: 180 actions/minute/account, send 60, open 30, contact request 10, other actions 120. The default atomic limiter has its existing bounded process-local protection during Redis failures; this is not a claim of a cross-process quota during an outage. HTTP reads share 60/minute/account. All HTTP responses are `private, no-store`.

Actions commit before best-effort live publication, bounded to 750ms total. A publication error never changes a committed send into a failed operation. Message UUID uniqueness (`conversation`, `sender`, `clientId`) and the conversation row lock make retries safe across transports and concurrent tabs. A changed payload for the same UUID is rejected.

Initial inbox reads start independently of the socket. Healthy live reads still use WebSocket; transport/server failure or a five-second read timeout can fall back to HTTP, without bypassing permission/rate errors. Mutations use HTTP immediately and do not wait for a 45-second socket handshake.

While Messenger is visible, a disconnected client checks the inbox approximately every 10–11 seconds. Healthy live connections need only one reconciliation per minute, to cover missed broadcasts. Active history is fetched only if its conversation version changed, is absent from the inbox page, or has no loaded messages. Failed refreshes back off up to one minute and retain previous data. No hidden-tab polling. Healthy WebSocket notifications remain immediate. Other modules do not poll for notifications during broker failure.

## Device storage and outbox

IndexedDB `anordesk-messenger-v1` stores only account-scoped message snapshots and pending message payloads, never credentials/API keys. Snapshots retain the first 30 inbox conversations and up to 40 loaded messages per conversation. Both snapshots and queued messages have a seven-day retention window. Older server history still uses pagination; device storage is not a complete backup.

A send first writes its UUID and payload to IndexedDB. The UI shows **Navbatda** until the server acknowledges it or a server snapshot/live event confirms it. Online, focus and authenticated-session restoration trigger sequential delivery with bounded backoff. Rate rejection waits a minute. Privacy/block/missing-thread/conflict errors stop automatic retry and are shown for explicit action. Offline queued messages survive reload and are sent when the app is open and the account is authenticated again. The browser can evict storage, and a killed/closed app is not an always-running delivery service.

If storage is unavailable, online sending can still use the server directly. Offline sending preserves the draft and reports that it could not be saved. The queue is capped at 100 messages per account, and expired entries are removed when appending. Logout/account changes purge the previous account's snapshot/outbox and late responses are ignored. Offline local identity never grants server access.

Fresh server pages reconcile missed edits/deletions while preserving newer live revisions and deletion tombstones. This device cache is explicit application storage; service-worker API-response caching remains disabled.

## Deployment and evidence

The existing Render start command and Redis configuration are retained. Set the actual Render health-check path to `/healthz/`; do not use the throttled CSRF route. This release does not establish that the provider's Redis quota/credentials or the dashboard health setting have been repaired. The private runtime diagnostic still identifies those separately.

Tests: `messaging.test_delivery`, the HTTP/live/concurrent-retry/device-revocation case in `messaging.test_realtime`, snapshot/privacy tests, `tests/messenger.mjs`. Chromium checks used the actual app and IndexedDB with synthetic API fixtures: broker failure, online send, offline queue/reload/reconnect, lost HTTP response, consecutive sends and 1440/1024/768/390 layouts. These are not a live production account-send verification.
