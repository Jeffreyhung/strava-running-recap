/* Offline support. The page itself is fetched network-first, so a new deploy
   shows up on the next online visit and the cached copy is only the fallback.
   Fonts never change at a given URL, so they are served cache-first.
   FONTS must stay identical to the stylesheet href in index.html. */
const CACHE = 'recap-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
const FONTS = 'https://fonts.googleapis.com/css2?family=Figtree:wght@500;700;800&family=Inter:wght@300;400;700;800&display=swap';
const FONT_HOST = /^fonts\.(googleapis|gstatic)\.com$/;

/* The first visit loads its fonts before this worker controls the page, so
   fetch the stylesheet and every font file it names here. Best effort: a
   failure leaves the fonts uncached but does not block the install. */
async function cacheFonts(cache) {
  try {
    const res = await fetch(FONTS);
    if (!res.ok) return;
    await cache.put(FONTS, res.clone());
    const urls = [...(await res.text()).matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
    await Promise.allSettled([...new Set(urls)].map(u => cache.add(u)));
  } catch (e) {}
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all([c.addAll(SHELL), cacheFonts(c)]))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(caches.open(CACHE).then(async c => {
      try {
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      } catch (err) {
        const hit = await c.match(req, { ignoreSearch: true });
        if (hit) return hit;
        throw err;
      }
    }));
  } else if (FONT_HOST.test(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
  }
});
