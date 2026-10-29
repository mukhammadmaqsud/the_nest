// Cache only the public app shell and build-listed static assets. Never cache
// API responses, tokens, account data, photos or messages. The build injects
// the exact immutable asset list; development modules remain uncached.
const VERSION = '__ANORDESK_OFFLINE_VERSION__';
const ASSETS = /* ANORDESK_OFFLINE_ASSETS */ [];
const CACHE = 'anordesk-shell-' + VERSION;
const STATIC = new Set(['/app-shell.html', ...ASSETS]);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    if (VERSION.startsWith('__')) return;
    const cache = await caches.open(CACHE);
    try {
      await cache.addAll([...STATIC].map(path => new Request(path, { credentials: 'omit', cache: 'reload', redirect: 'error' })));
    } catch (error) {
      await caches.delete(CACHE);
      throw error; // An incomplete new release never replaces the working worker.
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => event.waitUntil((async () => {
  // Retain the previous release for tabs still running its hashed modules.
  const old = (await caches.keys()).filter(name => name.startsWith('anordesk-shell-') && name !== CACHE);
  await Promise.all(old.slice(0, -1).map(name => caches.delete(name)));
  await self.clients.claim();
})()));

function unavailable() {
  return new Response('<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AnorDesk</title><body style="margin:0;min-height:100dvh;display:grid;place-items:center;background:#0c080b;color:#f4f4f5;font-family:system-ui"><main style="padding:28px;text-align:center;max-width:360px"><h1 style="font-size:24px">AnorDesk</h1><p style="color:#aaa;line-height:1.8">Internet aloqasini tekshiring. Offline foydalanish uchun ilovani shu qurilmada bir marta internet bilan oching.</p><a href="/app" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#be123c;color:white;text-decoration:none">Qayta urinish</a></main></body></html>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method && request.method !== 'GET') return;
  if (url.origin !== self.location.origin || /^\/(api|media|chat)(?:\/|$)/.test(url.pathname)) return;
  if (request.mode === 'navigate') {
    const privateEntry = /^\/(app|auth|norpad|timer|profile)(?:\/|$)/.test(url.pathname) && url.pathname !== '/auth/reset';
    event.respondWith(fetch(request, { cache: 'no-store' }).catch(async () => {
      if (privateEntry) return (await caches.open(CACHE)).match('/app-shell.html').then(response => response || unavailable());
      return unavailable();
    }));
  } else if (STATIC.has(url.pathname) && !url.search) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(url.pathname);
      if (saved) return saved;
      return fetch(request); // Never store an unexpected/authenticated response.
    })());
  }
});

// A completion notification always opens the real Timer route. Existing app
// windows navigate through React, preserving unsent notes and offline drafts.
self.addEventListener('notificationclick', event => {
  if (event.notification.data?.kind !== 'timer') return;
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = windows.find(client => {
      const url = new URL(client.url);
      return url.origin === self.location.origin && (/^\/app(?:\/|$)/.test(url.pathname) || url.pathname === '/profile');
    });
    if (app) { await app.focus(); app.postMessage({ type: 'ANORDESK_TIMER_OPEN' }); }
    else await self.clients.openWindow('/app/timer');
  })());
});
