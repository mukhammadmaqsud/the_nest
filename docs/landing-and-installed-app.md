# Landing, registration and app entry

The public `/` route always introduces AnorDesk in an ordinary browser, including visitors with a restored account. It never waits for the private session API. Signed-in visitors get “Davom etish” and a sign-in link directly to their student or teacher workspace. Private routes retain all loading/error and role gates.

The public page follows the founder’s selected sketch: a centered introduction with a rotating adjective, a recorded product tour, a laptop surrounded by moving tool controls, six concise capability descriptions, three getting-started steps, installation, five frequently asked questions and a small footer. The authenticated application itself is unchanged.

On phones (up to 767px), keep the same headings, section sequence, product images and cards as the desktop landing. The complete landscape home image scales proportionally instead of switching to a large or cropped phone screenshot. The original laptop and its full product screen remain visible in the tool showcase; compact, stationary tabs wrap below it. Selecting any of the five tools changes the screen in that same laptop. Feature cards use two columns, and the installation device pairing stays small (340px maximum, phone at 21% of the pairing width). Larger section gaps and side margins give the original composition room on a narrow screen. There is no mobile-only accordion or replacement copy. Desktop layouts and recordings remain intact.

FAQ follows installation and has a footer anchor. On phones its heading is 22px, question and answer text is 14px, and rows retain at least 52px of touch height; the desktop FAQ sizes are unchanged. Its existing accessible accordion opens one answer at a time, with animated height, reduced-motion support and keyboard navigation (Enter/Space, arrow keys, Home/End).

The five tool cards also select the matching preview. Each has a native button covering the whole card, keyboard focus feedback and an accessible description; activation scrolls to and focuses the preview below the sticky header. Cards keep the original unboxed icons and compact spacing. Hover adds a neutral surface and a small lift; no persistent selected fill, colored borders, accent lines or arrows are used. Reduced-motion mode keeps the surface feedback without movement. The mentoring card stays informational because new teacher registration is closed.

The hero and laptop use genuine AnorDesk UI captured from an owned local example account. Notes, activity and chat content are labelled examples, not real usage metrics. The generated laptop body is decorative; its display contains real product images and short silent WebM recordings. The laptop RuddyAI preview shows its welcome screen and suggestions. The hero tour also contains an explicitly labelled sample conversation: authored replies were passed through a local recording fixture into the real conversation UI. No live model call, provider credential or paid request was needed; the fixture is outside the application tree and is not deployed. Teacher enrollment remains closed and is described accordingly.

The hero adjective cycles on phones and desktop every 3.2 seconds: oson, qiziqarli, zamonaviy, tizimli. On phones the headline uses 32–44px type and 16–20px side padding. The adjective flows with the sentence instead of being forced onto a separate line; the second phrase reserves two lines so changing word lengths do not move the CTA or product image. The hero caption exposes a labelled pause/resume button on every screen. The loop respects reduced-motion preferences and stops advancing while the document is hidden. Desktop motion also includes independently drifting tool cards, tool-to-screen transitions, recordings, restrained section entrances and expansion feedback. Drifting cards hold their position on hover/focus and stop offscreen; compact phone controls stay still. The desktop hero has a 25-second tour showing navigation, NorPad, a two-turn sample RuddyAI conversation, and starting Timer. MP4 is preferred (about 450 KB), with WebM fallback. Older portrait assets remain available for existing cached clients. Visitors can pause all motion or only the tool demonstration. Manual selection locks the selected tool instead of changing it while a visitor reads. Recordings pause offscreen/when the browser is hidden and are not fetched before their respective preview is visible. Reduced-motion visits initially request no video; a failed hero video keeps its real image fallback. Phones use the complete landscape home image and complete product images inside the laptop; they do not download either tour or desktop preview clips. Server HTML remains readable without JavaScript.

The install button uses the existing captured `beforeinstallprompt` event when available. Browsers still require their own final confirmation. Without an install event it expands real browser instructions; installed app detection exposes the existing app entry route. No native platform packages or offline account functionality are advertised.

