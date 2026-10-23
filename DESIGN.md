# AnorDesk interface

## Direction: a quiet study workspace

AnorDesk is a place to study, keep notebooks, follow courses and talk to classmates. The interface should feel like a familiar desk: tools stay in predictable places and the work takes priority. Ruby belongs to the same workspace; it is a conversation, not a showcase for AI effects.

Dashboard and profile pages retain their original presentation at the user’s request. Their scoped tokens and maintenance rule are documented below.

## Tokens

- Canvas: `#15181c` — the uninterrupted work area.
- Surface: `#1c2025` — navigation, forms and tool panels.
- Raised surface: `#252a31` — menus and selected controls.
- Border: `#343b44` — a boundary only where it clarifies structure.
- Ink: `#edf0f3` — readable primary text.
- Secondary ink: `#a9b2bf` — supporting information.

The existing pomegranate accent remains the default. All seven saved accent choices remain available; accent colors mark selection and primary actions, rather than coloring every surface. Messenger themes and notebook paper colors remain personal choices.

Onest, self hosted under the OFL, is the shared interface family outside the preserved dashboard and profile pages. Body text is 14–16px, supporting text 12–13px, page headings 24px (22px on phones), and reading text has a 1.7 line height. Controls use an 8px radius, work panels 12px and dialogs 16px. Touch targets remain at least 44px.

## Layout

Left align names, headings, lists and writing. Use one page title with nearby actions, followed by the actual work. Navigation stays narrow; content expands. Dialogs center within their workspace on desktop and fit the available phone viewport. Bottom navigation and the keyboard must never cover the composer.

```
navigation | page title                  actions
           | quiet supporting information
           |
           | actual notes / lesson / conversation
```

Ruby uses a modest welcome and short suggested questions. Answers are readable text with simple headings, not a stack of numbered cards. NorPad keeps its colored notebook tree and paper customization. The timer's digits are its focal point. Profiles prioritize identity and two clear actions. Courses use actual cover images and progress.

## Interaction and language

- One name per action, sentence case, no decorative labels or uppercase tracking.
- One primary action per area; secondary actions have quiet surfaces.
- Motion explains opening, expanding, sending and saving. Keep the original ambient accents on dashboard and profiles; avoid adding them to the redesigned tools. Respect reduced motion.
- Preserve saved data, account boundaries, drafts, chat requests, history and one-step Back/Escape behavior.
- Empty states point to a useful next action. Do not invent activity, customer counts or features.
- Focus is visible; text contrast and phone layouts are checked with real content.

## Review before implementation

For the redesigned tools, a dark canvas with bright cards and gradients would repeat the design the user rejected. Use a neutral slate canvas and normal list structure instead. Keep the distinctive pomegranate identity in the logo and chosen accent, notebook colors in the library, and personality in precise Uzbek writing. Remove the gem orb, numbered answer sections, floating decorative shapes and pill-shaped navigation fan. Avoid making every page a grid of the same cards.

## Maintenance

Shared tokens live in `src/styles/globals.css`, common controls in `src/styles/mobile.css`, and typography in Tailwind's font family. Module styles define only their own layout and content. New screens should reuse these rules rather than introduce another palette or control shape.

Design guidance: `.agents/skills/frontend-design/SKILL.md`; third-party source and license are included alongside it.

## Review after implementation

Checked the public landing, sign-in, dashboard, NorPad, Ruby, timer, profile and editor, Workspace, Marketplace, course viewer, teacher pages and Messenger at 320, 390, 768 and 1440px. The second pass removed oversized mobile Ruby suggestions and corrected the empty conversation's automatic scroll. Profile actions remain on the same row; Messenger settings stay centered within its own workspace and its menu fills that workspace's height.

Behavior checks cover saved Ruby conversations and cross-mode context, gradual replies and reduced motion, notebook name/color synchronization and trash restore, draft retention, and Back/Escape through menus and selectors. Existing Node regression suites, production build and lint pass. Course-video provider availability depends on the external host; the existing retry and open-video controls remain available.

## User preference: retain the original dashboard and profiles

The user preferred the dashboard and profile presentation from before the redesign. Restore those layouts, including the profile cover, overlapping avatar, rounded statistic cards and accent treatments. This applies to student/teacher dashboards, own/public profiles and profile appearance settings. Keep the existing mobile action row, session durations, optional profile completion, conversation relationship checks and sharing behavior.

`src/styles/classic-pages.css` scopes the original palette, typography and radii to `.classic-page`. Tailwind neutral/radius utilities inherit those local tokens with unchanged defaults elsewhere. Ruby, NorPad, Messenger, sign-in, courses and global navigation retain their redesign. Do not flatten these restored pages in a future consistency pass without a new user request.
