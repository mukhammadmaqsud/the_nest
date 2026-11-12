import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { PUBLIC_SEO } from '../src/lib/publicSeo.ts';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const home = read('../dist/index.html');
const shell = read('../dist/app-shell.html');
const config = JSON.parse(read('../vercel.json'));
const fallback = config.rewrites.at(-1);
const matchesFallback = new RegExp('^' + fallback.source.replace(':path', '') + '$');

// A crawler must receive the actual page without executing JavaScript.
assert.ok(home.includes('id="landing-static"') && home.includes('id="faq"'));
assert.match(home, /<h1 id="landing-title"><span>AnorDesk<\/span>/);
assert.ok(home.includes('<title>AnorDesk — mustaqil o‘rganish platformasi</title>'));
assert.ok(home.includes('<link rel="canonical" href="https://anordesk.uz/"'));
assert.ok(home.includes('<meta name="robots" content="index, follow"'));
assert.ok(home.includes(`<meta name="google-site-verification" content="${PUBLIC_SEO.googleSiteVerification}"`), 'ownership verification must be present in server-rendered HTML');
assert.equal(read('../dist/googleb6d57ee9740f3cb6.html').trim(), 'google-site-verification: googleb6d57ee9740f3cb6.html', 'Google file verification must serve the exact supplied proof');
const structured = JSON.parse(home.match(/<script id="anordesk-structured-data" type="application\/ld\+json">(.*?)<\/script>/s)[1]);
assert.ok(structured['@graph'].some(item => item['@type'] === 'WebSite' && item.url === 'https://anordesk.uz/'));
const website = structured['@graph'].find(item => item['@type'] === 'WebSite');
assert.equal(website.name, 'AnorDesk');
assert.deepEqual(website.alternateName, ['AnorDesk.uz', 'Anor Desk']);
const manifest = JSON.parse(read('../dist/.vite/manifest.json'));
const landing = manifest['src/modules/landing/LandingPage.tsx'];
const inlineStyles = home.match(/<style id="landing-styles">(.*?)<\/style>/s)?.[1];
assert.ok(inlineStyles && home.indexOf('<style id="landing-styles">') < home.indexOf('</head>'), 'the first public paint has its styles before any body content');
for (const file of landing.css) assert.ok(inlineStyles.includes(read('../dist/' + file)), 'compiled public styles arrive with HTML without waiting for JavaScript or a CSS request');
assert.equal(matchesFallback.test('/'), false, 'Vercel must serve the public index at the root');
assert.equal(read('../dist/landing.html'), home, 'legacy alias retains the same canonical public content');
for (const source of ['/index.html', '/landing.html']) {
  assert.ok(config.redirects.some(rule => rule.source === source && rule.destination === 'https://anordesk.uz/' && rule.permanent), `${source}: duplicate HTML entry consolidates to the public root`);
}
assert.ok(config.redirects.some(rule => rule.source === '/' && rule.has?.some(condition => condition.type === 'host' && condition.value === 'www.anordesk.uz') && rule.destination === 'https://anordesk.uz/' && rule.permanent), 'www root needs an explicit canonical redirect');

// A direct private entry must not download or briefly display landing content.
assert.equal(fallback.destination, '/app-shell.html');
assert.ok(shell.includes('<div id="root"></div>'));
assert.ok(shell.includes('<meta name="robots" content="noindex, follow"'));
assert.ok(!/landing-static|landing-bootstrap|landing-styles|anordesk-structured-data|rel="canonical"/.test(shell));
for (const path of ['/auth', '/app', '/app/norpad', '/teacher', '/chat', '/u/study.notes']) {
  assert.equal(matchesFallback.test(path), true, `${path}: use the private SPA shell`);
}
for (const path of ['/', '/index.html', '/app-shell.html', '/landing.html', '/googleb6d57ee9740f3cb6.html', '/assets/app.js', '/landing/tour-mobile.mp4', '/api/auth/google/config/', '/media/avatar.webp', '/robots.txt', '/sitemap.xml', '/manifest.webmanifest', '/app-sw.js']) {
  assert.equal(matchesFallback.test(path), false, `${path}: never rewrite public files or backend traffic to the shell`);
}

// Browsers/crawlers keep public HTML; native app windows redirect before paint.
const bootstrap = home.match(/<script id="landing-bootstrap">(.*?)<\/script>/s)[1];
for (const mode of ['browser', 'standalone', 'ios', 'remembered']) {
  const appended = [], redirects = [];
  const document = { documentElement: { dataset: {} }, head: { append: item => appended.push(item) }, createElement: () => ({}) };
  vm.runInNewContext(bootstrap, {
    document, navigator: { standalone: mode === 'ios' },
    matchMedia: () => ({ matches: mode === 'standalone' }),
    location: { replace: path => redirects.push(path) },
    sessionStorage: { getItem: () => mode === 'remembered' ? '1' : null },
  });
  if (['standalone','ios'].includes(mode)) {
    assert.deepEqual(redirects, ['/app?launch=installed']);
    assert.equal(document.documentElement.dataset.appRuntime, 'installed');
    assert.ok(appended.some(item => item.textContent?.includes('#landing-static{display:none}')));
    assert.ok(!appended.some(item => item.rel === 'stylesheet' || item.rel === 'modulepreload'), 'app must not preload public CSS or JS');
  } else {
    assert.equal(redirects.length, 0);
    assert.ok(!appended.some(item => item.rel === 'stylesheet'), 'public styling is already in the HTML and never depends on bootstrap-created links');
    assert.ok(appended.some(item => item.rel === 'modulepreload'));
    for (const item of appended) assert.ok(existsSync(new URL('../dist' + item.href, import.meta.url)));
    assert.equal(document.documentElement.dataset.appRuntime, undefined);
  }
}
console.log('PASS: styled public HTML before JavaScript/CSS requests, installed private entry before paint, private shell isolation and genuine search metadata');
