// Store only visited public pages and storefront assets. The API controls its own caching.
const CACHE = 'tyrelink-storefront-v4';
const PUBLIC_PAGE = /^\/(?:$|(?:shop|about|faq|contact|tools)\/?$|(?:product|category)\/[a-z0-9-]+\/?$)/;
const ASSET = /^\/(?:_astro\/|images\/|branding\/|hero-tyre\.(?:webp|png)$|favicon\.)/;

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('tyrelink-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.search ||
      req.headers.has('Authorization') || req.headers.has('Range') || req.cache === 'no-store') return;

  const page = req.mode === 'navigate' && PUBLIC_PAGE.test(url.pathname);
  if (!page && !ASSET.test(url.pathname)) return;
  const immutable = url.pathname.startsWith('/_astro/');
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (immutable) {
      const hit = await cache.match(req);
      if (hit) return hit;
    }
    let response;
    try {
      response = await fetch(req);
    } catch {
      return (await cache.match(req)) || Response.error();
    }
    const policy = response.headers.get('Cache-Control') || '';
    if (response.status === 200 && !response.redirected && !/private|no-store/i.test(policy)) {
      const copy = response.clone();
      event.waitUntil((async () => {
        await cache.put(req, copy);
        const keys = await cache.keys();
        await Promise.all(keys.slice(0, Math.max(0, keys.length - 140)).map(key => cache.delete(key)));
      })().catch(() => {}));
    } else if (response.status === 404 || response.status === 410 || /private|no-store/i.test(policy)) {
      event.waitUntil(cache.delete(req));
    }
    return response;
  })());
});
