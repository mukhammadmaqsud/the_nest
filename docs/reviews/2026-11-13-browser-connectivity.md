# Browser capability failures before authentication requests

The reported Gemini browser loaded the current frontend assets with HTTP 200 but
showed session/configuration errors without any auth fetch/XHR or console error.
An ordinary and an incognito browser worked for the reporter.

The production bundle reproduced that exact visible failure with zero auth
requests in two controlled scenarios: `navigator.onLine` reported false while
HTTP was available, and `AbortSignal.timeout` was unavailable. Both failed inside
the generic request wrapper before fetch. This establishes real frontend defects;
it does not identify which capability the inaccessible Gemini browser reported.

Changes:

- Real fetch results determine availability. A browser's offline hint no longer
  blocks API calls, Messenger operations, progress sync or update checks.
- Missing AbortSignal.timeout/any use AbortController with the same bounded
  deadlines and caller cancellation. Fallback deadlines include response bodies;
  timers and abort listeners are released. No mutation is replayed on timeout.
- A policy-denied optional Web Lock can fall back before refresh begins. Once
  rotation begins it cannot be replayed; account-generation guards and ordinary
  two-tab serialization remain enforced.
- Unavailable browser storage no longer aborts language initialization or old-key
  migration before login mounts. Uzbek defaults apply; private data is not cleared.
- Cached offline tools open immediately and perform one background cookie probe.
  An actual connection failure retains local-only access; successful server
  verification restores authenticated access even when onLine remains false.
- /auth/ and installed shortcuts reach the same sign-in recovery. Anonymous deep
  links do not remain behind a session-error screen. Teacher pause/role gates and
  normal browser landing behavior remain.
- Messenger HTTP success is usable even with a failed socket and false offline
  hint. Actual HTTP failures clear that readiness; pending device messages retain
  the same clientId across bounded retries. Successful recovery removes the queue
  row and renders one message. UI offline labels follow transport evidence.

Validation:

- 35 frontend scripts, TypeScript/production build and lint. The unrelated existing
  Ruddy Answer immutability lint warning remains.
- New browser-connectivity regression covers false offline hints, missing timeout
  and signal-combination APIs, caller cancellation, stalled response bodies,
  denied optional locks/storage and protection against refresh replay.
- Existing suites cover actual network failures, local-only authorization,
  revocation, account/logout races, shared-tab refresh and installed entry routes.
- Chromium production-bundle tests at 390/1440 px cover login and registration,
  trailing slash, denied storage/locks, combined restrictions and installed start.
  Cached NorPad/Timer are checked during real rejected fetches and reconnection.
- Real IndexedDB plus synthetic API tests cover Messenger history, false offline
  labels, a failed queued send and subsequent recovery with one stable clientId.

Artifacts: `/workspace/design-review/browser-connectivity-nov13/`. Browser API
fixtures use synthetic accounts only; these tests do not log in to the reporter's
private Google account, send production messages or invoke Gemini generation.
