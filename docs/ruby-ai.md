# RuddyAI

RuddyAI is a Gemini-backed learning workflow, not a separately trained model. Its server-owned instructions define a concise, patient voice and four modes: Umumiy for everyday help; Mentor for deep learning with tables, lists, bold concepts and callouts; Reja for schedules; Mashq for iterative questions and a final weakness report. Responses retain a JSON envelope with Markdown bodies. See [ruddy-ai.md](ruddy-ai.md) for mode behavior and compatibility. No model output executes platform actions.

Students open `/app/ruddy` through the desktop navigation or mobile Menu. The former `/ai-mentor` URL redirects there. Questions and answers are automatically saved in RuddyAI conversations, independently of NorPad. The scoped history panel supports reopening, continuing, renaming and removing conversations. Mobile Back/Escape closes the panel or confirmation one step at a time. Copy and an optional NorPad export remain secondary answer actions; exporting is not required to retain a conversation.

New answers reveal their already validated text in word-sized chunks with brief punctuation pauses. Timing scales with length (about 130 characters/second before pauses, capped at 45 seconds), so substantial notes no longer appear in 2.4 seconds. A Show full answer control skips the animation. Reduced-motion preferences display the complete answer immediately. Reopened answers appear in full. This is a presentation effect after generation, not provider token streaming. Growing answers follow the scroll only while the learner stays near the bottom.

Shared server instructions give greeting-only turns and self-introductions priority over every mode's full lesson/plan/quiz template. A greeting gets at most two sentences; identity gets one or two accurate sentences; a capabilities question gets at most four short bullets. A greeting followed by a substantive task still answers the task. NorPad note requests produce the ready-to-save note with meaningful sections, key terms and examples as appropriate; source facts and code semantics are preserved, comparison tables are used only when helpful, and no unsolicited quiz is added. This updates instructions and examples, not model weights. Real Gemini evaluations are still needed to assess adherence and teaching quality.

Starter suggestions have six different topics per mode, covering several subjects. Each mode exhausts its six suggestions before repeating one. Opening RuddyAI, starting a new conversation or choosing Shuffle rotates them; there is no timer and shuffling never overwrites a draft. Only recent public suggestion IDs are stored in browser session storage, separately per account and language. Suggestions make no provider requests. Server instructions ask for context-appropriate examples and varied presentation while retaining correct facts. An identical comprehension question already present in the submitted conversation history is omitted without another model call, except in Mashq where a hint can repeat the pending question. This reduces repetition; it does not guarantee that a generative model never repeats wording.

## Connect Gemini

