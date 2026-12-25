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
  /** Repetição: 'mensal' se renova sozinha; 'parcelado' tem fim; 'encerrada' foi parada à mão. */
  repeticao: 'mensal' | 'parcelado' | 'encerrada' | null
  /** Identificador comum a todos os lançamentos da mesma repetição. */
  serie: string | null
  parcela: number | null
  total_parcelas: number | null
}

export type Saldo = { id: string; valor: number; data: string; observacao: string }

/** `saldos` vem do mais recente para o mais antigo. */
export type Aporte = { id: string; valor: number; data: string; observacao: string }
/** Caixinha para guardar dinheiro ('guardar') ou meta para abater uma dívida ('quitar'). */
export type Caixinha = {
  id: string
  nome: string
  tipo: 'guardar' | 'quitar'
  meta_total: number | null
  meta_mensal: number | null
  saldo_devedor_inicial: number | null
  /** Data em que a pessoa deu quitação. A meta vira conquista e sai das contas em aberto. */
  concluida_em?: string | null
  /** Do mais antigo para o mais recente. Valor negativo é retirada. */
  aportes: Aporte[]
}

export type Dados = {
  lancamentos: Lancamento[]
  pessoas: Pessoa[]
  categorias: Categoria[]
  saldos: Saldo[]
  /** Pode faltar em cópias locais gravadas por versões antigas do app. */
  caixinhas?: Caixinha[]
}

/** O Supabase devolve no máximo 1000 linhas por consulta: busca os lançamentos em páginas até acabar. */
async function todosOsLancamentos(): Promise<{ data: unknown[]; error: { message: string } | null }> {
  const PAGINA = 1000
  const data: unknown[] = []
  for (let inicio = 0; ; inicio += PAGINA) {
    const r = await supabase
      .from('lancamentos')
      .select(
        'id, tipo, descricao, valor, data, vencimento, observacao, repeticao, serie, parcela, total_parcelas, pessoa:pessoas(id, nome), categoria:categorias(id, nome), pagamentos(id, valor, data, observacao)',
      )
      .order('id')
      .range(inicio, inicio + PAGINA - 1)
    if (r.error) return { data, error: r.error }
    data.push(...(r.data ?? []))
    if ((r.data ?? []).length < PAGINA) return { data, error: null }
  }
}

export async function carregarDados(): Promise<Dados> {
  const [l, p, c, sd, cx] = await Promise.all([
    todosOsLancamentos(),
    supabase.from('pessoas').select('id, nome').order('nome').limit(5000),
    supabase.from('categorias').select('id, nome, tipo, palavras').order('nome'),
    supabase
      .from('saldos')
      .select('id, valor, data, observacao')
      .order('data', { ascending: false })
      .order('criado_em', { ascending: false }),
    supabase
      .from('caixinhas')
      .select('id, nome, tipo, meta_total, meta_mensal, saldo_devedor_inicial, concluida_em, aportes(id, valor, data, observacao, criado_em)')
      .eq('arquivada', false)
      .order('criado_em'),
  ])
  const erro = l.error ?? p.error ?? c.error ?? sd.error ?? cx.error
  if (erro) throw new Error(erro.message)

  const lancamentos = ((l.data ?? []) as unknown as Lancamento[]).map((x) => ({
    ...x,
    valor: Number(x.valor),
    pagamentos: (x.pagamentos ?? [])
      .map((pg) => ({ ...pg, valor: Number(pg.valor) }))
      .sort((a, b) => a.data.localeCompare(b.data)),
  }))
  const saldos = ((sd.data ?? []) as Saldo[]).map((x) => ({ ...x, valor: Number(x.valor) }))
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
  const caixinhas: Caixinha[] = (cx.data ?? []).map((x) => ({
    id: x.id,
    nome: x.nome,
    tipo: x.tipo,
    meta_total: num(x.meta_total),
    meta_mensal: num(x.meta_mensal),
    saldo_devedor_inicial: num(x.saldo_devedor_inicial),
    concluida_em: x.concluida_em ?? null,
    aportes: [...(x.aportes ?? [])]
      .sort((a, b) => a.data.localeCompare(b.data) || String(a.criado_em).localeCompare(String(b.criado_em)))
      .map((a) => ({ id: a.id, valor: Number(a.valor), data: a.data, observacao: a.observacao })),
  }))
  return { lancamentos, pessoas: p.data ?? [], categorias: (c.data ?? []) as Categoria[], saldos, caixinhas }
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
  /** Só na criação: projeta o lançamento para os meses seguintes. */
  repetir?: Repetir
}

