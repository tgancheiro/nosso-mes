import { supabase } from './supabase'

/** Situação do backup automático no Google Drive, como o servidor informa. */
export type EstadoDoDrive = {
  /** false: o servidor ainda não tem a chave do Google instalada. */
  configurado: boolean
  conectado: boolean
  conta: string | null
  ultimoBackup: string | null
  verificadoEm: string | null
  erro: string | null
}

export type ArquivoNoDrive = { id: string; nome: string; quando: string; tamanho: number }

async function chamar<T>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('backup', { body: corpo })
  if (error) {
    let mensagem = 'O servidor de backup não respondeu. Tente de novo em instantes.'
    try {
      const j = await (error as { context?: Response }).context?.json()
      if (j?.erro) mensagem = j.erro
    } catch {
      /* resposta sem texto: fica a mensagem geral */
    }
    throw new Error(mensagem)
  }
  return data as T
}

/** Endereço para onde o Google devolve a pessoa: a própria página do app, sem parâmetros. */
const retorno = () => new URL('./', location.origin + location.pathname).href

export const estadoDoDrive = () => chamar<EstadoDoDrive>({ acao: 'estado' })

/** Leva a pessoa à tela do Google para autorizar. A página sai do app e volta sozinha. */
export async function conectarDrive(): Promise<void> {
  const { url } = await chamar<{ url: string }>({ acao: 'iniciar', retorno: retorno() })
  location.href = url
}

export const concluirDrive = (codigo: string, estado: string) =>
  chamar<EstadoDoDrive>({ acao: 'concluir', codigo, estado, retorno: retorno() })

export const backupAgora = (rotulo = '') => chamar<EstadoDoDrive & { arquivo?: string }>({ acao: 'agora', rotulo })

export const desconectarDrive = () => chamar<EstadoDoDrive>({ acao: 'desconectar' })

export const listarBackups = async () => (await chamar<{ arquivos: ArquivoNoDrive[] }>({ acao: 'listar' })).arquivos

export const baixarDoDrive = async (arquivo: string) => (await chamar<{ copia: unknown }>({ acao: 'baixar', arquivo })).copia

// ---------- restaurar ----------

type Linha = Record<string, unknown>
type Tabelas = Record<'pessoas' | 'categorias' | 'lancamentos' | 'pagamentos' | 'caixinhas' | 'aportes' | 'saldos', Linha[]>
export type CopiaPronta = { tabelas: Tabelas; geradoEm: string | null; casa: string | null }

const lista = (v: unknown): Linha[] => (Array.isArray(v) ? (v as Linha[]) : [])

/**
 * Confere o arquivo e o deixa no formato que o banco restaura (uma lista por tabela).
 * Aceita o backup do Drive (versão 2) e o arquivo baixado pelo botão do app (versão 1).
 */
export function prepararCopia(bruta: unknown): CopiaPronta {
  const c = (bruta ?? {}) as Linha
  const invalido = new Error('Este arquivo não é um backup do Nosso Mês.')
  if (c.aplicativo !== 'Nosso Mês') throw invalido
  const casa = ((c.casa as Linha | undefined)?.nome as string | undefined) ?? null
  const geradoEm = typeof c.geradoEm === 'string' ? c.geradoEm : null

  if (c.versao === 2) {
    const t = c.tabelas as Partial<Tabelas> | undefined
    if (!t || !Array.isArray(t.lancamentos) || !Array.isArray(t.pagamentos)) throw invalido
    return {
      geradoEm,
      casa,
      tabelas: {
        pessoas: lista(t.pessoas),
        categorias: lista(t.categorias),
        lancamentos: lista(t.lancamentos),
        pagamentos: lista(t.pagamentos),
        caixinhas: lista(t.caixinhas),
        aportes: lista(t.aportes),
        saldos: lista(t.saldos),
      },
    }
  }

  if (c.versao !== 1 || !Array.isArray(c.lancamentos)) throw invalido
  // Versão 1: os pagamentos vêm dentro de cada lançamento e os aportes dentro de cada caixinha.
  const lancamentos: Linha[] = []
  const pagamentos: Linha[] = []
  for (const l of lista(c.lancamentos)) {
    const { pessoa, categoria, pagamentos: pgs, ...resto } = l as Linha & { pessoa?: Linha | null; categoria?: Linha | null; pagamentos?: Linha[] }
    lancamentos.push({ ...resto, pessoa_id: pessoa?.id ?? null, categoria_id: categoria?.id ?? null })
    for (const p of lista(pgs)) pagamentos.push({ ...p, lancamento_id: l.id })
  }
  const caixinhas: Linha[] = []
  const aportes: Linha[] = []
  for (const cx of lista(c.caixinhas)) {
    const { aportes: aps, ...resto } = cx as Linha & { aportes?: Linha[] }
    caixinhas.push(resto)
    for (const a of lista(aps)) aportes.push({ ...a, caixinha_id: cx.id })
  }
  return {
    geradoEm,
    casa,
    tabelas: { pessoas: lista(c.pessoas), categorias: lista(c.categorias), lancamentos, pagamentos, caixinhas, aportes, saldos: lista(c.saldos) },
  }
}

/** Troca os dados da casa pelos do backup. No banco é tudo ou nada: se falhar, nada muda. */
export async function restaurarCopia(copia: CopiaPronta): Promise<{ lancamentos: number; pagamentos: number }> {
  const { data, error } = await supabase.rpc('restaurar_backup', { p_copia: { tabelas: copia.tabelas } })
  if (error) throw new Error(`Não foi possível restaurar: ${error.message}`)
  return data as { lancamentos: number; pagamentos: number }
}
