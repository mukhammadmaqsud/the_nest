# AnorDesk founder mockup — design QA

final result: passed

## Reference and scope

Reference: the founder’s attached 3377 × 2426 sketch in this conversation, with the explicit dark-first / pomegranate-red direction and authorization to complete how-to, download and footer. This is a dark, responsive implementation of that wireframe, not a pixel copy of its white sketch canvas. No application screens or authenticated tools were redesigned.

The comparison preserves the recognizable sequence and composition: centered two-line/rotating-word hero, actual dashboard visual, “Nega AnorDesk?” introduction, laptop with surrounding tool controls, six concise capability descriptions, then how-to, install and footer. On phones the laptop demonstration becomes readable mobile UI with compact controls. The generated laptop body is the only invented image asset; the UI inside it is rendered by AnorDesk.

## Visual review and fixes

First browser capture found the bottom course control overlapping the laptop base; increased the stage height to separate them. Mobile desktop screenshots were too small to read; replaced them with actual phone captures inside the showcase. A demo course referenced an unavailable external thumbnail; removed that reference from the owned local fixture and recaptured the real fallback UI. The final media contains no broken image or biology example. These changes were captured again and visually inspected at 1440, 1024, 768 and 390 pixels, plus a 320-pixel overflow check.

Evidence (workspace artifacts, not deployed pages):
- `/workspace/design-review/founder-mockup/landing-1440-full.png`
- `/workspace/design-review/founder-mockup/landing-390-full.png`
- `landing-{1440,1024,768,390,320}-{top,tools,how,install}.png` in the same directory.
- `/workspace/design-review/founder-mockup/qa-final.log`
- `/workspace/design-review/founder-mockup/interactions-final.log`

The dark desktop and phone compositions were inspected alongside the supplied wireframe’s content order, hierarchy and intended interactions. The wireframe has no mobile frame; mobile QA evaluates the stated responsive requirements instead of claiming an exact mobile match.

## Interaction and integration checks

- Browser QA: no horizontal overflow or page exceptions at all five widths; header/menu anchors; all five tool selectors; keyboard arrows; install instructions and Escape.
- Actual NorPad, Timer, Messenger, Courses and RuddyAI clips play. Tool and global pause/resume work. Manual selection holds the chosen tool. Reduced-motion and small-phone visits do not request desktop videos.
- Install event handling tested through a synthetic browser event: prompt invoked once, dismissal falls back to instructions on the next click, `appinstalled` exposes app entry. Physical OS installation is not claimed as tested.
- Registration CTA reaches the real authentication form. Existing automated tests cover restored student/teacher sessions, installed-app routing, private route guards and public update isolation.
- TypeScript/production build and prerender, lint, landing routing, installed-app, translations and app-update tests passed.
- Product media includes separate desktop/portrait hero tours in MP4/WebM; only the suitable source is requested, when its preview is visible.

## Limits and follow-up

Local RuddyAI generation was unavailable without a provider key. The lower preview shows the genuine welcome screen. The hero tour uses explicitly labelled sample replies supplied by a local recording fixture through the real app UI; it is a scripted demonstration, not evidence of a live model response. The fixture is not application code and is not deployed. Courses, study activity and conversations come from an owned local sample account, not platform usage claims. Native browser installation still requires the browser’s confirmation and is not supported identically on every device.

No outstanding P0/P1/P2 design issues in the reviewed states. P3: the generated device body is a presentation asset and can later be replaced by brand photography without altering the page structure.

Implementation is in the working tree; this review does not claim a production deployment or a hosted share URL.

## October 26 — requested motion follow-up

final result: passed

Only the requested hero media and laptop controls changed. The five surrounding cards now drift with separate offsets, phase and rotation. Hover/focus holds the target still; the global pause, offscreen state and reduced-motion preference stop autonomous movement. Small-screen touch controls remain stationary.

The hero now has complete desktop/portrait recordings, with ordinary app navigation, a two-turn scripted study conversation and starting the 25-minute timer. The sample-conversation caption is visible. MP4/WebM playback is muted and inline; the existing screenshot is retained for reduced-motion, no-JavaScript or media failure. Desktop/mobile source switching preserves layout and requests only the appropriate tour.

Chromium verification at 1440/1024/768/390: both hero versions play; global pause/resume and offscreen pause work; card positions actually change; mouse hover and keyboard focus freeze the target; arrow-key selection still works; there is no horizontal overflow. Reduced-motion visits make no video requests. Aborted media requests preserve the real image. TypeScript build/prerender, lint, route, installed-app and translation checks passed.

Evidence: `/workspace/design-review/landing-motion/check.log`, `hero-{ai,timer}-{1440,1024,768,390}.png`, `moving-cards-{1440,1024,768,390}.png`, and `final-video-{1440,390}.png` in that directory. The initial recording frame and representative AI/Timer frames were visually inspected. The recording fixture was stopped afterward and the normal local backend restored. No production deployment was performed.

## October 26 — FAQ and release follow-up

Added five factual questions directly after installation, reusing the existing single-open accordion. Desktop uses a compact title/list split; phones use one column. Answers have a smooth height transition, keyboard controls, visible focus and reduced-motion support. The footer links to the section.

Browser checks passed at 1440/1024/768/390 pixels: section order, single-open state, inert closed answers, Enter/arrow/Home/End navigation, focus indication, touch targets and no horizontal overflow. Desktop and phone screenshots were visually inspected (`/workspace/design-review/landing-faq/faq-*.png`). Production build/prerender, lint, route/session, installed-app, translations and app-update tests passed. The user explicitly requested production deployment of the accumulated landing and FAQ changes.
