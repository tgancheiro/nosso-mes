// Nosso Mês: backup automático no Google Drive.
// - POST {}  (agendado, de hora em hora)  grava no Drive de cada casa conectada, só se algo mudou.
// - POST { acao } com o login da pessoa:
//     estado       diz se o backup está ligado e quando foi o último
//     iniciar      devolve o endereço do Google para a pessoa autorizar
//     concluir     recebe o código que o Google devolveu, guarda a autorização e faz o primeiro backup
//     agora        faz um backup na hora (com rótulo opcional, ex.: antes de restaurar)
//     listar       lista os backups guardados no Drive
//     baixar       devolve o conteúdo de um backup, para restaurar
//     desconectar  desfaz a autorização (os arquivos continuam no Drive)
// A autorização dá acesso só aos arquivos criados por este programa (escopo drive.file), não ao resto do Drive.
// Precisa de dois segredos no Supabase: GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET.
// Escrito sem tipos de propósito, como o programa de avisos.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
// Só estes endereços podem receber a pessoa de volta depois da autorização.
const RETORNOS = ['https://tgancheiro.github.io/nosso-mes/', 'http://localhost:5173/']
const ESCOPO = 'https://www.googleapis.com/auth/drive.file'
const PASTA = 'Nosso Mês - Backup'
const FUSO = 'America/Sao_Paulo'
const GUARDAR = 30 // backups diários mantidos no Drive
const TABELAS = ['pessoas', 'categorias', 'lancamentos', 'pagamentos', 'caixinhas', 'aportes', 'saldos']
const DIARIO = /^nosso-mes-\d{4}-\d{2}-\d{2}\.json$/

const responder = (corpo, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

class Aviso extends Error {}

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
  throw new Error('Chave interna não encontrada.')
}

const google = () => ({ id: Deno.env.get('GOOGLE_CLIENT_ID'), segredo: Deno.env.get('GOOGLE_CLIENT_SECRET') })

function agoraLocal() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  )
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}${p.minute}` }
}

// ---------- Google ----------

async function pedirToken(campos) {
  const g = google()
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: g.id, client_secret: g.segredo, ...campos }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    if (j.error === 'invalid_grant') throw new Aviso('A autorização do Google Drive venceu ou foi retirada. Conecte de novo.')
    throw new Error(`Google recusou a autorização (${j.error || r.status}).`)
  }
  return j
}

async function drive(token, caminho, opcoes = {}) {
  const r = await fetch(`https://www.googleapis.com/${caminho}`, {
    ...opcoes,
    headers: { Authorization: `Bearer ${token}`, ...(opcoes.headers || {}) },
  })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`Google Drive respondeu ${r.status} em ${caminho.split('?')[0]}.`)
  return r.status === 204 ? {} : r
}

async function pastaDoBackup(token, pastaId) {
  if (pastaId) {
    const r = await drive(token, `drive/v3/files/${pastaId}?fields=id,trashed`)
    if (r && !(await r.json()).trashed) return pastaId
  }
  const r = await drive(token, 'drive/v3/files?fields=id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: PASTA, mimeType: 'application/vnd.google-apps.folder' }),
  })
  return (await r.json()).id
}

async function arquivosDaPasta(token, pastaId) {
  const q = encodeURIComponent(`'${pastaId}' in parents and trashed = false`)
  const r = await drive(token, `drive/v3/files?q=${q}&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime desc&pageSize=200`)
  return r ? (await r.json()).files || [] : []
}

async function gravarArquivo(token, pastaId, nome, texto, existentes) {
  const igual = existentes.find((a) => a.name === nome)
  if (igual) {
    await drive(token, `upload/drive/v3/files/${igual.id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: texto,
    })
    return
  }
  const limite = 'nossomes' + crypto.randomUUID().replace(/-/g, '')
  const corpo =
    `--${limite}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: nome, parents: [pastaId], mimeType: 'application/json' }) +
    `\r\n--${limite}\r\nContent-Type: application/json\r\n\r\n${texto}\r\n--${limite}--`
  await drive(token, 'upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${limite}` },
    body: corpo,
  })
}

// ---------- backup de uma casa ----------

async function lerTabela(banco, tabela, casaId) {
  const linhas = []
  for (let inicio = 0; ; inicio += 1000) {
    const r = await banco.from(tabela).select('*').eq('casa_id', casaId).order('id').range(inicio, inicio + 999)
    if (r.error) throw new Error(`Não consegui ler ${tabela}: ${r.error.message}`)
    linhas.push(...r.data)
    if (r.data.length < 1000) return linhas
  }
}

