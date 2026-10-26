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
  assert.ok(content.includes('id="landing-main"') && content.includes('Dars qilishdagi xaosni unuting.'));
  let document = await readFile(resolve(root, 'dist/index.html'), 'utf8');
  assert.ok(document.includes('<div id="root"></div>'), 'Keep the private SPA shell separate from the public HTML');
  // Vercel serves index.html for / before fallback rewrites. Keep the private
  // shell under its own name so crawlers receive the complete public page.
  await writeFile(resolve(root, 'dist/app-shell.html'), document.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex, follow" />'));
  const manifest = JSON.parse(await readFile(resolve(root, 'dist/.vite/manifest.json'), 'utf8'));
  const landing = manifest['src/modules/landing/LandingPage.tsx'];
  assert.ok(landing?.file && landing.css?.length, 'Public page must have its real production CSS and module');
  document = document.replace('<div id="root"></div>', `<div id="root"><div id="landing-static">${content}</div></div>`)
    .replace(/<title>.*?<\/title>/, `<title>${escape(seo.title)}</title>`)
    .replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="index, follow" />')
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${escape(seo.description)}" />`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${escape(seo.title)}" />`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${escape(seo.description)}" />`);
  // Installed windows may navigate to /, but must never flash the public page
  // or download its CSS/module. Ordinary browser visitors get the prerender.
  const bootstrap = `<script id="landing-bootstrap">(()=>{let app=navigator.standalone===true||matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches;try{app=app||sessionStorage.getItem('anordesk:installed-window')==='1'}catch{}if(app){document.documentElement.dataset.appRuntime='installed';return}for(const href of ${JSON.stringify(landing.css)}){const link=document.createElement('link');link.rel='stylesheet';link.href='/'+href;document.head.append(link)}const preload=document.createElement('link');preload.rel='modulepreload';preload.href='/${landing.file}';document.head.append(preload)})();</script>`;
  const styles = landing.css.map(file => `<link rel="stylesheet" href="/${file}" />`).join('');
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
    '<style>html[data-app-runtime="installed"] #landing-static{display:none}</style>',
    bootstrap,
    `<noscript>${styles}</noscript>`,
  ].join('\n    ');
  document = document.replace('</head>', `${extra}\n  </head>`);
  await Promise.all(['index.html', 'landing.html'].map(file => writeFile(resolve(root, 'dist', file), document)));
  console.log('Public index.html prerendered; private routes use app-shell.html.');
} finally { await server.close(); }
