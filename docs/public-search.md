# Public homepage and search indexing

The production `/` page is rendered from the real landing components at build time into `dist/index.html`. Its HTML includes the Uzbek introduction, tool descriptions and workspace preview, genuine product image sources, navigation and FAQ without JavaScript, cookies or a working API. The browser adds navigation, FAQ and installation behavior. No account stores or private data are serialized into this document.

Private routes use `dist/app-shell.html`, an empty app shell. Direct private app entries never load the landing module or CSS. `/` renders the public landing in ordinary browser windows. Installed standalone windows replace a root launch with private app entry before first paint; stale session flags cannot redirect a fresh browser root visit to login. Crawlers still receive the complete server HTML. Session restoration changes CTAs to “Davom etish” without redirecting the homepage. Account access still requires the existing authenticated and role-protected routes.

Search signals:

- One canonical homepage: `https://anordesk.uz/`; the `www` root has its own permanent redirect as well as the existing host/path redirect. Direct `/index.html` and `/landing.html` requests also redirect to the root.
- A descriptive Uzbek title/description, Open Graph URL and locale, social metadata, and factual WebSite/Organization/WebPage/SoftwareApplication JSON-LD.
- `/robots.txt` and `/sitemap.xml` are actual static files excluded from SPA rewrites. The sitemap currently lists the homepage only.
- Sign-in, private workspace and the direct app-shell URL receive `X-Robots-Tag: noindex, follow`. Client metadata also follows route changes. The existing public catalogue and public profile routes remain indexable; they are not part of this homepage sitemap.
- No invented reviews, ratings, usage counts or pricing in structured data. Robots directives do not replace authentication.

## Google Search Console

Code changes make the site crawlable; they cannot force an immediate Google result or ranking. In [Google Search Console](https://search.google.com/search-console), add or open the `anordesk.uz` domain property, verify ownership with the provided DNS TXT record, and submit `https://anordesk.uz/sitemap.xml`. Use URL Inspection on `https://anordesk.uz/`, run the live test and request indexing. Inspect the reported crawl/indexing status rather than repeatedly requesting indexing.

For the URL-prefix property method, the owner's supplied public HTML tag is configured as `PUBLIC_SEO.googleSiteVerification` and emitted in the server-rendered `<head>`. `GOOGLE_SITE_VERIFICATION` in the frontend build environment can add another owner's token without removing the configured tag. The supplied HTML-file method is also served at `/googleb6d57ee9740f3cb6.html`, outside the SPA fallback. These are public ownership proofs, unrelated to Google OAuth client keys. Never commit a Google password or OAuth secret for search verification.

Search Console ownership and submission require the owner's Google account. DNS, live response headers, production protection settings and Google's actual indexing status must be checked in that environment; local tests do not prove the site has been indexed.

### Owner workflow (URL prefix)

1. Open `https://search.google.com/search-console/welcome`, enter `https://anordesk.uz/` under **URL prefix**, then **Continue**.
2. Open **Other verification methods → HTML tag**. Publish the supplied public verification token in the server-rendered homepage's `<head>` and check the live source before clicking **Verify**. This token is unrelated to OAuth client credentials.
3. Once ownership is confirmed, open **Sitemaps** and submit `https://anordesk.uz/sitemap.xml`.
4. Inspect `https://anordesk.uz/` with the top URL Inspection field, use **Test live URL**, then **Request indexing** if eligible. Record the actual result; deployment or verification alone is not an indexing request.

Google's [recrawl documentation](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl) says crawling may take days to weeks and an indexing request does not guarantee inclusion. Repeating requests does not speed up crawling. A Google search that corrects the query to AnyDesk is not an authoritative indexing report; use URL Inspection.

## Verification

Run `npm run build`, `npm run lint`, and `node --test tests/*.mjs`. Preview the build and check `/` with JavaScript disabled, then with account restoration unavailable. Confirm real HTML content, a self canonical, valid structured data, successful static robots/sitemap responses and a separate empty private shell. Check signed-in homepage → Continue → workspace, private session/role guards, and installed entry/login/logout without a landing flash or module download. Layout review covers 320/390/768/1024/1440px.
