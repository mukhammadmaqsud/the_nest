// Network-only navigation. Never store account data, API responses or tokens.
// The Messenger worker keeps its more specific /chat scope.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.mode !== 'navigate' || url.origin !== self.location.origin || /^\/(api|media|chat)(?:\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(() => new Response('<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AnorDesk</title><body style="margin:0;min-height:100dvh;display:grid;place-items:center;background:#0c080b;color:#f4f4f5;font-family:system-ui"><main style="padding:28px;text-align:center;max-width:360px"><h1 style="font-size:24px">AnorDesk</h1><p style="color:#aaa;line-height:1.8">Internet aloqasini tekshiring.<br>Check your internet connection.</p><a href="/app" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#be123c;color:white;text-decoration:none">Qayta urinish / Retry</a></main></body></html>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })));
});
