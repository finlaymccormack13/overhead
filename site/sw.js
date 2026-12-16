/* Overhead: keeps the map's fixed data (coastlines, borders, contours, water, terrain, airports and the
   route data) so repeat visits don't download it again. Fixed files are matched by path alone, so a new
   deploy doesn't fetch them again. When one of them really changes, bump CACHE below so every visitor
   gets the new copy. Everything else (pages, code, live flights and trains) is fetched fresh each time. */
const CACHE = 'overhead-fixed-1';
const FIXED = /^(data\/(contours\.json|water\.json|airports\.js|cruises\.js|extra_ports\.js|neighbours\.js|terrain\.webp|ocean\.webp|trainlines\.json|places\.json)|vendor\/(countries-(110|50)m\.json|d3\.min\.js|topojson-client\.min\.js)|fonts\/.*)$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  const base = new URL(self.registration.scope).pathname;          // the folder the site is served from
  const rel = u.pathname.startsWith(base) ? u.pathname.slice(base.length) : u.pathname;
  if (FIXED.test(rel)) {
    const key = new Request(base + rel);                           // the version query is ignored for fixed files
    e.respondWith(caches.open(CACHE).then(c => c.match(key).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok) c.put(key, r.clone());
      return r;
    }))));
    return;
  }
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));   // network first, cache if offline
});
