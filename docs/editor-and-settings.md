# NorPad, timer alerts and settings consistency

This pass keeps the existing production app and profile settings. It addresses the reported issues without changing the landing page.

- Timer completion now repeats the six-tone chime every four seconds for up to one minute. Acknowledgement, starting/resetting/skipping a session, logout, disabling sound or an invalid completion stops playback. Sound testing remains one short chime. Old completion deduplication and muted/denied native-permission handling remain in place.
- Completion uses the shared compact dialog. On the Timer page the primary action starts the next focus/break; elsewhere it opens Timer. It no longer asks to open a timer that is already visible. A suspended, previously unlocked audio context is resumed before delivery when the browser allows it. Browser/OS suspension, DND and a killed app still cannot be bypassed by a web alarm.
- NorPad has a separate text-color palette, the existing background highlighter, literal multiline code blocks/inline code and a collapsible section with an editable summary/body. Closed content stays in document JSON and survives save/reload. Code blocks use the existing StarterKit; no new dependency or third-party execution is introduced. Color serialization accepts six-digit hex values only.
- The editor title is 26–36px, its header 44–48px, and the writing surface fills the available editor area up to 1440px. The oversized title, unused outside margins, decorative title rule and serif quote treatment are reduced. Unfiled pages keep their name/count/actions and lose the redundant explanatory sentence and nested tree line.
- Timer settings separate duration and alerts. Durations are editable drafts with validation and explicit Save; the existing running-session guard remains. A preset select replaces four crowded buttons. Signal/device preferences save on this device, with permission handling inside settings.
- `SettingsPanel` uses the existing native `Modal`: one right-hand panel on desktop, full screen on phones, shared title/close/back/focus styles. Timer, Messenger menu/settings/profile/contact forms and NorPad notebook/page-color settings use it. Profile settings retain their established full-page layout. Context formatting menus stay anchored and destructive confirmations stay compact.
- The panel follows `visualViewport` height/offset so the virtual keyboard leaves scrollable access to fields and footer controls. Escape closes a panel; hardware Back and the header Back button navigate Messenger settings without changing its location.

## Safe rollout and existing notes

`X-NorPad-Features: rich-v1` identifies clients with the new editor extensions. The server supplies older editors a readable representation of new colors/collapsible sections. Unchanged readable bodies are restored to their exact original rich content on old-client saves; attempts to replace newer content with a lossy old-editor edit are rejected before saving/archiving. Existing notes, omitted fields, legacy workspace naming and revisions are retained. Deploy this backend protection before enabling the frontend controls.

## Verification

- `node tests/norpad-rich-text.mjs`: actual Tiptap schema roundtrip, closed content retention, literal indented code, safe color rendering and why older editors need the compatibility adapter.
- `node tests/timer-alerts.mjs`: repeated/acknowledged/bounded sound, account/session cancellation, permission and notification delivery behavior, plus the existing notification routing checks.
- `core.test_norpad_formats`: new and old clients, unchanged saves, rejection of lossy edits and document roundtrip. Full backend suite: 364 tests.
- Actual Chromium app with synthetic authenticated APIs and real editor/IndexedDB/Web Audio: select/apply text and highlight colors, paste multiline code from the clipboard, collapse/reopen/save/reload, edit duration drafts, focus/break expiry, repeated oscillator starts and stopping, no redundant Open Timer action on Timer, Messenger Back/Escape and common panel positioning at 1440/1024/768/390. Virtual-keyboard viewport resizing is simulated. Native OS notification transport is instrumented, not a physical Android/iOS notification verification.

Screenshots and the runnable local review script are in `/workspace/design-review/editor-timer-oct29/` in the task workspace.
