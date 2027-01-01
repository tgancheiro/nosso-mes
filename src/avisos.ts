import { supabase } from './supabase'

/** Onde o app está rodando, para escolher as instruções certas. */
export type Aparelho = 'iphone' | 'android' | 'computador'

export function aparelho(): Aparelho {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone'
  if (/Android/i.test(ua)) return 'android'
  return 'computador'
}

/** O app foi aberto pelo ícone da tela inicial (instalado), e não numa aba do navegador. */
export function instalado(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
}

export function suportaAvisos(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export type EstadoDosAvisos = {
  /** 'sem-suporte': este navegador não recebe avisos (no iPhone, falta instalar na tela inicial). */
  situacao: 'sem-suporte' | 'bloqueado' | 'desligado' | 'ligado'
  horario: string
}

const HORARIO_PADRAO = '18:00'
const CHAVE_PERGUNTADO = 'nosso-mes:avisos-perguntado'

async function registro(): Promise<ServiceWorkerRegistration | null> {
  if (!suportaAvisos()) return null
  const r = await navigator.serviceWorker.getRegistration()
  return r ?? null
}

export async function estadoDosAvisos(): Promise<EstadoDosAvisos> {
  const r = await registro()
  if (!r) return { situacao: 'sem-suporte', horario: HORARIO_PADRAO }
  if (Notification.permission === 'denied') return { situacao: 'bloqueado', horario: HORARIO_PADRAO }
  const inscricao = await r.pushManager.getSubscription()
  if (!inscricao || Notification.permission !== 'granted') return { situacao: 'desligado', horario: HORARIO_PADRAO }
  const { data } = await supabase.from('avisos_push').select('horario').eq('endpoint', inscricao.endpoint).maybeSingle()
  // Inscrito no aparelho mas sem registro no banco (ex.: trocou de conta): conta como desligado.
  if (!data) return { situacao: 'desligado', horario: HORARIO_PADRAO }
  return { situacao: 'ligado', horario: String(data.horario).slice(0, 5) }
}

const deBase64Url = (t: string) => {
  const s = t.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(s + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))
}
const paraBase64Url = (b: ArrayBuffer | null) =>
  b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : ''

/**
 * Liga os avisos neste aparelho. Precisa ser chamado a partir de um toque da pessoa,
 * porque é aqui que o celular mostra o pedido de permissão.
 */
export async function ligarAvisos(horario: string): Promise<void> {
  const r = await registro()
  if (!r) throw new Error('Este navegador não recebe notificações.')
  const permissao = await Notification.requestPermission()
  if (permissao !== 'granted') throw new Error('bloqueado')
  const { data: chave, error: erroChave } = await supabase.functions.invoke('avisos', { method: 'GET' })
  if (erroChave || !chave?.chave) throw new Error('Não consegui falar com o servidor de avisos. Tente de novo em instantes.')
  let inscricao: PushSubscription | null
  try {
    inscricao = await r.pushManager.getSubscription()
    // Inscrição antiga feita com outra chave não serve: refaz.
    if (inscricao && paraBase64Url(inscricao.options.applicationServerKey) !== chave.chave) {
      await inscricao.unsubscribe()
      inscricao = null
    }
    inscricao ??= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64Url(chave.chave) })
  } catch {
    // A leitura da inscrição guardada falhou (acontece quando o navegador perdeu o registro antigo):
    // tenta criar uma inscrição nova direto.
    try {
      inscricao = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64Url(chave.chave) })
    } catch (e) {
      const detalhe = e instanceof Error ? e.message : String(e)
      throw new Error(
        'Este navegador não conseguiu ligar as notificações. Feche o Nosso Mês, abra de novo e tente outra vez; ' +
          `se continuar, abra pelo Chrome ou pelo Edge, numa aba comum. (Resposta do navegador: ${detalhe})`,
      )
    }
  }
  const { error } = await supabase.from('avisos_push').upsert(
    {
      endpoint: inscricao.endpoint,
      p256dh: paraBase64Url(inscricao.getKey('p256dh')),
      auth: paraBase64Url(inscricao.getKey('auth')),
      horario,
      fuso: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw new Error(error.message)
}

export async function desligarAvisos(): Promise<void> {
  const r = await registro()
  const inscricao = await r?.pushManager.getSubscription()
  if (!inscricao) return
  await supabase.from('avisos_push').delete().eq('endpoint', inscricao.endpoint)
  await inscricao.unsubscribe()
}

export async function mudarHorarioDosAvisos(horario: string): Promise<void> {
  const r = await registro()
  const inscricao = await r?.pushManager.getSubscription()
  if (!inscricao) return
  // Zera o último envio para o novo horário já valer hoje.
  const { error } = await supabase.from('avisos_push').update({ horario, ultimo_envio: null }).eq('endpoint', inscricao.endpoint)
  if (error) throw new Error(error.message)
}

/** Pede ao servidor um aviso de teste para este aparelho. */
export async function testarAvisos(): Promise<void> {
  const r = await registro()
  const inscricao = await r?.pushManager.getSubscription()
  if (!inscricao) throw new Error('Ligue as notificações primeiro.')
  const { error } = await supabase.functions.invoke('avisos', { body: { teste: inscricao.endpoint } })
  if (error) throw new Error('O servidor não conseguiu enviar o teste. Desligue e ligue as notificações e tente de novo.')
}

/** Convite do primeiro acesso: só aparece uma vez por aparelho. */
export const jaPerguntouSobreAvisos = () => localStorage.getItem(CHAVE_PERGUNTADO) === '1'
export const marcarPerguntaSobreAvisos = () => localStorage.setItem(CHAVE_PERGUNTADO, '1')
