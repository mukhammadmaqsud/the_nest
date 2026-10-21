// Only a navigation fallback. Never cache messages, API responses, photos,
// tokens or account data; authenticated resources always use the network.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.mode !== 'navigate' || url.origin !== self.location.origin || !/^\/chat(?:\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(event.request, { cache: 'no-store' }).catch(() => new Response('<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AnorDesk Messenger</title><body style="margin:0;min-height:100dvh;display:grid;place-items:center;background:#101012;color:#ddd;font-family:system-ui"><main style="padding:32px;text-align:center;max-width:360px"><h1 style="font-size:24px">AnorDesk Messenger</h1><p style="color:#999;line-height:1.8">Internet aloqasini tekshiring.<br>Check your internet connection.</p><a href="/chat" style="display:inline-block;padding:14px 24px;border-radius:14px;background:#333;color:white;text-decoration:none">Qayta urinish / Retry</a></main></body></html>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })));
});
