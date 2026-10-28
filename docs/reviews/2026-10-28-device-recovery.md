# Recovery from two inaccessible device slots

The owner reported losing access from both previous devices after reinstalling the app. Existing device registrations survive uninstall/cookie deletion, so fresh sign-in correctly reached the two-slot limit but offered no usable recovery path. The previous cookie identifier also used `DJANGO_SECRET_KEY` as its HMAC key: a signing-key rotation could invalidate both JWTs and browser recognition while keeping their slots occupied. A user agent or IP address cannot safely identify a lost browser.

## Implementation

- Browser identifiers now use a domain-separated SHA-256 digest of the existing 256-bit random HttpOnly cookie. Current/explicit fallback-key legacy HMACs remain recognised and migrate lazily during successful sign-in/refresh. The browser identifier alone still cannot authenticate a request.
- Only a fully verified Google callback that hits `device_limit` creates a ten-minute HttpOnly, Secure-in-production recovery cookie. It grants no access/refresh token and does not add a third slot. The callback preserves installed-app context and clears stale refresh cookies that could restore a different account.
- The pending page shows the verified account email and previous two connections. The owner explicitly chooses to end both, including any primary device. Ordinary connected-device management still cannot remove someone else's primary device; existing policy tests are unchanged. Settings explain the owner-recovery exception.
- Confirmation requires CSRF and the bounded authentication throttle. It rechecks the Google identity/account and the exact two immutable device IDs under the same user-row lock as normal enrollment. It revokes the old sessions and enrolls a new Google session atomically. Those old IDs are never reactivated, so the signed snapshot cannot be replayed to remove a new session. A concurrent confirmation or changed device list fails without disconnecting the winner/new devices. No new table or data migration is needed.
- Revocation uses existing per-device HTTP/refresh/WebSocket checks and notifications. Notes, notebooks, conversations and other account data are untouched. No live account was reset by a developer script; the signed-in owner must confirm recovery.
- The frontend uses the existing auth-store revision guards. Missing/expired/tampered/stale proofs cannot create a session. Cancel clears the local pending cookie and returns to the private login flow. No proof or token is placed in a URL.

## Verification

- Build, lint and all 28 frontend test files; expanded auth-session coverage for recovery success/failure.
- All 236 backend tests with PostgreSQL 17 and Redis 7.4, including Google verification, CSRF, explicit consent, expiry/tampering, replay, account scoping, profile/identity removal, rollback, rate limits, secure cookies, simultaneous confirmation, stable browser hashes and legacy migration. Existing primary-device protection and two-slot concurrency checks pass.
- Production-build browser checks at 390 and 1440px: review before mutation, confirmation into the workspace, expired/stale proof rejection, cancellation back to app login, no horizontal overflow or page errors. All account requests in these browser checks are fixtures.
- Browser scripts/screenshots are in `/workspace/design-review/device-recovery-oct28/`. Live ownership verification requires the actual owner's Google interaction; no Google credentials were requested or used.

## Owner flow

Open `/auth`, continue with the affected Google account, review the two old connections, and select “Eski ulanishlarni uzib kirish”. Then sign in from the second device normally. This is account recovery, not an increase to the two-device limit.
