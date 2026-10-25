# Public homepage and search indexing

The production `/` page is rendered from the real landing components at build time. Vercel and `vite preview` serve `dist/landing.html` for this route. Its HTML includes the Uzbek introduction, tool descriptions and workspace preview, genuine product image sources, navigation and FAQ without JavaScript, cookies or a working API. The browser adds navigation, FAQ and installation behavior. No account stores or private data are serialized into this document.

Private routes use `dist/index.html`, an empty app shell. Standalone windows never load the landing module or CSS, including when navigating to `/`: a small early check hides the static public content before paint. Normal browser sessions always keep `/` public. Session restoration changes CTAs to “Davom etish” without redirecting the homepage. Account access still requires the existing authenticated and role-protected routes.

Search signals:

- One canonical homepage: `https://anordesk.uz/`; requests to the `www` host redirect when that host is attached to Vercel.
- A descriptive Uzbek title/description, Open Graph URL and locale, social metadata, and factual WebSite/Organization/WebPage/SoftwareApplication JSON-LD.
- `/robots.txt` and `/sitemap.xml` are actual static files excluded from SPA rewrites. The sitemap currently lists the homepage only.
- Sign-in, private workspace and direct HTML file URLs receive `X-Robots-Tag: noindex, follow`. Client metadata also follows route changes. The existing public catalogue and public profile routes remain indexable; they are not part of this homepage sitemap.
- No invented reviews, ratings, usage counts or pricing in structured data. Robots directives do not replace authentication.

## Google Search Console

Code changes make the site crawlable; they cannot force an immediate Google result or ranking. In [Google Search Console](https://search.google.com/search-console), add or open the `anordesk.uz` domain property, verify ownership with the provided DNS TXT record, and submit `https://anordesk.uz/sitemap.xml`. Use URL Inspection on `https://anordesk.uz/`, run the live test and request indexing. Inspect the reported crawl/indexing status rather than repeatedly requesting indexing.

For the URL-prefix property method, Search Console may offer an HTML verification meta tag instead. Set its **content value only** as `GOOGLE_SITE_VERIFICATION` in the frontend build environment, then rebuild; the prerender adds that exact public verification tag. It is unrelated to Google OAuth client keys. Never commit a Google password or OAuth secret for search verification.

Search Console ownership and submission require the owner's Google account. DNS, live response headers, production protection settings and Google's actual indexing status must be checked in that environment; local tests do not prove the site has been indexed.

## Verification

Run `npm run build`, `npm run lint`, and `node --test tests/*.mjs`. Preview the build and check `/` with JavaScript disabled, then with account restoration unavailable. Confirm real HTML content, a self canonical, valid structured data, successful static robots/sitemap responses and a separate empty private shell. Check signed-in homepage → Continue → workspace, private session/role guards, and installed entry/login/logout without a landing flash or module download. Layout review covers 320/390/768/1024/1440px.
