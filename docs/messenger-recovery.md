# Messenger read recovery

The inbox and existing history can be read independently of the live WebSocket/Redis transport. Both routes require the existing account authentication and use the same membership, profile visibility, local deletion, cleared-history and cursor checks as socket reads:

- `GET /api/messenger/inbox/?before=<JSON cursor>`
- `GET /api/messenger/conversations/<id>/history/?before=<message id>`

Responses use `Cache-Control: private, no-store`. Inbox and history share a 60/minute account read quota. They do not create conversations, write messages, publish events or send read receipts. This adds no browser persistence for chat data.

The client loads the initial inbox without waiting for a live socket. Connected reads keep using WebSocket; a transport/server failure or five-second read timeout can use the authenticated HTTP snapshot instead. Permission and rate-limit errors are not bypassed. Opening an already listed chat and paging older history can use that path too. Focus/online recovery refreshes at most once per 15 seconds, without a polling loop. Successful first-page refreshes replace the old snapshots while retaining newer live events and deletion tombstones; failed refreshes retain the previous data. Logout/account changes reject late responses.

Sending, editing, deleting, contact requests and live delivery still require the existing authenticated socket. A connection error remains visible and those actions are disabled while disconnected. This is read recovery, not a replacement Redis broker or offline messaging implementation.

Verification: `messaging.test_snapshots`, `tests/messenger.mjs`, existing messaging integration tests, client account-switch tests, and browser QA with a failed live transport, synthetic read snapshots, retry failures, deleted-content reconciliation and desktop/mobile layouts.