export type Repetir = { tipo: 'mensal' } | { tipo: 'parcelado'; atual: number; total: number }

/** Quantos meses à frente os lançamentos mensais ficam projetados. */
export const MESES_A_FRENTE = 6

/** Soma meses a uma data AAAA-MM-DD. Dia 31 em mês curto vira o último dia do mês. */
export function somarMeses(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number)
  const primeiro = new Date(ano, mes - 1 + meses, 1)
  const ultimoDia = new Date(primeiro.getFullYear(), primeiro.getMonth() + 1, 0).getDate()
  const m = String(primeiro.getMonth() + 1).padStart(2, '0')
  return `${primeiro.getFullYear()}-${m}-${String(Math.min(dia, ultimoDia)).padStart(2, '0')}`
}

/** Último mês (AAAA-MM) que os mensais devem alcançar hoje. */
export function mesAlvoDosMensais(): string {
  return somarMeses(`${hoje().slice(0, 7)}-01`, MESES_A_FRENTE).slice(0, 7)
}

/** "mensal", "2/4" ou vazio: o que aparece ao lado do lançamento que se repete. */
export function rotuloParcela(l: Lancamento): string {
  if (l.parcela && l.total_parcelas) return `${l.parcela}/${l.total_parcelas}`
  return l.repeticao === 'mensal' ? 'mensal' : ''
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

/** Cria uma categoria nova na casa; se já existir uma com o mesmo nome e tipo, devolve a existente. */
export async function criarCategoria(nome: string, tipo: Tipo, categorias: Categoria[]): Promise<Categoria> {
  const limpo = nome.trim().replace(/\s+/g, ' ')
  if (limpo === '') throw new Error('Escreva o nome da categoria.')
  const existente = categorias.find((c) => c.tipo === tipo && c.nome.toLowerCase() === limpo.toLowerCase())
  if (existente) return existente
  const { data, error } = await supabase
    .from('categorias')
    .insert({ nome: limpo, tipo, palavras: [limpo.toLowerCase()] })
    .select('id, nome, tipo, palavras')
    .single()
  if (error) throw new Error(error.message)
  return data as Categoria
}

/** Categorias que já vêm com o app: não podem ser apagadas. */
const NATIVAS = [
  'salário', 'honorários', 'outras entradas', 'mercado', 'gasolina', 'casa', 'luz, água e internet',
  'saúde', 'educação', 'lazer', 'cartão de crédito', 'outras saídas', 'caixinhas e metas',
]

export function categoriaNativa(c: { nome: string }): boolean {
  return NATIVAS.includes(c.nome.trim().toLowerCase())
}

/** Apaga uma categoria. Os lançamentos que a usavam continuam existindo, só ficam sem categoria. */
export async function excluirCategoria(id: string): Promise<void> {
  const { error } = await supabase.from('categorias').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function criarLancamento(novo: NovoLancamento, pessoas: Pessoa[]): Promise<void> {
  const pessoaId = await acharOuCriarPessoa(novo.pessoaNome, pessoas)
  const r = novo.repetir
  const serie = r ? crypto.randomUUID() : null
  const primeira = r ? (r.tipo === 'parcelado' ? r.atual : 1) : null
  const comum = {
    tipo: novo.tipo,
    valor: novo.valor,
    pessoa_id: pessoaId,
    categoria_id: novo.categoriaId,
    descricao: novo.descricao.trim(),
    repeticao: r?.tipo ?? null,
    serie,
    total_parcelas: r?.tipo === 'parcelado' ? r.total : null,
  }
  const { data, error } = await supabase
    .from('lancamentos')
    .insert({ ...comum, data: novo.data, vencimento: novo.vencimento, observacao: novo.observacao.trim(), parcela: primeira })
    .select('id')
    .single()
  if (error) throw new Error(error.message)

  if (r && primeira !== null) {
    // As seguintes ficam em aberto, uma por mês, no mesmo dia.
    const base = novo.vencimento ?? novo.data
    const alvo = mesAlvoDosMensais()
    const seguintes = []
    for (let i = 1; ; i++) {
      const quando = somarMeses(base, i)
      if (r.tipo === 'parcelado' ? primeira + i > r.total : quando.slice(0, 7) > alvo) break
      seguintes.push({ ...comum, data: hoje(), vencimento: quando, parcela: primeira + i })
    }
    if (seguintes.length > 0) {
      const { error: erroSg } = await supabase.from('lancamentos').insert(seguintes)
      if (erroSg) throw new Error(`O primeiro lançamento foi salvo, mas os meses seguintes não: ${erroSg.message}`)
    }
  }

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

/** Diz se a saída nasceu de um movimento de caixinha ou meta (ligação pelo campo `serie`, sem parcela). */
export function veioDeCaixinha(l: { serie: string | null; parcela: number | null; repeticao: string | null }): boolean {
  return l.serie !== null && l.parcela === null && !l.repeticao
}

/** Apaga o lançamento. Se ele nasceu de um movimento de caixinha ou meta, apaga o movimento junto. */
export async function excluirLancamento(id: string): Promise<void> {
  const { data: l, error: erroL } = await supabase.from('lancamentos').select('serie, parcela, repeticao').eq('id', id).maybeSingle()
  if (erroL) throw new Error(erroL.message)
  const { error } = await supabase.from('lancamentos').delete().eq('id', id)
  if (error) throw new Error(error.message)
  if (l && veioDeCaixinha(l)) {
    const { error: erroA } = await supabase.from('aportes').delete().eq('id', l.serie)
    if (erroA) throw new Error(`A saída foi apagada, mas o registro na caixinha ou meta não: ${erroA.message}`)
  }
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

// ---------- Repetições ----------

/**
 * Estica os lançamentos mensais até seis meses à frente do mês atual.
 * Roda ao abrir o aplicativo; devolve quantos lançamentos criou.
 */
export async function renovarMensais(lancamentos: Lancamento[]): Promise<number> {
  const series = new Map<string, Lancamento[]>()
  for (const l of lancamentos) {
    if (!l.serie || l.parcela === null) continue
    series.set(l.serie, [...(series.get(l.serie) ?? []), l])
  }
  const alvo = mesAlvoDosMensais()
  const novos = []
  for (const [serie, itens] of series) {
    if (itens.some((l) => l.repeticao !== 'mensal')) continue
    itens.sort((a, b) => a.parcela! - b.parcela!)
    const primeiro = itens[0]
    const ultimo = itens[itens.length - 1]
    for (let p = ultimo.parcela! + 1; ; p++) {
      const quando = somarMeses(dataDeReferencia(primeiro), p - primeiro.parcela!)
      if (quando.slice(0, 7) > alvo) break
      novos.push({
        tipo: ultimo.tipo,
        valor: ultimo.valor,
        pessoa_id: ultimo.pessoa?.id ?? null,
        categoria_id: ultimo.categoria?.id ?? null,
        descricao: ultimo.descricao,
        repeticao: 'mensal',
        serie,
        parcela: p,
        data: hoje(),
        vencimento: quando,
      })
    }
  }
  if (novos.length === 0) return 0
  // Se outro aparelho já criou a mesma parcela, a repetida é ignorada.
  const { error } = await supabase.from('lancamentos').upsert(novos, { onConflict: 'serie,parcela', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
  return novos.length
}

/**
 * Para uma repetição a partir deste lançamento: apaga os seguintes que ainda não
 * tiveram pagamento e impede que os mensais voltem a ser criados.
 */
export async function encerrarSerie(l: Lancamento): Promise<void> {
  if (!l.serie || l.parcela === null) return
  const { data, error } = await supabase
    .from('lancamentos')
    .select('id, pagamentos(id)')
    .eq('serie', l.serie)
    .gt('parcela', l.parcela)
  if (error) throw new Error(error.message)
  const semPagamento = (data ?? []).filter((x) => (x.pagamentos ?? []).length === 0).map((x) => x.id)
  if (semPagamento.length > 0) {
    const { error: e } = await supabase.from('lancamentos').delete().in('id', semPagamento)
    if (e) throw new Error(e.message)
  }
  const { error: e2 } = await supabase.from('lancamentos').update({ repeticao: 'encerrada' }).eq('serie', l.serie)
  if (e2) throw new Error(e2.message)
}

// ---------- Caixinhas e metas ----------

/** Quanto já foi guardado ou abatido, quanto entrou neste mês e, nas dívidas, quanto falta. */
export function resumoDaCaixinha(c: Caixinha) {
  const soma = (itens: Aporte[]) => Math.round(itens.reduce((s, a) => s + a.valor, 0) * 100) / 100
  const acumulado = soma(c.aportes)
  const mes = hoje().slice(0, 7)
  const noMes = soma(c.aportes.filter((a) => a.data.startsWith(mes)))
  const restante = Math.max(0, Math.round(((c.saldo_devedor_inicial ?? 0) - acumulado) * 100) / 100)
  return { acumulado, noMes, restante }
}

type CamposCaixinha = Pick<Caixinha, 'nome' | 'tipo' | 'meta_total' | 'meta_mensal' | 'saldo_devedor_inicial'>

export async function criarCaixinha(campos: CamposCaixinha): Promise<void> {
  const { error } = await supabase.from('caixinhas').insert(campos)
  if (error) throw new Error(error.message)
}

export async function atualizarCaixinha(id: string, campos: CamposCaixinha): Promise<void> {
  const { error } = await supabase.from('caixinhas').update(campos).eq('id', id)
  if (error) throw new Error(error.message)
}

/** Dá quitação (com a data) ou reabre a meta (com `null`). */
export async function concluirCaixinha(id: string, data: string | null): Promise<void> {
  const { error } = await supabase.from('caixinhas').update({ concluida_em: data }).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function excluirCaixinha(id: string): Promise<void> {
  const { error } = await supabase.from('caixinhas').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

/** Categoria das saídas criadas a partir de caixinhas e metas. */
export const CATEGORIA_CAIXINHAS = 'Caixinhas e metas'

/**
 * Registra um movimento na caixinha. Com `saida`, cria também a saída já paga do mesmo valor,
 * para não ser preciso lançar duas vezes. A saída fica ligada ao movimento pelo campo `serie`
 * (com `parcela` vazia, que as regras de repetição ignoram): assim, desfazer o movimento apaga a saída.
 */
export async function criarAporte(
  caixinha: Caixinha,
  valor: number,
  data: string,
  observacao: string,
  saida?: { categorias: Categoria[] },
): Promise<void> {
  const id = crypto.randomUUID()
  const { error } = await supabase.from('aportes').insert({ id, caixinha_id: caixinha.id, valor, data, observacao: observacao.trim() })
  if (error) throw new Error(error.message)
  if (!saida || valor <= 0) return
  try {
    const categoria = await criarCategoria(CATEGORIA_CAIXINHAS, 'saida', saida.categorias)
    const l = await supabase
      .from('lancamentos')
      .insert({
        tipo: 'saida',
        valor,
        categoria_id: categoria.id,
        descricao: `${caixinha.tipo === 'quitar' ? 'Abatimento' : 'Caixinha'}: ${caixinha.nome}`,
        data,
        vencimento: null,
        observacao: observacao.trim(),
        serie: id,
      })
      .select('id')
      .single()
    if (l.error) throw new Error(l.error.message)
    const pg = await supabase.from('pagamentos').insert({ lancamento_id: l.data.id, valor, data })
    if (pg.error) throw new Error(pg.error.message)
  } catch (e) {
    throw new Error(`O movimento foi registrado, mas a saída não foi criada: ${e instanceof Error ? e.message : String(e)}`)
  }
}

/** Apaga o movimento e, se houver, a saída que foi criada junto com ele. */
export async function excluirAporte(id: string): Promise<void> {
  const l = await supabase.from('lancamentos').delete().eq('serie', id).is('parcela', null)
  if (l.error) throw new Error(l.error.message)
  const { error } = await supabase.from('aportes').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
