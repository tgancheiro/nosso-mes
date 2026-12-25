// Nosso Mês: avisos no celular (Web Push).
// - GET                       devolve a chave pública que o app usa para se inscrever.
// - POST { teste: endpoint }  manda um aviso de teste para aquele aparelho.
// - POST {}                   (agendado, a cada 10 minutos) manda o aviso diário de quem está no horário.
// As chaves de envio são criadas aqui no primeiro uso e ficam na tabela push_chaves,
// que só este programa consegue ler. Escrito sem tipos de propósito: roda igual em Deno e em Node.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const CONTATO = 'https://tgancheiro.github.io/nosso-mes/'
const FUSO_PADRAO = 'America/Sao_Paulo'

// ---------- envio: cifra (RFC 8291) e assinatura (RFC 8292) só com WebCrypto ----------
const enc = new TextEncoder()
const b64u = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64u = (t) => {
  const s = t.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))
}
const junta = (...partes) => {
  const r = new Uint8Array(partes.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of partes) {
    r.set(p, o)
    o += p.length
  }
  return r
}
async function hmac(chave, dados) {
  const k = await crypto.subtle.importKey('raw', chave, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, dados))
}

export async function gerarChaves() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  return {
    publica: b64u(await crypto.subtle.exportKey('raw', par.publicKey)),
    privada: await crypto.subtle.exportKey('jwk', par.privateKey),
  }
}

export async function cabecalhoVapid(endpoint, chaves) {
  const topo = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const corpo = b64u(
    enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTATO })),
  )
  const chave = await crypto.subtle.importKey('jwk', chaves.privada, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const assinatura = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, chave, enc.encode(`${topo}.${corpo}`))
  return `vapid t=${topo}.${corpo}.${b64u(assinatura)}, k=${chaves.publica}`
}

export async function cifrar(texto, p256dh, auth) {
  const doAparelho = deB64u(p256dh)
  const efemero = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const daqui = new Uint8Array(await crypto.subtle.exportKey('raw', efemero.publicKey))
  const chaveDoAparelho = await crypto.subtle.importKey('raw', doAparelho, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const comum = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: chaveDoAparelho }, efemero.privateKey, 256))
  const um = new Uint8Array([1])
  const ikm = await hmac(await hmac(deB64u(auth), comum), junta(enc.encode('WebPush: info\0'), doAparelho, daqui, um))
  const sal = crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmac(sal, ikm)
  const cek = (await hmac(prk, junta(enc.encode('Content-Encoding: aes128gcm\0'), um))).slice(0, 16)
  const nonce = (await hmac(prk, junta(enc.encode('Content-Encoding: nonce\0'), um))).slice(0, 12)
  const chave = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cifrado = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, chave, junta(enc.encode(texto), new Uint8Array([2]))),
  )
  return junta(sal, new Uint8Array([0, 0, 16, 0]), new Uint8Array([daqui.length]), daqui, cifrado)
}

/** Manda um aviso para um aparelho. Devolve o código de resposta do serviço de avisos. */
async function enviar(inscricao, carga, chaves) {
  const resposta = await fetch(inscricao.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await cabecalhoVapid(inscricao.endpoint, chaves),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '43200',
      Urgency: 'normal',
    },
    body: await cifrar(JSON.stringify(carga), inscricao.p256dh, inscricao.auth),
  })
  return resposta.status
}

