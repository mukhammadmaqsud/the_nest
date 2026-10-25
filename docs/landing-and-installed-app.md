# Landing, registration and app entry

The public `/` route always introduces AnorDesk in an ordinary browser, including visitors with a restored account. It never waits for the private session API. Signed-in visitors get “Davom etish” and a sign-in link directly to their student or teacher workspace. Private routes retain all loading/error and role gates.

The landing contains a centered introduction and signup actions, one genuine desktop/mobile application image, four plain tool descriptions, compact device information, five FAQ questions and a final CTA/footer. Embedded tool selectors, editors, timers, quizzes and chat composers have been removed. Product images come from an owned local example account rendered through the unchanged application. All application tools continue to live inside authenticated routes.

A short hero entrance, staggered tool-row reveals and device/ending entrances provide motion. IntersectionObserver enhances offscreen content; server HTML and JavaScript-disabled views stay visible. FAQ and installation help retain accessible animated expansion, Back/Escape and reduced-motion support.

## Student registration

`TEACHER_REGISTRATION_OPEN` defaults to `0` on the server and is explicitly `0` in the Render blueprint. Both password registration and Google OAuth enforce this policy. Google callbacks check again before creating a new teacher, including flows started before the freeze. Existing accounts retain their roles: teachers sign in through the same Google/email form without choosing a role.

The public Google configuration response exposes `teacherRegistrationOpen`. When false or absent, the frontend hides role selectors and submits `STUDENT`. Profile edits cannot change the account role. Set `TEACHER_REGISTRATION_OPEN=1` deliberately to reopen public teacher registration; update the landing FAQ at that time. No existing users are converted by this release.

## Installed navigation

The main manifest keeps its existing app ID `/` and launches `/app?launch=installed`. Older installations launching `/app` are detected through Android/desktop display mode or iOS `navigator.standalone`. Anonymous app windows replace the entry route with `/auth`; authenticated windows open their role's workspace. The sign-in page hides its public-home link in app mode. Back navigation to `/` applies the same guard, so it cannot render the marketing page.

Only the current window stores the installed context in sessionStorage, with an in-memory fallback when storage is unavailable. A normal browser tab still has the public website. Google sign-in carries an `app` boolean in its signed OAuth state and returns it as `/auth?...&app=1`; this survives an OAuth callback where display mode changes. These parameters affect navigation only and never authenticate a user or authorize data access. No token, password or account identifier is put in an app-mode URL.

The public landing and its stylesheet load only for the ordinary browser homepage. App startup and sign-out do not download this module. The production homepage is also prerendered into `landing.html`; private routes use the separate empty SPA shell. Installed windows hide this static homepage before paint if they navigate to `/` and skip its CSS/module. The sign-in mode query `?mode=register` makes landing signup links open registration directly.

## Installation and network behavior

The landing invokes the browser's installation prompt when available. Otherwise it explains Safari Share → Add to Home Screen and the browser's Install App menu. Browser and OS support vary. Dismissing a prompt does not mark the app as installed.

`app-sw.js` is a network-only worker for same-origin document navigations. It never caches data or intercepts API/media requests. Its offline response shows a retry link to `/app`, with no public landing or private content. It leaves `/chat` to Messenger's existing worker. Vercel explicitly serves both workers as JavaScript outside the SPA rewrite. The app requires an internet connection; this release does not promise offline account access.

## Validation

`node --test tests/*.mjs` covers app-mode capture and isolation, reload/OAuth continuity, restricted storage, worker scope/cache behavior, public routing, translations and auth error mapping. Django tests cover student registration, blocked teacher creation (including pre-freeze OAuth flows), existing teacher login and role preservation.

Browser checks cover 320/390/768/1024/1440px, the read-only product images, absence of demo inputs/selectors, mobile menu Back/Escape, FAQ, installation fallback and dismissed prompts, reduced motion, Android/iOS/manifest/OAuth entry, actual local login/logout and absence of landing-module requests in app mode.

## Update notification scope

Automatic update checking and the update banner mount only inside an authenticated workspace or authenticated standalone Messenger. The landing, sign-in form, public catalogue, anonymous profiles and session-restoration screen do not subscribe to update events or poll the version endpoint. Leaving the workspace (including sign-out) unmounts the watcher. Manual update controls and saving drafts before an intentional reload remain available inside the app.
