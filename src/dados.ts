import { supabase } from './supabase'
import { hoje } from './formato'

export type Tipo = 'entrada' | 'saida'
export type Pessoa = { id: string; nome: string }
export type Categoria = { id: string; nome: string; tipo: Tipo; palavras: string[] }
export type Pagamento = { id: string; valor: number; data: string; observacao: string }
export type Lancamento = {
  id: string
  tipo: Tipo
  descricao: string
  valor: number
  data: string
  vencimento: string | null
  observacao: string
  pessoa: Pessoa | null
  categoria: { id: string; nome: string } | null
  pagamentos: Pagamento[]
}

export type Saldo = { id: string; valor: number; data: string; observacao: string }

/** `saldos` vem do mais recente para o mais antigo. */
export type Dados = { lancamentos: Lancamento[]; pessoas: Pessoa[]; categorias: Categoria[]; saldos: Saldo[] }

/** O Supabase devolve no máximo 1000 linhas por consulta: busca os lançamentos em páginas até acabar. */
async function todosOsLancamentos(): Promise<{ data: unknown[]; error: { message: string } | null }> {
  const PAGINA = 1000
  const data: unknown[] = []
  for (let inicio = 0; ; inicio += PAGINA) {
    const r = await supabase
      .from('lancamentos')
      .select(
        'id, tipo, descricao, valor, data, vencimento, observacao, pessoa:pessoas(id, nome), categoria:categorias(id, nome), pagamentos(id, valor, data, observacao)',
      )
      .order('id')
      .range(inicio, inicio + PAGINA - 1)
    if (r.error) return { data, error: r.error }
    data.push(...(r.data ?? []))
    if ((r.data ?? []).length < PAGINA) return { data, error: null }
  }
}

export async function carregarDados(): Promise<Dados> {
  const [l, p, c, sd] = await Promise.all([
    todosOsLancamentos(),
    supabase.from('pessoas').select('id, nome').order('nome').limit(5000),
    supabase.from('categorias').select('id, nome, tipo, palavras').order('nome'),
    supabase
      .from('saldos')
      .select('id, valor, data, observacao')
      .order('data', { ascending: false })
      .order('criado_em', { ascending: false }),
  ])
  const erro = l.error ?? p.error ?? c.error ?? sd.error
  if (erro) throw new Error(erro.message)

  const lancamentos = ((l.data ?? []) as unknown as Lancamento[]).map((x) => ({
    ...x,
    valor: Number(x.valor),
    pagamentos: (x.pagamentos ?? [])
      .map((pg) => ({ ...pg, valor: Number(pg.valor) }))
      .sort((a, b) => a.data.localeCompare(b.data)),
  }))
  const saldos = ((sd.data ?? []) as Saldo[]).map((x) => ({ ...x, valor: Number(x.valor) }))
  return { lancamentos, pessoas: p.data ?? [], categorias: (c.data ?? []) as Categoria[], saldos }
}

// ---------- Situação de um lançamento ----------

export function totalPago(l: Lancamento): number {
  return Math.round(l.pagamentos.reduce((s, p) => s + p.valor, 0) * 100) / 100
}

export function falta(l: Lancamento): number {
  return Math.max(0, Math.round((l.valor - totalPago(l)) * 100) / 100)
}

export type Situacao = 'quitado' | 'parcial' | 'aberto'

export function situacao(l: Lancamento): Situacao {
  const pago = totalPago(l)
  if (pago >= l.valor) return 'quitado'
  return pago > 0 ? 'parcial' : 'aberto'
}

export function emAtraso(l: Lancamento): boolean {
  return situacao(l) !== 'quitado' && l.vencimento !== null && l.vencimento < hoje()
}

/** Data que ordena o lançamento nas listas: o vencimento, se houver; senão a data do lançamento. */
export function dataDeReferencia(l: Lancamento): string {
  return l.vencimento ?? l.data
}

/** Nome que identifica o lançamento: a pessoa, senão a descrição, senão a categoria. */
export function titulo(l: Lancamento): string {
  return l.pessoa?.nome || l.descricao || l.categoria?.nome || (l.tipo === 'entrada' ? 'Entrada' : 'Saída')
}

// ---------- Gravação ----------

export type NovoLancamento = {
  tipo: Tipo
  valor: number
  pessoaNome: string
  categoriaId: string | null
  descricao: string
  data: string
  vencimento: string | null
  observacao: string
  quitado: boolean
}

async function acharOuCriarPessoa(nome: string, pessoas: Pessoa[]): Promise<string | null> {
  const limpo = nome.trim()
  if (limpo === '') return null
  const existente = pessoas.find((p) => p.nome.toLowerCase() === limpo.toLowerCase())
  if (existente) return existente.id
  const { data, error } = await supabase.from('pessoas').insert({ nome: limpo }).select('id').single()
  if (error) throw new Error(error.message)
  return data.id
}

