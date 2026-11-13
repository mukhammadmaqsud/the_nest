# Sign-in stays available when restoring an old session fails

The reported trigger was opening anordesk.uz and pressing Start or Sign in. No
login form appeared, and Retry returned to the session restoration error.

The confirmed frontend defect was `SessionGate` covering `/auth` with a full-screen
restore/error gate. Even the independent Google sign-in link could not render.
The retry action did call initialize, but hid every alternative during retries.
Repeated attempts could also happen before a server's Retry-After elapsed.

Public production probes during diagnosis returned health 200, CSRF 200, Google
configuration 200 and cookie-free refresh 401. A fresh Chromium session reached
sign-in normally. The reporter's private refresh-cookie failure status is not
available in this environment; these probes do not establish its runtime cause.
No production cookies, accounts or device slots were reset.

The fix lets `/auth` render its sign-in choices during restore and after restore
failure. Recovery status and Retry remain inline; retry shows its pending state
and does not disable the Google link. The private-route error screen also offers
a Sign in action. Paused teacher access, role guards and device checks remain.
The successful restore still opens the existing account; missing/expired cookies
return to ordinary sign-in. A valid account is never fabricated from an error.

Authentication bootstrap now preserves Retry-After on CSRF failures. Restoration
stops immediate retries on 4xx or an explicit retry delay, keeps a bounded cooldown,
and shows a countdown on the sign-in screen. Existing bounded retries for network
and server errors without Retry-After remain. Manual retries preserve their
explanation until success/expiry, so they visibly progress instead of becoming a
full-screen loading loop. Cookies, password/Google checks and CSRF stay enforced.

Validation:

- All 34 frontend scripts, production build and lint passed. The existing unrelated
  Ruddy Answer immutability warning remains.
- Auth tests cover shared startup/retry, 403 without blind repetition, Retry-After,
  expired cookies, logout/account races and the preserved teacher pause gate.
- Automated production-bundle tests at 390 and 1440 px cover a pending restore,
  repeated 503, manual retry progress, 401, rate-limit countdown, successful account
  recovery and usable Google navigation. Synthetic API responses only; no production
  private account is touched.
- Actual local Django/PostgreSQL/Redis tests confirm password sign-in after a failed
  restore and the same account reopening with its real HttpOnly refresh cookie.

Browser evidence is in `/workspace/design-review/login-recovery-nov13/`.
