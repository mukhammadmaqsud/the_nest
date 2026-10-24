# Browser sessions and account access

An account has two server-enforced browser slots. A partial unique index on
`(user, slot)` and a slot check constraint supplement the user-row lock used by
password login, Google login and refresh. A server-generated HttpOnly browser
cookie recognises repeat logins. Its HMAC is stored; its raw value is never
returned by the device-list API. Browser names are display metadata, not proof
of identity or authorization.

Access and refresh tokens carry a signed device-session UUID. Every protected
HTTP request checks that the session is still registered. Messenger checks it
on authentication, on incoming operations and before sending events. Revocation
also publishes a device-specific close event to disconnect existing sockets.
Logout revokes the browser session as well as blacklisting its refresh token.
Revoked UUIDs are never reactivated by a later login.

The first registered browser manages the account when no primary is selected.
A managing browser may explicitly designate one connected browser as primary.
Only that primary may subsequently transfer the designation or remove other
devices. Another device can never remove the primary, regardless of inactivity.
The primary can voluntarily sign out; this ends its own registration.

Without a protected primary, a secondary browser can manage an older inactive
browser only after its own registration is at least 30 days old and the older
browser has made no authenticated requests for more than 30 days. The server,
not a client clock or a UI flag, evaluates those timestamps. Activity writes are
batched over five minutes; inactivity takeover includes a five-minute grace so
a recent unrecorded request cannot cause early removal. Historical browser
ages before this feature was introduced cannot be reconstructed.

Legacy refresh cookies upgrade to a registered slot. Legacy access tokens without
a device claim require refresh; browser clients already retry via the HttpOnly
refresh cookie. No schema changes to existing notes, courses or messages occur.
The migration must run before this backend is started. Existing cookies remain
usable, subject to the two-slot limit.

Normal profile, chat, note and course page URLs contain no authentication token.
Private APIs still require an authenticated session and object-level access;
Messenger rejects query-string authentication and validates WebSocket origins.
Copying a page URL does not copy cookies or the in-memory access token.

This limits registered browser sessions, not physical hardware. Deliberately
copying all bearer credentials cannot be prevented by browser labels or a device
counter; this feature is not DRM. A lost primary remains protected as requested
and cannot be removed by an inactive-device takeover. Users should choose a
primary they can continue to access.