export async function criarLancamento(novo: NovoLancamento, pessoas: Pessoa[]): Promise<void> {
  const pessoaId = await acharOuCriarPessoa(novo.pessoaNome, pessoas)
  const { data, error } = await supabase
    .from('lancamentos')
    .insert({
      tipo: novo.tipo,
      valor: novo.valor,
      pessoa_id: pessoaId,
      categoria_id: novo.categoriaId,
      descricao: novo.descricao.trim(),
      data: novo.data,
      vencimento: novo.vencimento,
      observacao: novo.observacao.trim(),
    })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  if (novo.quitado) {
    const { error: erroPg } = await supabase
      .from('pagamentos')
      .insert({ lancamento_id: data.id, valor: novo.valor, data: novo.data })
    if (erroPg) throw new Error(`O lançamento foi salvo, mas o pagamento não: ${erroPg.message}`)
  }
}

export async function registrarPagamento(
  lancamentoId: string,
  valor: number,
  data: string,
  observacao: string,
): Promise<void> {
  const { error } = await supabase
    .from('pagamentos')
    .insert({ lancamento_id: lancamentoId, valor, data, observacao: observacao.trim() })
  if (error) throw new Error(error.message)
}

export async function excluirPagamento(id: string): Promise<void> {
  const { error } = await supabase.from('pagamentos').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function salvarObservacao(lancamentoId: string, observacao: string): Promise<void> {
  const { error } = await supabase
    .from('lancamentos')
    .update({ observacao: observacao.trim() })
    .eq('id', lancamentoId)
  if (error) throw new Error(error.message)
}

export async function excluirLancamento(id: string): Promise<void> {
  const { error } = await supabase.from('lancamentos').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function informarSaldo(valor: number, data: string, observacao: string): Promise<void> {
  const { error } = await supabase.from('saldos').insert({ valor, data, observacao: observacao.trim() })
  if (error) throw new Error(error.message)
}

/**
 * Salva a edição de um lançamento. A situação escolhida ajusta os pagamentos:
 * - de quitado para "em aberto": os pagamentos registrados são apagados;
 * - de "em aberto" para quitado: o que falta vira um pagamento na data informada;
 * - continua quitado com outro valor: os pagamentos são trocados por um só, do valor novo.
 */
export async function editarLancamento(original: Lancamento, novo: NovoLancamento, pessoas: Pessoa[]): Promise<void> {
  const pago = totalPago(original)
  const eraQuitado = situacao(original) === 'quitado'
  if (!novo.quitado && !eraQuitado && novo.valor < pago)
    throw new Error('O valor não pode ser menor do que o que já foi pago. Desfaça um pagamento antes.')

  const pessoaId = await acharOuCriarPessoa(novo.pessoaNome, pessoas)
  const { error } = await supabase
    .from('lancamentos')
    .update({
      valor: novo.valor,
      pessoa_id: pessoaId,
      categoria_id: novo.categoriaId,
      descricao: novo.descricao.trim(),
      data: novo.data,
      vencimento: novo.vencimento,
      observacao: novo.observacao.trim(),
    })
    .eq('id', original.id)
  if (error) throw new Error(error.message)

  const apagarPagamentos = async () => {
    const { error: e } = await supabase.from('pagamentos').delete().eq('lancamento_id', original.id)
    if (e) throw new Error(e.message)
  }
  const pagar = async (valor: number) => {
    const { error: e } = await supabase
      .from('pagamentos')
      .insert({ lancamento_id: original.id, valor, data: novo.data })
    if (e) throw new Error(e.message)
  }

  if (!novo.quitado) {
    if (eraQuitado) await apagarPagamentos()
    return
  }
  if (!eraQuitado) {
    if (novo.valor < pago) {
      await apagarPagamentos()
      await pagar(novo.valor)
    } else if (novo.valor > pago) {
      await pagar(Math.round((novo.valor - pago) * 100) / 100)
    }
    return
  }
  // Continua quitado.
  if (novo.valor !== original.valor) {
    await apagarPagamentos()
    await pagar(novo.valor)
  } else if (original.pagamentos.length === 1 && original.pagamentos[0].data !== novo.data) {
    const { error: e } = await supabase.from('pagamentos').update({ data: novo.data }).eq('id', original.pagamentos[0].id)
    if (e) throw new Error(e.message)
  }
}

/** Troca só o valor de um lançamento (ex.: a fatura do cartão mudou). Se já estava quitado, continua quitado no novo valor. */
export async function atualizarValor(original: Lancamento, valor: number): Promise<void> {
  const eraQuitado = situacao(original) === 'quitado'
  if (!eraQuitado && valor < totalPago(original))
    throw new Error('O novo valor é menor do que o que já foi pago neste lançamento.')
  const { error } = await supabase.from('lancamentos').update({ valor }).eq('id', original.id)
  if (error) throw new Error(error.message)
  if (!eraQuitado || valor === original.valor) return
  const dataPagamento = original.pagamentos[original.pagamentos.length - 1]?.data ?? original.data
  const { error: e1 } = await supabase.from('pagamentos').delete().eq('lancamento_id', original.id)
  if (e1) throw new Error(e1.message)
  const { error: e2 } = await supabase.from('pagamentos').insert({ lancamento_id: original.id, valor, data: dataPagamento })
  if (e2) throw new Error(e2.message)
}
