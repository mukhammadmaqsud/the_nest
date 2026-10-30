# Device workspace and stable page order

The offline app opens Home, NorPad, Timer and cached Messenger locally. Home shows
device-saved notes and study statistics without mounting network-only course
requests or an AI quick action. Module paths accept a trailing slash. Sections
that need the server show a relevant connection explanation; AI is mentioned only
on the AI route.

Local reopening requires the last online-verified student's unexpired identity
and their account-scoped workspace base. It never creates an access token or
server permission. If the browser reports online but session restore fails with
a network error, a verified cached identity can open the local workspace after
the first failure, without three successive timeouts. A server 401 or device-limit
rejection still revokes local reopening. Fresh online verification is required
before the existing outbox sync and conflict-preserving merge resume.

Saved shell/assets must have been prepared by an earlier online visit. Offline
notes and Timer changes survive reloads in the same account cache. Existing
concurrent edits remain recoverable copies rather than overwriting either device.
This does not add offline login, AI generation, course downloads or server trash
mutations. Trash explains that it needs a server connection and disables mutations;
the workspace flush error is generic, without unrelated RuddyAI or Messenger copy.

Page order uses the immutable creation timestamp, with ID as a deterministic tie
break, in the library, Home and the AI page picker. Opening, editing, changing
colors, saving an AI answer into an existing page and remote array order do not
move a page to the top. Home's section is labelled **Your pages** rather than
promising a recent-edit sort. The fallback selection after deleting a page uses
the same order.

Tests cover network-error fallback without fabricated auth, offline revocation,
account-scoped outbox reload/reconnection and stable order under edits/merge order.
Production-build browser checks use a real service-worker cache with the browser
network disabled, including Home, note edits/reload, Timer, trash copy and online
reconnection. Synthetic API identities are used; no real account data is inspected.