## Student registration

`TEACHER_REGISTRATION_OPEN` defaults to `0` on the server and is explicitly `0` in the Render blueprint. Both password registration and Google OAuth enforce this policy. Google callbacks check again before creating a new teacher, including flows started before the freeze. Existing accounts retain their roles: teachers sign in through the same Google/email form without choosing a role.

The public Google configuration response exposes `teacherRegistrationOpen`. When false or absent, the frontend hides role selectors and submits `STUDENT`. Profile edits cannot change the account role. Set `TEACHER_REGISTRATION_OPEN=1` deliberately to reopen public teacher registration; update the landing FAQ at that time. No existing users are converted by this release.

## Installed navigation

The main manifest keeps its existing app ID `/` and launches `/app?launch=installed`. Older installations launching `/app` are detected through Android/desktop display mode or iOS `navigator.standalone`. Anonymous app windows replace the entry route with `/auth`; authenticated windows open their role's workspace. The sign-in page always offers a public-home link. The latest public-entry requirement takes precedence over the earlier root guard: `/` always renders the landing, even when Android captures that URL into an installed window.

Only the current window stores the installed context in sessionStorage, with an in-memory fallback when storage is unavailable. A fresh browser visit to `/` clears stale app-context storage, so an old launch/OAuth flag cannot trap the browser in login. Google sign-in carries an `app` boolean in its signed OAuth state and returns it as `/auth?...&app=1`; this survives an OAuth callback where display mode changes. These parameters affect navigation only and never authenticate a user or authorize data access. No token, password or account identifier is put in an app-mode URL.

The public landing and its stylesheet load only at `/`, regardless of display mode. Direct app startup through `/app` and sign-out to `/auth` do not download this module. The production homepage is prerendered directly into `index.html`, because Vercel serves that file for `/` before fallback rewrites. Private routes use the separate empty `app-shell.html` with `noindex`; the SPA fallback excludes `/` and real static files. Vite preview follows the same split. The previous `landing.html` remains a non-indexable alias with the root canonical. No installation or storage check hides or redirects the public root. The sign-in mode query `?mode=register` makes landing signup links open registration directly.

## Installation and network behavior

The landing invokes the browser's installation prompt when available. Otherwise it explains Safari Share → Add to Home Screen and the browser's Install App menu. Browser and OS support vary. Dismissing a prompt does not mark the app as installed.

`app-sw.js` is a network-only worker for same-origin document navigations. It never caches data or intercepts API/media requests. Its offline response shows a retry link to `/app`, with no public landing or private content. It leaves `/chat` to Messenger's existing worker. Vercel explicitly serves both workers as JavaScript outside the SPA rewrite. The app requires an internet connection; this release does not promise offline account access.

## Validation

`node --test tests/*.mjs` covers app-mode capture and isolation, reload/OAuth continuity, restricted storage, worker scope/cache behavior, public routing, translations and auth error mapping. Django tests cover student registration, blocked teacher creation (including pre-freeze OAuth flows), existing teacher login and role preservation.

Browser checks cover 320/390/768/1024/1440px, the read-only product images, absence of demo inputs/selectors, mobile menu Back/Escape, FAQ, installation fallback and dismissed prompts, reduced motion, Android/iOS/manifest/OAuth entry, actual local login/logout and absence of landing-module requests in app mode.

## Update notification scope

Automatic update checking and the update banner mount only inside an authenticated workspace or authenticated standalone Messenger. The landing, sign-in form, public catalogue, anonymous profiles and session-restoration screen do not subscribe to update events or poll the version endpoint. Leaving the workspace (including sign-out) unmounts the watcher. Manual update controls and saving drafts before an intentional reload remain available inside the app.

## Public HTML regression check

Run `npm run build && node tests/landing-build.mjs` to check the actual production files and hosting route contract. This checks that `/` is not caught by the SPA fallback, the public index contains readable content and metadata, private entries receive only the empty shell, and all root visits receive public styles while private app entry stays isolated.
