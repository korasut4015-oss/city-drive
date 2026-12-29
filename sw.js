// Latest version when online, saved copy when there is no signal.
const CACHE = 'city-drive', FILES = ['./', 'config.js', 'logos.js', 'trip.js', 'car.js', 'three.min.js', 'city.bin', 'scene-space.jpg', 'scene-dusk.jpg', 'cameras.json', 'cameras-osm.json', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png',
  'fonts/line-seed-sans-th-thai-400-normal.woff2', 'fonts/line-seed-sans-th-thai-800-normal.woff2', 'fonts/line-seed-sans-th-latin-400-normal.woff2', 'fonts/line-seed-sans-th-latin-800-normal.woff2', 'fonts/pattaya-thai-400-normal.woff2', 'fonts/pattaya-latin-400-normal.woff2', 'fonts/bai-jamjuree-thai-500-normal.woff2', 'fonts/bai-jamjuree-latin-500-normal.woff2', 'fonts/bai-jamjuree-thai-700-normal.woff2', 'fonts/bai-jamjuree-latin-700-normal.woff2', 'fonts/fahkwang-thai-500-normal.woff2', 'fonts/fahkwang-latin-500-normal.woff2', 'fonts/fahkwang-thai-700-normal.woff2', 'fonts/fahkwang-latin-700-normal.woff2', 'fonts/fahkwang-thai-700-italic.woff2', 'fonts/fahkwang-latin-700-italic.woff2', 'fonts/chonburi-thai-400-normal.woff2', 'fonts/chonburi-latin-400-normal.woff2', 'fonts/pridi-thai-400-normal.woff2', 'fonts/pridi-latin-400-normal.woff2', 'fonts/pridi-thai-600-normal.woff2', 'fonts/pridi-latin-600-normal.woff2', 'fonts/sriracha-thai-400-normal.woff2', 'fonts/sriracha-latin-400-normal.woff2', 'fonts/chakra-petch-latin-500-normal.woff2', 'fonts/chakra-petch-latin-700-normal.woff2', 'fonts/chakra-petch-thai-500-normal.woff2', 'fonts/chakra-petch-thai-700-normal.woff2', 'fonts/k2d-latin-500-normal.woff2', 'fonts/k2d-latin-700-normal.woff2', 'fonts/k2d-thai-500-normal.woff2', 'fonts/k2d-thai-700-normal.woff2', 'fonts/kanit-latin-400-normal.woff2', 'fonts/kanit-latin-600-italic.woff2', 'fonts/kanit-latin-600-normal.woff2', 'fonts/kanit-thai-400-normal.woff2', 'fonts/kanit-thai-600-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request, { signal: AbortSignal.timeout(4000) });
      if (r.ok) await cache.put(e.request, r.clone());
      return r;
    } catch { return (await cache.match(e.request, { ignoreSearch: true })) || Response.error() }
  })());
});
