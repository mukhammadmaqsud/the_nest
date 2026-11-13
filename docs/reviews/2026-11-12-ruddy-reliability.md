# Intermittent Ruddy failures — 12 November 2026

The screenshot says `ruby.unavailable` and retains the submitted question with
8/10 requests left. That does not identify a provider outage: this message was
shared by explicit Gemini HTTP errors, network failures, database quota storage
failures and expired pending turns. Reports that some users succeed concurrently
make a permanently missing global key less likely, but do not establish the cause.

Observed remotely: `/healthz/` returned HTTP 200. This is a liveness probe, not a
Gemini/database/generation test. No Render connector, authenticated shared desktop,
production secret or owner session is attached to this environment. Permission to
inspect Render was granted; authenticated runtime evidence remains unavailable.
Do not treat these changes as proof of the production root cause.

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
the last 24 hours. These establish real incidents and current key/model access,
not the incidents' exact cause. Old provider/transport/stale-pending failures share
that generic code. Event-time Render runtime lines or a newly classified failure
are still needed to establish a production root cause.

The first full CI run found one old release-test expectation that counted provider
calls as user requests. It now verifies two provider attempts for one transiently
failing submission, one attempt for a later successful submission, two user quota
charges total, and no additional call when replaying the completed request.
