const CACHE = 'luach-34f9593b72', ARCHIVOS = ["./", "LICENCIA.txt", "app.js", "apple-touch-icon.png", "engine.js", "fonts.css", "frank-ruhl-libre-hebrew-400-normal.woff2", "frank-ruhl-libre-hebrew-500-normal.woff2", "frank-ruhl-libre-latin-400-normal.woff2", "frank-ruhl-libre-latin-500-normal.woff2", "icon-192.png", "icon-512.png", "index.html", "inter-tight-latin-400-normal.woff2", "inter-tight-latin-500-normal.woff2", "inter-tight-latin-600-normal.woff2", "inter-tight-latin-700-normal.woff2", "inter-tight-latin-ext-400-normal.woff2", "inter-tight-latin-ext-500-normal.woff2", "inter-tight-latin-ext-600-normal.woff2", "inter-tight-latin-ext-700-normal.woff2", "manifest.webmanifest", "oswald-latin-600-normal.woff2", "oswald-latin-ext-600-normal.woff2", "pwa.js", "storage.js", "styles.css", "vendor-hebcal.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('luach-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'activar') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? c.match('index.html') : null) || fetch(e.request))));
});
/* Notificaciones: llegan sin contenido desde el servidor; el texto es siempre el mismo y no muestra nada íntimo. */
self.addEventListener('push', e => e.waitUntil(self.registration.showNotification('Luach', { body: 'Tenés un recordatorio. Abrí la app para verlo.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'luach' , renotify: true })));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./'))); });
