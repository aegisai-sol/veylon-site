// Always show the newest published site. GitHub Pages lets the browser reuse a page for 10 minutes;
// this asks the server "did it change?" on every request, so nobody has to clear their cache.
// Downloads and other sites (node APIs) are left untouched.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range') || u.pathname.includes('/downloads/')) return;
  e.respondWith(fetch(r, {cache: 'no-cache'}).catch(() => fetch(r)));
});
