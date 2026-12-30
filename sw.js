// Works offline. Network first, so an update shows as soon as the phone is online. Raise V when the file list changes.
const V = 'tea-v11', FILES = ['./', 'index.html', 'style.css', 'teas.js', 'engine.js', 'link.js', 'card.js', 'zh.js', 'lang.js', 'app.js', 'privacy.html', 'privacy-zh-hant.html', 'privacy-zh-hans.html', 'fonts/figtree.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('tea-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && !new URL(e.request.url).search) { const copy = r.clone(); e.waitUntil(caches.open(V).then(c => c.put(e.request, copy))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
