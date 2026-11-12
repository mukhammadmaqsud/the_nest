import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const root = process.cwd();
const server = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const escape = value => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
try {
  const { renderPublicLanding, PUBLIC_SEO: seo, PUBLIC_STRUCTURED_DATA: structured } = await server.ssrLoadModule('/src/modules/landing/prerender.ts');
  const content = renderPublicLanding();
  assert.ok(content.includes('id="landing-main"') && /<h1 id="landing-title"><span>AnorDesk<\/span>/.test(content));
  let document = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  assert.ok(document.includes('<div id="root"></div>'), 'Keep the private SPA shell separate from the public HTML');
  // Vercel serves index.html for / before fallback rewrites. Keep the private
  // shell under its own name so crawlers receive the complete public page.
  await writeFile(resolve(root, 'dist/app-shell.html'), document.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, follow" />'));
  const manifest = JSON.parse(await readFile(resolve(root, 'dist/.vite/manifest.json'), 'utf8'));
  const assets = new Set();
  const visited = new Set();
  function includeStatic(key) {
    if (visited.has(key)) return;
    visited.add(key);
    const item = manifest[key];
    assert.ok(item, `Missing offline entry: ${key}`);
    assets.add('/' + item.file);
    for (const file of [...(item.css ?? []), ...(item.assets ?? [])]) assets.add('/' + file);
    for (const dependency of item.imports ?? []) includeStatic(dependency);
  }
  includeStatic('index.html');
  const version = JSON.parse(await readFile(resolve(root, 'dist/app-version.json'), 'utf8')).version;
  const worker = (await readFile(resolve(root, 'public/app-sw.js'), 'utf8'))
    .replace('__ANORDESK_OFFLINE_VERSION__', version)
    .replace('/* ANORDESK_OFFLINE_ASSETS */ []', JSON.stringify([...assets]));
  await writeFile(resolve(root, 'dist/app-sw.js'), worker);
  const landing = manifest['src/modules/landing/LandingPage.tsx'];
  assert.ok(landing?.file && landing.css?.length, 'Public page must have its real production CSS and module');
  document = document.replace('<div id="root"></div>', `<div id="root"><div id="landing-static">${content}</div></div>`)
    .replace(/<title>.*?<\/title>/, `<title>${escape(seo.title)}</title>`)
    .replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="index, follow" />')
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escape(seo.description)}" />`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${escape(seo.title)}" />`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${escape(seo.description)}" />`);
  // Only the public root receives this bootstrap. Browsers and crawlers keep
  // its real HTML; installed windows switch to private entry before first paint.
  const bootstrap = `<script id="landing-bootstrap">(()=>{if(navigator.standalone===true||matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches){document.documentElement.dataset.appRuntime='installed';const hidden=document.createElement('style');hidden.textContent='#landing-static{display:none}';document.head.append(hidden);location.replace('/app?launch=installed');return}const preload=document.createElement('link');preload.rel='modulepreload';preload.href='/${landing.file}';document.head.append(preload)})();</script>`;
  // The prerendered page can paint before dynamically inserted CSS arrives.
  // Include its small, compiled stylesheet in the public HTML so that its first
  // paint is styled even while JavaScript or the later CSS request is delayed.
  // Private entries were already written above and never receive these styles.
  const styles = (await Promise.all(landing.css.map(file => readFile(resolve(root, 'dist', file), 'utf8')))).join('\n').replace(/<\/style/gi, '<\\/style');
  const verifications = [...new Set([process.env.GOOGLE_SITE_VERIFICATION, seo.googleSiteVerification].filter(Boolean))];
  const extra = [
    `<link rel="canonical" href="${seo.url}" />`,
    `<meta property="og:url" content="${seo.url}" />`,
    '<meta property="og:locale" content="uz_UZ" />',
    '<meta name="twitter:card" content="summary" />',
    `<meta name="twitter:title" content="${escape(seo.title)}" />`,
    `<meta name="twitter:description" content="${escape(seo.description)}" />`,
    `<meta name="twitter:image" content="${escape(seo.image)}" />`,
    ...verifications.map(verification => `<meta name="google-site-verification" content="${escape(verification)}" />`),
    `<script id="anordesk-structured-data" type="application/ld+json">${JSON.stringify(structured).replaceAll('<', '\\u003c')}</script>`,
    bootstrap,
    `<style id="landing-styles">${styles}</style>`,
  ].join('\n    ');
  document = document.replace('</head>', `${extra}\n  </head>`);
  await Promise.all(['index.html', 'landing.html'].map(file => writeFile(resolve(root, 'dist', file), document)));
  console.log('Public index.html prerendered; private routes use app-shell.html.');
} finally { await server.close(); }
