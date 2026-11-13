# Intermittent Ruddy failures — 12 November 2026

## Confirmed incident cause

The owner supplied Render runtime lines for all four saved failures. Gemini
returned HTTP 503 at 13:13:57, 13:23:54, 17:25:15 and 17:26:53 UTC on 12 November
2026. Corresponding request durations were 2489, 8200, 1798 and 2049 ms. This
confirms upstream service rejections for these incidents, rather than a learner
quota rejection or a client timeout. It does not establish Google's internal
reason for the 503s or guarantee that subsequent generations will succeed.

The old server stopped after the first provider rejection. It stored these four
failures as `ruby_unavailable`, which obscured the upstream status in the UI.
The deployed fix retries an explicit transient provider rejection once within a
bounded budget, without taking another learner quota reservation.

`/healthz/` returned HTTP 200, and the owner's deployed metadata check returned
`ok`, confirming key/model metadata access at that time. Metadata access does not
validate generation quota. No authenticated Render/owner session or production
key is attached to the agent environment; the incident attribution comes from
the owner's runtime evidence, not direct private account access.

Changes:

- One server-side retry for an explicit Gemini 500/502/503, only if at least five
  seconds remain in a 30-second retry scheduling budget; normally 300 ms between
  attempts. Short Retry-After delays are honored; longer/unknown cooldowns are not
  retried automatically.
  Daily/minute reservation happens once per submitted user request, not once per
  internal provider attempt. The retry can cause a second provider call.
- No automatic replay on a timeout/lost connection, 429, configuration rejection,
  blocked content or malformed answer. The existing client reads persisted state
  after an ambiguous response; it does not automatically resend generation.
- Distinct persisted codes for provider rejection, connection failure, configuration
  errors and expired pending requests. Existing drafts/limits/ownership remain.
- Owner system page shows current FAILED-turn counts by code updated in the last
  24 hours. No prompts, note content, emails, credentials or provider bodies appear.
- An owner-only CSRF-protected metadata probe checks the configured Gemini model.
  It does not generate an answer or consume a learner AI request. Metadata access
  does not prove that generation quota is available or that prompts will succeed.

After deploying the backend, open `/api/auth/owner-console/system/` as owner and
press **RuddyAI ulanishini tekshirish**, or run on Render:

```sh
python manage.py check_ruddy_runtime
```

`ai_credentials`: fix project/API key permissions in Render `GEMINI_API_KEY`.
`ai_model`: set `GEMINI_MODEL` to an available model in that Google project.
`ai_quota`: inspect AI Studio quota/billing; do not bypass learner limits.
`ai_provider`/`ai_timeout`/`ai_network`: correlate actual Render logs with the event.
`ok`: metadata works; use the saved failure breakdown and event-time logs to
investigate generation, database or interrupted pending requests.

Keep keys in Render Environment. Never paste them into chat or the repository.
Render Free sleep can delay the first request; an always-on tier addresses cold
starts, but does not fix provider quotas or prove this particular incident's cause.

Validation: backend tests exercise transient recovery, bounded attempts, single
quota charge, timeout/no-replay, user isolation, stale-request preservation,
diagnostic redaction/authorization/CSRF and backup-action isolation. Gemini responses
are mocked in tests; actual production generation has not been verified.

Local validation passed: 54 targeted Django tests, frontend Ruddy/i18n scripts,
production build and lint (one pre-existing Answer.tsx lint warning).

## Production evidence received

The owner's Render output confirms commit `8beb53c` built, migrated without pending
migrations and started successfully on Daphne. Its `Not Found: /` warning is an
unmapped root request, not an AI error. The owner then confirmed live metadata
probe `ok` and four FAILED turns with the old generic `ruby_unavailable` code in
the last 24 hours. The subsequently supplied event-time runtime lines establish Gemini HTTP 503 as
the cause of all four recorded incidents; see the confirmed incident summary.

The first full CI run found one old release-test expectation that counted provider
calls as user requests. It now verifies two provider attempts for one transiently
failing submission, one attempt for a later successful submission, two user quota
charges total, and no additional call when replaying the completed request.
