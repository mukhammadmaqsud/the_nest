# Frontend settings consistency review — 7 November 2026

The student frontend had inconsistent settings entry points, account-page widths,
and save behavior. In actual browser checks, editing a Messenger name or Timer
rhythm and then closing the panel silently lost the draft. This pass keeps the
existing brand and working editor/navigation patterns, and fixes those concrete
usability problems.

## Reviewed journeys and resulting behavior

| Journey | Review and changes |
| --- | --- |
| Dashboard | Study durations match Profile and Timer: `25 daq`, rather than decimal hours or a redundant zero-hour prefix. |
| Profile | One page heading, the same page frame and switch as Settings; public profiles retain their own primary heading. |
| Global settings | Existing list/detail behavior retained; direct `?view=settings` destination, Messenger shortcut, shared form actions. Mobile menu includes Settings. |
| Messenger | Explicit username search; settings categories have purpose descriptions. Devices have a separate destination, privacy has three clear sections, duplicate account shortcuts removed. Account/privacy forms have disabled-until-changed Save and explicit reset. |
| Timer | Existing Time/Signal layout retained; common draft protection and readable goal duration. History/deadline/session behavior preserved. |
| NorPad | Writing/formatting layout and anchored appearance picker retained. Notebook/page-color drafts participate in the common close guard. |
| Workspace | The available empty enrolled-course state already gives a clear Marketplace action; retained. |
| Marketplace and RuddyAI | Empty catalog differs from no search matches, with a clear-search action. Ruddy history stays left; limits/about/privacy use the common right panel and localized reset time. |

## Conventions for future work

- Full account settings use the Profile/Settings page frame. Module settings use
  `SettingsPanel` (right on desktop, full screen on phones). Anchored selectors
  remain anchored; destructive or discard confirmations stay compact.
- Use existing accent/surface tokens, shared `app-field`, `app-button`,
  `SettingsSelect`, `SettingsFormActions`, and clear field labels. Inputs use
  readable 16 px text; primary interactive controls have at least 44 px targets.
- Explicit-save forms mark their actual draft root with
  `data-app-unsaved={dirty}` and pending requests with `data-app-saving={busy}`.
  The shared panel scopes its checks to its body. Back/Close/Escape/backdrop and
  browser Back must not silently discard edits; browser refresh warns too.
  Save/explicit Cancel handlers may close directly after success/deliberate reset.
  Markers are opt-in, not automatic dirty tracking for every arbitrary form.
- Disable fields/actions while writing. Reset must not send a mutation. Surface
  server validation errors while retaining the draft. Never show “saved” until
  the real operation succeeds.
- Settings that apply immediately say so, including where they are stored. Do not
  add a misleading Save button to local theme/appearance preferences.
- Name search according to its real scope: people search currently supports
  `@username`, while contact search also matches saved labels. Category hints
  explain what can be done, rather than repeating titles.
- Keep readonly settings separate from the user's active chat/editor draft. A
  dirty Ruddy composer must not trigger a discard warning for its readonly limit
  panel. Keep public-profile and message permissions unchanged unless explicitly
  changing their backend contract.

## Evidence and validation

Current before/after screenshots and the detailed audit are in
`/workspace/design-review/settings-audit-nov07/audit.md`. The review used actual
local Django, PostgreSQL and Redis, with owned synthetic student accounts and real
profile/settings requests. No production user data was changed. The local preview
has no Vercel Analytics endpoint; its known HTML-for-script preview error was
identified and that analytics request alone was disabled in the final harness.
Application API requests were not replaced with fixture responses.

Verification covers dirty Back/Close/Escape/browser Back, keep/discard/reset,
pending-save dismissal protection, real save/reload, validation, direct mobile
settings navigation, 320/390/1440 px layout and scoped keyboard focus. Frontend
regression scripts, lint and production build are required. The reviewed existing
NorPad rich-text, Messenger transport and Timer stores have their existing suites.

General health after these fixes: the reviewed student journeys have a more
consistent navigation/save model. This is not a full accessibility certification
or proof of real Google/Gemini/storage/push reliability, paid-course completion,
production capacity or usability with representative learners. Those external
systems and inaccessible production sessions are outside this local UI evidence.
The production JavaScript bundle remains large; separate performance work should
measure route loading before changing bundling.