async function marcaDe(texto) {
  const resumo = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(resumo)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Faz o backup de uma casa. Sem `forcar`, só grava se os dados mudaram desde o último. */
async function fazerBackup(banco, linha, { forcar = false, rotulo = '' } = {}) {
  const tabelas = {}
  for (const t of TABELAS) tabelas[t] = await lerTabela(banco, t, linha.casa_id)
  const marca = await marcaDe(JSON.stringify(tabelas))
  const agora = new Date().toISOString()
  if (!forcar && marca === linha.ultima_marca) {
    await banco.from('backup_drive').update({ verificado_em: agora, ultimo_erro: null }).eq('casa_id', linha.casa_id)
    return { gravou: false }
  }
  const casa = await banco.from('casas').select('nome').eq('id', linha.casa_id).maybeSingle()
  const texto = JSON.stringify({ aplicativo: 'Nosso Mês', versao: 2, geradoEm: agora, casa: { nome: casa.data?.nome ?? '' }, tabelas })

  const { access_token: token } = await pedirToken({ grant_type: 'refresh_token', refresh_token: linha.refresh_token })
  const pastaId = await pastaDoBackup(token, linha.pasta_id)
  const existentes = await arquivosDaPasta(token, pastaId)
  const { dia, hora } = agoraLocal()
  const limpo = String(rotulo).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30)
  const nome = limpo ? `nosso-mes-${dia}-${hora}-${limpo}.json` : `nosso-mes-${dia}.json`
  await gravarArquivo(token, pastaId, nome, texto, existentes)

  // Mantém só os backups diários mais recentes; os feitos antes de uma restauração ficam.
  const diarios = existentes.filter((a) => DIARIO.test(a.name) && a.name !== nome).sort((a, b) => b.name.localeCompare(a.name))
  for (const velho of diarios.slice(GUARDAR - 1)) await drive(token, `drive/v3/files/${velho.id}`, { method: 'DELETE' })

  await banco
    .from('backup_drive')
    .update({ pasta_id: pastaId, verificado_em: agora, ultimo_backup: agora, ultima_marca: marca, ultimo_erro: null })
    .eq('casa_id', linha.casa_id)
  return { gravou: true, arquivo: nome, lancamentos: tabelas.lancamentos.length }
}

async function backupAgendado(banco) {
  const todas = await banco.from('backup_drive').select('*')
  if (todas.error) throw new Error(todas.error.message)
  const resumo = { casas: todas.data.length, gravados: 0, semMudanca: 0, falhas: 0 }
  for (const linha of todas.data) {
    // Chamadas repetidas em sequência não releem o banco.
    if (linha.verificado_em && Date.now() - Date.parse(linha.verificado_em) < 5 * 60 * 1000) continue
    try {
      const r = await fazerBackup(banco, linha)
      if (r.gravou) resumo.gravados++
      else resumo.semMudanca++
    } catch (e) {
      resumo.falhas++
      await banco
        .from('backup_drive')
        .update({ verificado_em: new Date().toISOString(), ultimo_erro: e instanceof Error ? e.message : String(e) })
        .eq('casa_id', linha.casa_id)
    }
  }
  return resumo
}

// ---------- pedidos feitos pelo app ----------

async function quemPede(banco, pedido) {
  const token = (pedido.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || token.startsWith('sb_')) return null
  const { data } = await banco.auth.getUser(token)
  if (!data?.user) return null
  const membro = await banco.from('membros').select('casa_id').eq('user_id', data.user.id).limit(1).maybeSingle()
  if (!membro.data) return null
  return { userId: data.user.id, casaId: membro.data.casa_id }
}

const publico = (linha) => ({
  configurado: true,
  conectado: !!linha,
  conta: linha?.conta ?? null,
  ultimoBackup: linha?.ultimo_backup ?? null,
  verificadoEm: linha?.verificado_em ?? null,
  erro: linha?.ultimo_erro ?? null,
})

