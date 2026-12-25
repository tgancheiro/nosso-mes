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

// Avisos: mostra a notificação que chega do servidor.
self.addEventListener('push', (e) => {
  let dados = {}
  try {
    dados = e.data ? e.data.json() : {}
  } catch {
    dados = { body: e.data ? e.data.text() : '' }
  }
  e.waitUntil(
    self.registration.showNotification(dados.title || 'Nosso Mês', {
      body: dados.body || '',
      tag: dados.tag,
      icon: './icone-192.png',
      badge: './icone-192.png',
    }),
  )
})

// Tocar na notificação abre o app (ou traz para a frente, se já estiver aberto).
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      const aberta = janelas.find((j) => j.url.startsWith(self.registration.scope))
      return aberta ? aberta.focus() : self.clients.openWindow(self.registration.scope)
    }),
  )
})
