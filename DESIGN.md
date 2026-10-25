# AnorDesk interface

## Consistency maintenance

The user wants the existing screens reviewed and repaired, not rewritten or replaced with a new visual direction. Keep each page's established composition and the preferred Home, profile cover and timer ring. Fix mismatched controls and spacing at their source, then check the actual mobile and desktop flow.

Use `app-button` with its primary or secondary variant for normal actions, `app-icon-button` for icon actions, and `app-field` for editable profile fields. These controls share a 12px radius and at least a 44px target. Settings groups use `app-settings-section`, `app-settings-title` and `app-settings-description` so heading size, border, surface and padding agree. Profile and Messenger share `ProfilePhotoField`, including a visible photo preview, keyboard focus and the format/size hint. Do not bring back the raw browser-language file-upload button in one of these flows.

Profile visibility and Messenger preferences use the native checkbox-based `app-switch` with `role="switch"`; its visual track is 36×22px inside a 44px target. Keep real checked/disabled state and keyboard behavior. While a profile save is pending, lock editable fields and show a busy state; an error must retain the draft. Keep the profile form first in settings, with appearance, devices, Messenger privacy and app updates following it.

Consistency follows control purpose: segmented navigation, notebook colors, branded share icons and the timer's main focus action can keep their existing roles and shapes. Do not flatten these into identical generic buttons or reset saved themes and Messenger appearance.

## Refinement direction — October 2026

Home follow-up: the user prefers the dashboard immediately before `b96b928`. Keep its separate rounded statistic cards, warm study-streak banner and individual quick-action rows. The shared compact-metrics treatment does not apply to Home. Preserve readable dates, session durations, the three-session preview and the RuddyAI shortcut when making later changes.

Landing and the signed-in workspace are one product. Preserve the familiar dark, rounded interface, the timer ring, profile cover and notebook colors. The distinctive part is the actual study work: a notebook tree, a readable page, a running focus session and saved conversations. Give these space instead of surrounding them with more decorative cards.

Shared palette: canvas `#0a0a0a`, quiet surface `#121214`, panel `#1b1b20`, text `#f4f4f5`, supporting text `#a1a1aa`, pomegranate action `#be123c`. Saved accents still override action and selection colors inside the app. Public pages use the pomegranate accent with the same neutral surfaces. Inter/system remains the interface typeface; use sentence-case 13–14px section headings, 22/28px page titles and 14–16px body copy. Avoid tracked uppercase labels and tiny supporting text.

Layout is left aligned. On desktop, the sidebar is quiet and the working content has a bounded reading width. On phones, preserve readable text and touch targets. Profile metrics can share a panel; Home keeps its established separate cards. A notebook's color is useful information; a glow on every navigation item is not. Keep one strong primary action per region. Use 12px control, 16px panel and 20px dialog radii for their respective roles.

```
Landing                         Home
Brand / navigation              Sidebar | Greeting          Date
Plain title + practical intro           | Warm study-streak banner
Interactive real product                | Separate daily metric cards
Tools / lesson workflow                 | Continue learning
Install / questions                     | Actions | Recent sessions
                                        | Recent notes
```

Review of this direction: a blanket flat redesign would repeat the previous rejected cold treatment. Keep the timer's gradient ring, the profile's cover and the live landing examples as the memorable elements; simplify their surroundings. Keep the working interactions and animation already requested, especially FAQ expansion and preview transitions. Use state changes, hover and press feedback with reduced-motion support, rather than adding perpetual decorative movement.

## Current direction: preserve the familiar AnorDesk style

The user prefers the original dashboard, profiles and timer. The full platform should follow that established presentation: dark neutral surfaces, rounded controls, selected-accent highlights and restrained ambient color. Do not replace it with a flat slate palette or square controls in a future redesign without a new request.

## Palette and typography

- Canvas: `#0a0a0a`.
- Profile surface: `#131318`.
- Menus and dialogs: `#1b1b20`.
- Primary text: `#f4f4f5`.
- Supporting text: `#a1a1aa`.
- Default accent: `#be123c`; retain all seven saved personal themes.

Use the original Inter/system interface stack and Tailwind zinc neutrals. Theme choices continue to control accent colors, gradients and glow. Notebook paper choices and Messenger appearance preferences remain independent. There is no separate dashboard/profile palette override now: all modules share the original foundation again.

## Controls and layout

Primary and secondary buttons use a 12px radius, centered labels, consistent padding and at least 44px touch targets. Icons do not shrink beside long labels. Icon buttons use 44px targets and rounded corners. Secondary controls use a subtle neutral surface; selected controls use the user's accent. Disabled buttons remain legible and do not show a busy cursor unless they are actually busy.

Keep the dashboard's original separate statistic cards and warm study-streak banner, the profile cover and overlapping avatar, and the timer's gradient progress ring. Preserve the same-row profile actions on phones. Keep the anchored mobile overflow menu, scoped full-height Messenger menu, centered Messenger settings, and one-step Back/Escape behavior. Warmth comes from existing accent treatments, not from making every empty state larger.

