// =====================================================
// DIA A DIA · Service worker (funcionar sin internet)
// - La app (HTML, JS, CSS, íconos, fuentes) se guarda en el dispositivo.
// - Cada consulta a la base de datos guarda su última respuesta:
//   con internet se trae lo nuevo; sin internet se muestra lo último que se vio.
// Cambia VERSION cuando quieras forzar que todos bajen la app nueva.
// =====================================================
const VERSION = 'v10'
const APP = 'dia-app-' + VERSION
const DATOS = 'dia-datos'
const INICIO = new URL('./', self.registration.scope).href
const INDEX = new URL('./index.html', self.registration.scope).href

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(APP)
      .then(c => c.addAll([INICIO, './manifest.webmanifest', './icono-192.png', './icono-512.png']))
      .catch(() => {})
  )
  self.skipWaiting()
})

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k.startsWith('dia-app-') && k !== APP).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Inicio de sesión y archivos (audios / dibujos) siempre van directo a internet
  if (url.pathname.includes('/auth/') || url.pathname.includes('/storage/')) return

  // Datos (Supabase): primero internet, si falla la copia guardada
  if (url.pathname.includes('/rest/v1/')) {
    e.respondWith(primeroRed(req, DATOS))
    return
  }

  // Abrir la app: primero internet, si falla la app guardada
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(r => { const copia = r.clone(); caches.open(APP).then(c => c.put(INICIO, copia)); return r })
        .catch(async () => (await caches.match(INICIO)) || (await caches.match(INDEX)) || Response.error())
    )
    return
  }

  // Archivos de la app y fuentes: copia guardada y se actualiza por detrás
  if (url.origin === self.location.origin || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(guardadoYActualiza(req))
  }
})

async function primeroRed(req, nombre) {
  const cache = await caches.open(nombre)
  try {
    const r = await fetch(req)
    if (r.ok) cache.put(req, r.clone())
    return r
  } catch {
    const guardada = await cache.match(req)
    if (guardada) return guardada
    throw new TypeError('Failed to fetch')
  }
}

async function guardadoYActualiza(req) {
  const cache = await caches.open(APP)
  const guardada = await cache.match(req)
  const red = fetch(req)
    .then(r => { if (r.ok || r.type === 'opaque') cache.put(req, r.clone()); return r })
    .catch(() => guardada)
  return guardada || red
}