async function atender(banco, quem, corpo) {
  const g = google()
  if (!g.id || !g.segredo) return { configurado: false, conectado: false }
  const lida = await banco.from('backup_drive').select('*').eq('casa_id', quem.casaId).maybeSingle()
  if (lida.error) throw new Error(lida.error.message)
  const linha = lida.data

  if (corpo.acao === 'estado') return publico(linha)

  if (corpo.acao === 'iniciar') {
    if (!RETORNOS.includes(corpo.retorno)) throw new Aviso('Endereço de retorno não permitido.')
    const estado = crypto.randomUUID() + crypto.randomUUID()
    await banco.from('backup_pedidos').delete().lt('criado_em', new Date(Date.now() - 15 * 60 * 1000).toISOString())
    const novo = await banco.from('backup_pedidos').insert({ estado, casa_id: quem.casaId, user_id: quem.userId })
    if (novo.error) throw new Error(novo.error.message)
    const url =
      'https://accounts.google.com/o/oauth2/v2/auth?' +
      new URLSearchParams({
        client_id: g.id,
        redirect_uri: corpo.retorno,
        response_type: 'code',
        scope: ESCOPO,
        access_type: 'offline',
        prompt: 'consent',
        state: estado,
      })
    return { url }
  }

  if (corpo.acao === 'concluir') {
    if (!RETORNOS.includes(corpo.retorno)) throw new Aviso('Endereço de retorno não permitido.')
    const ped = await banco.from('backup_pedidos').delete().eq('estado', String(corpo.estado || '')).eq('user_id', quem.userId).select('casa_id, criado_em')
    const valido = ped.data?.[0]
    if (!valido || valido.casa_id !== quem.casaId || Date.now() - Date.parse(valido.criado_em) > 15 * 60 * 1000)
      throw new Aviso('Este pedido de autorização venceu. Toque em "Conectar ao Google Drive" de novo.')
    const t = await pedirToken({ grant_type: 'authorization_code', code: String(corpo.codigo || ''), redirect_uri: corpo.retorno })
    if (!t.refresh_token) throw new Aviso('O Google não devolveu a autorização completa. Tente conectar de novo.')
    if (!String(t.scope || '').includes(ESCOPO)) throw new Aviso('A permissão para gravar no Drive não foi marcada. Conecte de novo e marque a caixinha.')
    // Só para mostrar no app em qual conta ficou; se o Google não informar, segue sem.
    const sobre = await drive(t.access_token, 'drive/v3/about?fields=user(emailAddress)').catch(() => null)
    const conta = sobre ? (await sobre.json().catch(() => ({}))).user?.emailAddress ?? null : null
    const gravada = await banco
      .from('backup_drive')
      .upsert({
        casa_id: quem.casaId,
        refresh_token: t.refresh_token,
        conta,
        pasta_id: linha?.pasta_id ?? null,
        conectado_por: quem.userId,
        conectado_em: new Date().toISOString(),
        ultima_marca: null,
        ultimo_erro: null,
      })
      .select('*')
      .single()
    if (gravada.error) throw new Error(gravada.error.message)
    await fazerBackup(banco, gravada.data, { forcar: true })
    const nova = await banco.from('backup_drive').select('*').eq('casa_id', quem.casaId).single()
    return publico(nova.data)
  }

  if (!linha) throw new Aviso('O backup no Google Drive não está conectado.')

  if (corpo.acao === 'agora') {
    const r = await fazerBackup(banco, linha, { forcar: true, rotulo: corpo.rotulo || '' })
    const nova = await banco.from('backup_drive').select('*').eq('casa_id', quem.casaId).single()
    return { ...publico(nova.data), arquivo: r.arquivo }
  }

  if (corpo.acao === 'desconectar') {
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: linha.refresh_token }),
    }).catch(() => {})
    const apagada = await banco.from('backup_drive').delete().eq('casa_id', quem.casaId)
    if (apagada.error) throw new Error(apagada.error.message)
    return publico(null)
  }

  if (corpo.acao === 'listar' || corpo.acao === 'baixar') {
    if (!linha.pasta_id) return { arquivos: [] }
    const { access_token: token } = await pedirToken({ grant_type: 'refresh_token', refresh_token: linha.refresh_token })
    const arquivos = await arquivosDaPasta(token, linha.pasta_id)
    if (corpo.acao === 'listar')
      return { arquivos: arquivos.map((a) => ({ id: a.id, nome: a.name, quando: a.modifiedTime, tamanho: Number(a.size || 0) })) }
    // Só entrega arquivo que está na pasta de backup desta casa.
    if (!arquivos.some((a) => a.id === corpo.arquivo)) throw new Aviso('Backup não encontrado no Drive.')
    const r = await drive(token, `drive/v3/files/${corpo.arquivo}?alt=media`)
    if (!r) throw new Aviso('Backup não encontrado no Drive.')
    return { copia: await r.json() }
  }

  throw new Aviso('Pedido desconhecido.')
}

if (typeof Deno !== 'undefined')
  Deno.serve(async (pedido) => {
    if (pedido.method === 'OPTIONS') return new Response('ok', { headers: CORS })
    try {
      const banco = createClient(Deno.env.get('SUPABASE_URL'), chaveDoServidor(), { auth: { persistSession: false } })
      const corpo = await pedido.json().catch(() => ({}))
      if (!corpo.acao) return responder(await backupAgendado(banco))
      const quem = await quemPede(banco, pedido)
      if (!quem) return responder({ erro: 'Entre na sua conta para usar o backup.' }, 401)
      try {
        return responder(await atender(banco, quem, corpo))
      } catch (e) {
        if (e instanceof Aviso) {
          if (/venceu ou foi retirada/.test(e.message))
            await banco.from('backup_drive').update({ ultimo_erro: e.message }).eq('casa_id', quem.casaId)
          return responder({ erro: e.message }, 400)
        }
        throw e
      }
    } catch (e) {
      return responder({ erro: e instanceof Error ? e.message : String(e) }, 500)
    }
  })