## RuddyAI

Keep simple readable replies, varied suggestions and saved conversation history. Do not restore the gem orb, arbitrary section numbering or large answer frames.

The conversation sidebar starts closed on every screen size. Open it only from the header's history button, so the conversation gets the available space by default.

The four modes are **Umumiy, Mentor, Reja, Mashq**. The server owns their distinct roles. Legacy `explain` and `summary` conversations map to Mentor.

The composer starts as a single-line field with a short placeholder. Give it a softly raised neutral surface, a 24px radius and a quiet hairline border. Focus remains neutral; do not surround the composer with an accent outline when the mode selector is open. Keep the send action circular, with a neutral disabled state and the saved accent when ready to send.

A text-and-chevron mode picker sits inside the lower left, opposite the send button. It has no permanent frame or colored fill. Its upward-opening menu is a compact 280px neutral panel with 54px rows, light 18px icons, readable single-line descriptions and a reserved checkmark column. Indicate selection with the checkmark and icon; use a faint neutral hover/focus surface rather than large accent-colored cards. Keep 44px touch targets, existing keyboard navigation and subtle opening motion. Do not add model versions or thinking levels to this role selector.

Keep the empty composer under 100px tall on phones. Text expands only when needed, up to 96px on phones and 120px on larger layouts, with internal scrolling after that. The popup must fit the visual viewport, scroll on short screens, support keyboard navigation and close one step at a time with Back/Escape. Keep the send button reachable and shrink the field again after deleting text. Show the character counter near the limit; retain the provider and privacy information below the composer.

## Preserve behavior

Never lose drafts, change account boundaries, bypass conversation requests or reset saved preferences for a visual change. Retain RuddyAI history and cross-mode context, smooth answer reveal and reduced motion, NorPad notebook colors and trash restore, optional profile completion, real session durations, and keyboard-aware mobile layout.

Dates use `formatDate` so incomplete browser Uzbek locale data cannot expose month codes such as M10. Dashboard quick actions include RuddyAI and the recent-session preview has three rows. NorPad disclosure arrows stay visible at 18–20px; its compact search field is exempt from the global input-size rule and retains an iOS focus-zoom safeguard.

Connected devices are available in profile settings and Messenger privacy settings. Limit registrations to two browsers on the server. An explicitly selected primary can only be replaced from that primary; inactivity never lets another browser remove it. See `docs/account-devices.md` for the 30-day fallback, session revocation and rollout limits.

## Source and maintenance

The public frontend-design guidance and its license are in `.agents/skills/frontend-design/`. User preferences take precedence over its aesthetic suggestions.

Shared theme utilities live in `src/styles/globals.css`, common controls in `src/styles/mobile.css`, and module-specific layouts beside their components. Extend existing controls and colors instead of inventing another visual system.

## Public landing and installed app

The landing uses the shared neutral canvas `#0a0a0a`, surface `#121214`, menu `#1b1b20`, text `#f4f4f5` and muted text `#a1a1aa`. Pomegranate `#be123c` identifies primary actions and rose `#fda4af` identifies selection; the headline stays one color. Keep the existing Inter/system type stack. An asymmetric introduction leads into one large, switchable product preview with left-aligned tool tabs. The five-step learning loop connects the narrative; a dominant NorPad crop, offset Timer/RuddyAI examples, compact Messenger and quiet one-desk section give it varied editorial rhythm. Use typography and surface contrast instead of decorative cards, gradients or repeated rules. On phones, keep controls at least 44px and show one readable preview panel at a time. Do not add invented usage statistics or testimonials.

Explain actual student workflows: lessons in Workspace, notebooks in NorPad, focus sessions, four RuddyAI modes and saved chats, and Messenger requests/privacy. Label examples as examples. Future group rooms remain explicitly upcoming. Use the install panel and concise FAQ for practical questions. Public teacher registration is paused by default, while existing teachers can sign in normally.

Installed AnorDesk windows open the workspace or sign-in screen and never render the public landing. The ordinary browser homepage always stays on the public landing, even for restored accounts; “Davom etish” opens the appropriate workspace. The public landing has its own module, stylesheet and prerendered HTML, separate from the private app shell. Preserve app-window context through OAuth and reloads without changing ordinary browser tabs. See `docs/landing-and-installed-app.md` for the policy and installation behavior.

Landing examples now share the actual NorPad toolbar/paper controls, timer ring/digits and RuddyAI picker/Markdown renderer. Keep demo state separate from account stores and label prepared AI/chat examples. Use genuine desktop and mobile NorPad captures. The main line is “O‘qish uchun kerakli hamma narsa. Bir joyda.” Keep desktop headings around 76px/50px/36px and body text around 16–18px; mobile gets its own readable product composition. Anonymous demos share one temporary study session and never call a paid provider. FAQ permits one open answer and animates its height. Use 150–250ms state transitions with reduced-motion support; no typewriter, perpetual phone motion, scroll reveals or decorative reading progress.
