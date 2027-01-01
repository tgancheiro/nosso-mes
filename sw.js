const CACHE = 'nosso-mes-v1'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()),
  )
})

const guardar = (pedido, resposta) => {
  if (resposta.ok) {
    const copia = resposta.clone()
    caches.open(CACHE).then((c) => c.put(pedido, copia))
  }
  return resposta
}
const doCache = (pedido) => caches.match(pedido).then((r) => r ?? caches.match('./'))

// Busca na rede; se ela demorar mais que o limite (ou falhar), entrega a cópia guardada no aparelho.
function redeComLimite(pedido, limite) {
  // 'no-cache': confere com o servidor se a página mudou, em vez de confiar na cópia que o navegador
  // guarda por 10 minutos. Sem isso, uma versão recém-publicada demorava a aparecer.
  const rede = fetch(pedido.url, { cache: 'no-cache' }).then((r) => guardar(pedido, r))
  return new Promise((entregar) => {
    let entregue = false
    const uma = (r) => {
      if (!entregue && r) {
        entregue = true
        entregar(r)
      }
    }
    const relogio = setTimeout(() => doCache(pedido).then(uma), limite)
    rede.then((r) => {
      clearTimeout(relogio)
      uma(r)
    }).catch(() => {
      clearTimeout(relogio)
      doCache(pedido).then((r) => uma(r ?? Response.error()))
    })
  })
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  // Só arquivos do próprio app; nada do Supabase passa por aqui.
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return
  // Arquivos em /assets têm o conteúdo no nome: uma vez baixados, nunca mudam. Vêm direto do aparelho.
  if (url.pathname.includes('/assets/')) {
    e.respondWith(caches.match(e.request).then((r) => r ?? fetch(e.request).then((n) => guardar(e.request, n))))
    return
  }
  // A página e o resto: tenta a rede por até 1,5 segundo, para pegar versão nova; senão abre com o que já tem.
  e.respondWith(redeComLimite(e.request, 1500))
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