// ---------- datas e texto ----------
export function agoraEm(fuso) {
  let formato
  try {
    formato = new Intl.DateTimeFormat('en-CA', { timeZone: fuso || FUSO_PADRAO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  } catch {
    formato = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_PADRAO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  }
  const p = Object.fromEntries(formato.formatToParts(new Date()).map((x) => [x.type, x.value]))
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

export function diaSeguinte(dia) {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10)
}

export function reais(v) {
  const [inteiro, cent] = (Math.round(v * 100) / 100).toFixed(2).split('.')
  return `R$ ${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${cent}`
}

/** Monta o aviso a partir dos lançamentos em aberto que vencem amanhã. Sem nada a vencer, devolve null. */
export function montarAviso(lancamentos) {
  const abertos = lancamentos
    .map((l) => ({
      tipo: l.tipo,
      nome: l.pessoa?.nome || l.descricao || l.categoria?.nome || (l.tipo === 'entrada' ? 'Entrada' : 'Saída'),
      falta: Math.round((Number(l.valor) - (l.pagamentos ?? []).reduce((s, p) => s + Number(p.valor), 0)) * 100) / 100,
    }))
    .filter((l) => l.falta > 0.004)
  const pagar = abertos.filter((l) => l.tipo === 'saida')
  const receber = abertos.filter((l) => l.tipo === 'entrada')
  if (abertos.length === 0) return null
  const lista = (itens) => {
    const nomes = itens.slice(0, 3).map((l) => `${l.nome} ${reais(l.falta)}`).join(', ')
    const resto = itens.length > 3 ? ` e mais ${itens.length - 3}` : ''
    const total = itens.length > 1 ? ` (total ${reais(itens.reduce((s, l) => s + l.falta, 0))})` : ''
    return `${nomes}${resto}${total}`
  }
  const linhas = []
  if (pagar.length) linhas.push(`A pagar: ${lista(pagar)}`)
  if (receber.length) linhas.push(`A receber: ${lista(receber)}`)
  const titulo = pagar.length
    ? `Amanhã ${pagar.length === 1 ? 'vence 1 conta' : `vencem ${pagar.length} contas`}`
    : `Amanhã: ${receber.length === 1 ? '1 valor a receber' : `${receber.length} valores a receber`}`
  return { title: titulo, body: linhas.join('\n') }
}

// ---------- programa ----------
const responder = (corpo, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function chavesDeEnvio(banco) {
  const existente = await banco.from('push_chaves').select('publica, privada').eq('id', 1).maybeSingle()
  if (existente.error) throw new Error(existente.error.message)
  if (existente.data) return existente.data
  const novas = await gerarChaves()
  // Se dois pedidos chegarem juntos, só o primeiro grava; os dois leem o mesmo par depois.
  await banco.from('push_chaves').upsert({ id: 1, ...novas }, { onConflict: 'id', ignoreDuplicates: true })
  const lidas = await banco.from('push_chaves').select('publica, privada').eq('id', 1).single()
  if (lidas.error) throw new Error(lidas.error.message)
  return lidas.data
}

async function avisosDoDia(banco, chaves) {
  const inscricoes = await banco.from('avisos_push').select('id, user_id, endpoint, p256dh, auth, horario, fuso, ultimo_envio')
  if (inscricoes.error) throw new Error(inscricoes.error.message)
  const resumo = { inscritos: inscricoes.data.length, noHorario: 0, enviados: 0, semContas: 0, removidos: 0, falhas: 0 }
  for (const i of inscricoes.data) {
    const agora = agoraEm(i.fuso)
    if (String(i.horario).slice(0, 5) > agora.hora) continue
    if (i.ultimo_envio && i.ultimo_envio >= agora.dia) continue
    // Marca primeiro: se dois agendamentos rodarem juntos, só um deles consegue marcar e enviar.
    const marcado = await banco
      .from('avisos_push')
      .update({ ultimo_envio: agora.dia })
      .eq('id', i.id)
      .or(`ultimo_envio.is.null,ultimo_envio.lt.${agora.dia}`)
      .select('id')
    if (marcado.error || marcado.data.length === 0) continue
    resumo.noHorario++
    const membro = await banco.from('membros').select('casa_id').eq('user_id', i.user_id).limit(1).maybeSingle()
    if (membro.error) {
      // Sem permissão de leitura ou banco fora do ar: conta como falha e libera nova tentativa no mesmo dia.
      resumo.falhas++
      resumo.erro = membro.error.message
      await banco.from('avisos_push').update({ ultimo_envio: i.ultimo_envio }).eq('id', i.id)
      continue
    }
    if (!membro.data) continue
    const contas = await banco
      .from('lancamentos')
      .select('tipo, valor, descricao, pessoa:pessoas(nome), categoria:categorias(nome), pagamentos(valor)')
      .eq('casa_id', membro.data.casa_id)
      // Vale o vencimento; lançamento sem vencimento (lançado como pago e depois desmarcado) vale pela data.
      .or(`vencimento.eq.${diaSeguinte(agora.dia)},and(vencimento.is.null,data.eq.${diaSeguinte(agora.dia)})`)
    if (contas.error) {
      resumo.falhas++
      continue
    }
    const aviso = montarAviso(contas.data)
    if (!aviso) {
      resumo.semContas++
      continue
    }
    const status = await enviar(i, { ...aviso, tag: `vence-${diaSeguinte(agora.dia)}` }, chaves).catch(() => 0)
    if (status === 404 || status === 410) {
      await banco.from('avisos_push').delete().eq('id', i.id)
      resumo.removidos++
    } else if (status >= 200 && status < 300) resumo.enviados++
    else resumo.falhas++
  }
  return resumo
}

/** Chave interna do projeto, que o Supabase entrega ao programa. O nome muda conforme a versão das chaves. */
function chaveDoServidor() {
  const direta = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY')
  if (direta) return direta
  const varias = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (varias) {
    try {
      const lidas = JSON.parse(varias)
      const primeira = Array.isArray(lidas) ? lidas[0] : Object.values(lidas)[0]
      if (typeof primeira === 'string') return primeira
      if (primeira && typeof primeira === 'object') return Object.values(primeira).find((v) => typeof v === 'string')
    } catch {
      return varias
    }
  }
  // Só os nomes, nunca os valores: ajuda a descobrir como a chave se chama neste projeto.
  const nomes = Object.keys(Deno.env.toObject()).filter((n) => n.startsWith('SUPABASE_') || n.startsWith('SB_'))
  throw new Error(`Chave interna não encontrada. Variáveis disponíveis: ${nomes.join(', ') || 'nenhuma'}`)
}

if (typeof Deno !== 'undefined')
  Deno.serve(async (pedido) => {
    if (pedido.method === 'OPTIONS') return new Response('ok', { headers: CORS })
    try {
      const banco = createClient(Deno.env.get('SUPABASE_URL'), chaveDoServidor(), { auth: { persistSession: false } })
      const chaves = await chavesDeEnvio(banco)
      if (pedido.method === 'GET') return responder({ chave: chaves.publica })
      const corpo = await pedido.json().catch(() => ({}))
      if (typeof corpo.teste === 'string') {
        const i = await banco.from('avisos_push').select('id, endpoint, p256dh, auth').eq('endpoint', corpo.teste).maybeSingle()
        if (!i.data) return responder({ erro: 'Este aparelho não está inscrito.' }, 404)
        const status = await enviar(i.data, { title: 'Nosso Mês', body: 'Aviso de teste: as notificações estão funcionando neste aparelho.', tag: 'teste' }, chaves)
        if (status === 404 || status === 410) await banco.from('avisos_push').delete().eq('id', i.data.id)
        return responder({ status }, status >= 200 && status < 300 ? 200 : 502)
      }
      return responder(await avisosDoDia(banco, chaves))
    } catch (e) {
      return responder({ erro: e instanceof Error ? e.message : String(e) }, 500)
    }
  })
