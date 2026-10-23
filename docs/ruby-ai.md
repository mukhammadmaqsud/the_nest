# Ruby AI

Ruby AI is a Gemini-backed learning workflow, not a separately trained model. Its server-owned instructions define a concise, patient voice and four approaches: explain with an everyday example; summarise supplied material; build a realistic study plan; practise with hints before answers. Responses have a title, up to six plain-text sections and an optional comprehension question. No model output executes platform actions.

Students open `/app/ruby` through the desktop navigation or mobile Menu. The former `/ai-mentor` URL redirects there. A response can be copied or explicitly saved to an unfiled NorPad page with its headings and paragraphs. Reopening a saved response reuses the page. Existing notes are preserved.

Starter suggestions have six different topics per mode, covering several subjects. Each mode exhausts its six suggestions before repeating one. Opening Ruby, starting a new conversation or choosing Shuffle rotates them; there is no timer and shuffling never overwrites a draft. Only recent public suggestion IDs are stored in browser session storage, separately per account and language. Suggestions make no provider requests. Server instructions ask for context-appropriate examples and varied presentation while retaining correct facts. An identical comprehension question already present in the submitted conversation history is omitted without another model call. This reduces repetition; it does not guarantee that a generative model never repeats wording.

## Connect Gemini

1. Create a separate Gemini API key in [Google AI Studio](https://aistudio.google.com/api-keys). Google OAuth Client ID/secret cannot be used as this key. For a free start, use a project without paid billing enabled. Check the project's actual free quota, supported region and applicable audience requirements in [Gemini terms](https://ai.google.dev/gemini-api/terms).
2. Add `GEMINI_API_KEY` to the Render backend environment and set `RUBY_AI_ENABLED=1`. The default model is `GEMINI_MODEL=gemini-3.5-flash-lite`, configurable on the server. Do not add the key to chat, Git or any `VITE_*` variable.
3. Deploy the backend. Authenticated `GET /api/ruby/config/` should report `enabled: true`. The Ruby page has a connection-check button so an existing draft can be kept while setup changes.
4. Test all four modes with non-sensitive sample material and review the actual Uzbek teaching quality. Integration tests mock Google responses; they do not establish the quality, latency or availability of a live Gemini model.

Without a key and the explicit enable switch, no provider call is made; the interface clearly says Ruby is not connected. Invalid model names also disable calls. There is no local mock-answer fallback in the product and no automatic switch to another provider or model.

## Data and limits

The API requires an active authenticated account and CSRF for POST. It accepts only bounded prompt, mode, language and up to three complete history turns. It does not query Workspace, Messenger, profiles, courses or arbitrary URLs. NorPad is written only when the user chooses Save. The provider key stays in a header on the fixed Google endpoint, redirects are disabled, and provider diagnostics are never reflected to users. Output is schema-validated and rendered as escaped text, including the NorPad export.

Conversation and draft state remain in browser session memory, survive navigation, and are cleared on account change or reload. An aborted or late response cannot enter another account. Manual in-app updating is blocked by pending questions, drafts and unsaved answers even when another module is open; save the answer or explicitly start a new conversation first. Only explicitly saved NorPad pages use the existing Workspace sync. Recent history from the selected learning mode goes to Google on the next question; the privacy notice explains this. Free-tier inputs and outputs may be used by Google to improve its products. Do not submit private or sensitive data to that tier. Paid service data handling differs; review the provider's current terms.

Redis, already required for Messenger, enforces atomic shared attempt counters: 3/minute per user, `RUBY_AI_DAILY_LIMIT=10` per user and `RUBY_AI_GLOBAL_DAILY_LIMIT=200` across the service by default. Provider failures consume an attempt. Quota storage failures stop the request. Caps limit request count, not a currency bill; a billed Google project follows Google's pricing. Each call is bounded to 2048 output tokens, has a timeout and is not automatically retried on provider failure. Google quota exhaustion is shown as an error while retaining the question. A conversation is capped at 24 answers before starting a fresh one.

No database migration, file processing, web search, tool execution, model fine-tuning or new paid infrastructure is introduced. Future retrieval from private lessons must apply course access checks on the server and get explicit user input about the material to send.

## Verification

`core.test_ruby_ai` covers auth/CSRF, strict requests, absence of automatic private context, fixed provider configuration, shared Redis limits under concurrent requests, provider quota/timeouts, diagnostic privacy and invalid/truncated/blocked outputs. `node tests/ruby-ai.mjs` covers bounded history, safe export, duplicate saves, retained drafts and cross-account response isolation. Navigation and existing platform suites remain required.

Official references checked on 2026-10-23: [GenerateContent REST API](https://ai.google.dev/api/generate-content), [model pricing and free-tier data handling](https://ai.google.dev/gemini-api/docs/pricing), [Gemini models](https://ai.google.dev/gemini-api/docs/models).
