// Al publicar cambios hay que subir la VERSION: así el móvil descarga todos los archivos juntos y nunca mezcla viejos y nuevos.
const VERSION = 'app-1'
const ARCHIVOS = ['./', 'app.js', 'logica.js', 'estilo.css', 'archivo.woff2', 'icono.svg', 'icono-192.png', 'manifest.webmanifest']

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())))

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('app-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())))

self.addEventListener('fetch', e => {
  if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin)
    e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r ?? fetch(e.request)))
})
