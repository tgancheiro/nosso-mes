const CACHE = 'nosso-mes-v1'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  // Só arquivos do próprio app; nada do Supabase passa por aqui.
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return
  e.respondWith(
    fetch(e.request)
      .then((resposta) => {
        const copia = resposta.clone()
        caches.open(CACHE).then((c) => c.put(e.request, copia))
        return resposta
      })
      .catch(() => caches.match(e.request).then((r) => r ?? caches.match('./'))),
  )
})
