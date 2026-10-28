# Installed app entry, viewport and zoom

The user requires browser `/` → public landing and installed app → private workspace/login. Login must not offer an in-app return to the landing; logout and Back/root navigation must stay in that app flow.

## Changes

- App routing and the session gate use the actual window runtime. Native standalone/minimal-ui and iOS standalone windows never render the landing. Ordinary browser fullscreen is not classified as installation.
- The public prerender head redirects an installed root launch to `/app?launch=installed` before paint and before preloading the landing module/style. Browser/crawler HTML, canonical, verification and normal signup/sign-in CTAs remain public.
- `main.tsx` does not import the landing for installed root entry. Auth hides the public-home link only for installed context.
- Same-document app context survives root/Back navigation. A fresh ordinary browser root document still clears stale per-window app/OAuth flags. Auth, role, cookie and private API authorization are unchanged.
- A small app-only viewport controller requests initial/max scale 1, disallows normal native page zoom, and intercepts multi-touch/gesture, Ctrl-wheel and zoom key shortcuts only inside installed context. Browser pages attach none of these handlers. Scrolling with one finger, text selection and normal copy/edit shortcuts remain available. Phone screen dimensions supply an explicit viewport width independently of a desktop user agent; orientation updates it.
- Manifest ID/start URL stay compatible with existing installations. No account-data or server migration is required.

## Verification

- Build, lint, all 28 frontend test files. New `tests/app-viewport.mjs` runs in CI.
- Production build browser checks: Android-style/iOS-style standalone, 390/1440px, desktop UA on phone hardware, root entry with no visible landing or landing module/style request, auth reload, same-document root navigation, student/teacher login and logout, public browser root with/without an account, browser back-home link, Google app parameter.
- Event/viewport checks: multi-touch, Ctrl-wheel and zoom shortcuts cancel only in app context; single-touch and copy shortcut do not cancel; web viewport retains zoom. Listener cleanup and orientation changes are covered.
- Chromium emulation does not change native pinch page scale even on a plain control document with no application JS. Therefore this environment cannot establish physical pinch-scaling behavior from CDP page-scale measurements. The guards, requested viewport and event cancellation were verified; physical device acceptance remains useful.
- Chrome's enforced per-site/global Desktop site preference and OS accessibility magnification are browser/OS controls. The website cannot disable those preferences. A desktop-UA phone is covered; an engine that ignores viewport metadata under enforced desktop-site mode may need that setting turned off once. A Chrome-address-bar shortcut is not the same as standalone installation.

Browser scripts/screenshots: `/workspace/design-review/app-runtime-oct28/`. Account requests in these checks are isolated fixtures, not real users.