1. Create a separate Gemini API key in [Google AI Studio](https://aistudio.google.com/api-keys). Google OAuth Client ID/secret cannot be used as this key. For a free start, use a project without paid billing enabled. Check the project's actual free quota, supported region and applicable audience requirements in [Gemini terms](https://ai.google.dev/gemini-api/terms).
2. Add `GEMINI_API_KEY` to the Render backend environment and set `RUBY_AI_ENABLED=1`. The default model is `GEMINI_MODEL=gemini-3.5-flash-lite`, configurable on the server. Do not add the key to chat, Git or any `VITE_*` variable.
3. Deploy the backend with `python manage.py migrate`; the existing Render build command already runs this. Migration `0015_ruby_conversations` adds the conversation and turn tables without changing Workspace or existing notes. Authenticated `GET /api/ruddy/config/` should report `enabled: true`. The RuddyAI page has a connection-check button so an existing draft can be kept while setup changes.
4. Test all four modes with non-sensitive sample material and review the actual Uzbek teaching quality. Integration tests mock Google responses; they do not establish the quality, latency or availability of a live Gemini model.

Without a key and the explicit enable switch, no provider call is made; the interface clearly says RuddyAI is not connected. Invalid model names also disable calls. There is no local mock-answer fallback in the product and no automatic switch to another provider or model.

## Data and limits

The API requires an active authenticated account and CSRF for mutations. New study requests contain bounded prompt, mode, language, conversation UUID and request UUID. The server loads context only from that user's selected conversation: recent complete turns across all modes, with a bounded excerpt of the opening topic when space permits, at most 18,000 characters. Changing Mentor to Reja retains the earlier topic. The selected mode controls the role and format. Mashq retains up to ten recent turns within the same character budget, with short rounds and cumulative answer evidence for reports. Workspace, Messenger, profiles, courses and arbitrary URLs are not read. A learner may explicitly attach a bounded NorPad page snapshot to a request; the server never looks up that page ID in a workspace. NorPad is written only after the learner chooses to append an answer or export it to a new page. See [NorPad page assistance](ruddy-ai.md#norpad-page-assistance). The site key stays server-side. Personal API-key connections have been removed; the old header is rejected before generation or quota reservation. Provider requests use the fixed Google endpoint, disable redirects and never reflect diagnostics to users. Output is schema-validated and rendered as Markdown without raw HTML or remote images. NorPad exports preserve supported formatting.

Conversations and turns are durable database records scoped to the authenticated user; guessing another UUID cannot read, continue, rename or remove another account's history. Metadata lists are cursor-paginated in groups of 30 and omit message content. Last selected UUIDs alone are remembered in account-specific browser storage. Unsent drafts stay in account session memory, survive module and conversation switches, and are cleared on account change/reload or explicit New conversation. Unsent drafts still block in-app updating, including drafts in another conversation; stored answers do not. Late generation/history responses are ignored after account or selection changes.

The prompt is recorded as pending before generation starts. A completed request UUID returns its stored result without another model call or quota charge; reusing it with different text is rejected. A row lock permits one pending generation per conversation. Failed attempts preserve the question for an explicit retry; abandoned pending attempts expire after 90 seconds without an automatic provider call. Attempt UUIDs prevent a late old worker overwriting a retry. A lost HTTP response is recovered by reading the stored conversation, never blindly regenerating. Removing a conversation soft-deletes it, consistent with other platform records, and blocks reopening/recreation of that UUID. NorPad exports remain separate.

Saved history can be read even when Gemini is disabled or its quota is exhausted. Existing stateless client requests remain supported during rollout; previously unsaved session-only conversations cannot be reconstructed. The privacy notice explains conversation storage and forwarding. Free-tier inputs and outputs may be used by Google to improve its products. Do not submit private or sensitive data to that tier. Paid service data handling differs; review the provider's current terms.

PostgreSQL row-locked counters enforce 3 requests/minute, at most 10 platform requests per user/day and the default 200/day service budget. AI configuration and quota reservation no longer depend on the Messenger Redis cache. Existing durable daily counts are retained; the previous one-day legacy Redis import has been retired. The interface shows the remaining allowance and Beta status. [Student beta release](student-beta-release.md) documents the quota and reset time. Provider failures consume an attempt. Quota storage failures stop the request. Caps limit request count, not a currency bill; a billed Google project follows Google's pricing. Each call is bounded to 2048 output tokens, has a timeout and is not automatically retried on provider failure. Google quota exhaustion is shown as an error while retaining the question. A conversation is capped at 100 complete answers before starting a fresh one. History reads/renames/deletions make no provider call and use a separate 120/minute metadata throttle.

No file processing, web search, tool execution, model fine-tuning or new paid infrastructure is introduced. Future retrieval from private lessons must apply course access checks on the server and get explicit user input about the material to send.

## Response failures and timing

The provider request has a 3-second connect timeout and a 25-second read timeout
(previously 12 seconds). Only `POST /api/ruddy/study/` and its legacy Ruby alias
use a 40-second browser fetch deadline; ordinary API calls retain 20 seconds and
avatar uploads 45 seconds. This leaves room to save the generated answer without
changing authentication, daily quotas, output-token caps or automatic retry policy.
The requests read timeout is an inactivity timeout, not a hard end-to-end deadline.
Render's configured HTTP timeout remains 60 seconds.

Provider timeouts return `ruby_timeout` (504); a `MAX_TOKENS` finish returns
`ruby_incomplete_response` (502). Provider 429s, learner/service limits, safety
blocks and other invalid responses retain separate codes. The UI distinguishes
these failures and retains the draft; saved failed turns retain their error code
for reopening and explicit retry. Completed request IDs stay idempotent.

Failures log only a stable error code, HTTP status and elapsed milliseconds at the
study endpoint, alongside the existing sanitized upstream status log. Prompts,
page contents, API keys and raw provider diagnostics are not logged. For a reported
failure, correlate its time with `RuddyAI request failed: code=...` in Render logs.
A healthy `/healthz/` alone does not verify a live Gemini request. No production
provider failure was confirmed without authenticated runtime evidence.

## Verification

`core.test_ruby_ai` covers auth/CSRF, strict requests, absence of automatic private context, fixed provider configuration, durable quotas under concurrent requests and Redis-outage isolation, provider quota/timeouts, diagnostic privacy and invalid/truncated/blocked outputs. `core.test_ruby_history` covers durable history, Django-to-plan context, UUID idempotency, auth/CSRF, account isolation, rename/removal, pending recovery, bounded context and cursor pagination. `node tests/ruby-ai.mjs` covers server-owned conversation selection, lost-response recovery without regeneration, retained drafts, safe export and late cross-account responses. Local browser checks use real Django/PostgreSQL persistence and a stubbed Google response; they do not measure live model quality. Navigation and existing platform suites remain required.

Official references checked on 2026-10-23: [GenerateContent REST API](https://ai.google.dev/api/generate-content), [model pricing and free-tier data handling](https://ai.google.dev/gemini-api/docs/pricing), [Gemini models](https://ai.google.dev/gemini-api/docs/models).

2026-10-29 reliability update: deploy `python manage.py migrate --noinput` (migration `0025_durable_ruddy_minute_limit`) before the new code serves requests. `GEMINI_API_KEY`, `RUBY_AI_ENABLED=1` and the configured model still must be valid in Render; removing personal-key UI does not remove the server key. No live provider timing or successful generation is claimed from mocked tests. The public model documentation still lists the configured default `gemini-3.5-flash-lite`; no speculative model switch was made.
