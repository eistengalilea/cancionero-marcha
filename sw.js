const V = 'cm-23';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/music.js', 'js/i18n.js', 'js/config.js', 'js/brand.js', 'js/tools.js', 'js/play.js', 'js/hoja.js', 'data/canciones.json', 'fonts/montserrat.woff2', 'fonts/montserrat-italic.woff2', 'fonts/roboto.woff2', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// Primero la red (para ver siempre la última versión) y, sin conexión, la copia guardada.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.headers.has('range') || /\/(audios|videos)\//.test(e.request.url)) return; // los audios y vídeos no se guardan: ocupan demasiado
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(V).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
