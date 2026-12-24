import {
  dataDeReferencia,
  emAtraso,
  falta,
  situacao,
  titulo,
  totalPago,
  type Dados,
  type Lancamento,
  type Saldo,
  type Tipo,
} from './dados'
import { dataBR, hoje } from './formato'

export type Tom = 'ok' | 'vencido' | 'alerta' | 'neutro'

export type Linha = { chave: string; lancamentoId: string; titulo: string; sub: string; valor: number; data: string }

export type Bloco = {
  chave: string
  rotulo: string
  /** Título do relatório que o bloco abre. */
  descricao: string
  tom: Tom
  total: number
  linhas: Linha[]
}

// ---------- Meses ----------

/** Mês de hoje no formato AAAA-MM. */
export function mesAtual(): string {
  return hoje().slice(0, 7)
}

export function mudarMes(mes: string, delta: number): string {
  const [ano, m] = mes.split('-').map(Number)
  const d = new Date(ano, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function nomeDoMes(mes: string): string {
  const [ano, m] = mes.split('-').map(Number)
  const nome = new Date(ano, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' })
  return `${nome[0].toUpperCase()}${nome.slice(1)} de ${ano}`
}

function somarDias(iso: string, dias: number): string {
  const [ano, m, d] = iso.split('-').map(Number)
  const data = new Date(ano, m - 1, d + dias)
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
}

const somar = (linhas: Linha[]) => Math.round(linhas.reduce((s, l) => s + l.valor, 0) * 100) / 100

// ---------- Blocos do painel ----------

function linhaEmAberto(l: Lancamento): Linha {
  return {
    chave: l.id,
    lancamentoId: l.id,
    titulo: titulo(l),
    sub: `vence ${dataBR(l.vencimento!)}${l.categoria ? ` · ${l.categoria.nome}` : ''}`,
    valor: falta(l),
    data: l.vencimento!,
  }
}

/**
 * Os quatro blocos de um tipo (contas a pagar ou valores a receber).
 * "Vencidas" e "7 dias" olham para hoje; os outros dois, para o mês escolhido.
 */
export function montarBlocos(lancamentos: Lancamento[], tipo: Tipo, mes: string): Bloco[] {
  const entrada = tipo === 'entrada'
  const doTipo = lancamentos.filter((l) => l.tipo === tipo)
  const abertos = doTipo.filter((l) => situacao(l) !== 'quitado' && l.vencimento !== null)
  const dia = hoje()
  const limite = somarDias(dia, 7)
  const porData = (a: Linha, b: Linha) => a.data.localeCompare(b.data)

  const feitas: Linha[] = doTipo
    .flatMap((l) =>
      l.pagamentos
        .filter((p) => p.data.startsWith(mes))
        .map((p) => ({
          chave: p.id,
          lancamentoId: l.id,
          titulo: titulo(l),
          sub: `${entrada ? 'recebido' : 'pago'} em ${dataBR(p.data)}${p.observacao ? ` · ${p.observacao}` : ''}`,
          valor: p.valor,
          data: p.data,
        })),
    )
    .sort(porData)

  const vencidas = abertos.filter(emAtraso).map(linhaEmAberto).sort(porData)
  const seteDias = abertos
    .filter((l) => l.vencimento! >= dia && l.vencimento! <= limite)
    .map(linhaEmAberto)
    .sort(porData)
  const aVencer = abertos
    .filter((l) => l.vencimento! >= dia && l.vencimento!.startsWith(mes))
    .map(linhaEmAberto)
    .sort(porData)

  const bloco = (chave: string, rotulo: string, descricao: string, tom: Tom, linhas: Linha[]): Bloco => ({
    chave: `${tipo}-${chave}`,
    rotulo,
    descricao,
    tom,
    total: somar(linhas),
    linhas,
  })

  return entrada
    ? [
        bloco('feitas', 'Recebido no mês', `Recebido em ${nomeDoMes(mes)}`, 'ok', feitas),
        bloco('vencidas', 'Em atraso', 'A receber em atraso', 'vencido', vencidas),
        bloco('sete', 'Próximos 7 dias', 'A receber nos próximos 7 dias', 'alerta', seteDias),
        bloco('avencer', 'A receber no mês', `A receber em ${nomeDoMes(mes)}`, 'neutro', aVencer),
      ]
    : [
        bloco('feitas', 'Pagas no mês', `Contas pagas em ${nomeDoMes(mes)}`, 'ok', feitas),
        bloco('vencidas', 'Vencidas', 'Contas vencidas', 'vencido', vencidas),
        bloco('sete', 'Vencem em 7 dias', 'Contas vencendo nos próximos 7 dias', 'alerta', seteDias),
        bloco('avencer', 'A vencer no mês', `Contas a vencer em ${nomeDoMes(mes)}`, 'neutro', aVencer),
      ]
}

// ---------- Resultado do mês e saldo ----------

function movimento(lancamentos: Lancamento[], tipo: Tipo, filtro: (data: string) => boolean): number {
  const total = lancamentos
    .filter((l) => l.tipo === tipo)
    .flatMap((l) => l.pagamentos)
    .filter((p) => filtro(p.data))
    .reduce((s, p) => s + p.valor, 0)
  return Math.round(total * 100) / 100
}

/** O que efetivamente entrou e saiu no mês (pelas datas dos pagamentos). */
export function resultadoDoMes(lancamentos: Lancamento[], mes: string) {
  const entrou = movimento(lancamentos, 'entrada', (d) => d.startsWith(mes))
  const saiu = movimento(lancamentos, 'saida', (d) => d.startsWith(mes))
  return { entrou, saiu, saldo: Math.round((entrou - saiu) * 100) / 100 }
}

/**
 * Saldo esperado hoje: o último saldo informado, mais o que entrou e menos o que saiu
 * depois da data dele. O saldo informado vale para o fim daquele dia.
 */
export function saldoEsperado(dados: Dados): { base: Saldo; entrou: number; saiu: number; esperado: number } | null {
  const base = dados.saldos[0]
  if (!base) return null
  const depois = (d: string) => d > base.data
  const entrou = movimento(dados.lancamentos, 'entrada', depois)
  const saiu = movimento(dados.lancamentos, 'saida', depois)
  return { base, entrou, saiu, esperado: Math.round((base.valor + entrou - saiu) * 100) / 100 }
}

// ---------- Resumo da tela inicial ----------

const centavos = (n: number) => Math.round(n * 100) / 100

/**
 * Previsão de um tipo no mês, igual à das telas Entradas e Saídas: o que vence ou foi
 * lançado no mês, dividido em feito, vencido e ainda no prazo.
 */
export function resumoDoMes(lancamentos: Lancamento[], tipo: Tipo, mes: string) {
  const itens = lancamentos.filter((l) => l.tipo === tipo && dataDeReferencia(l).startsWith(mes))
  const total = centavos(itens.reduce((s, l) => s + l.valor, 0))
  const feito = centavos(itens.reduce((s, l) => s + Math.min(totalPago(l), l.valor), 0))
  const vencido = centavos(itens.filter(emAtraso).reduce((s, l) => s + falta(l), 0))
  return { total, feito, vencido, noPrazo: Math.max(0, centavos(total - feito - vencido)), quantidade: itens.length }
}

export type Atencao = { id: string; titulo: string; tipo: Tipo; valor: number; data: string; dias: number }

/** O que está vencido (de qualquer mês) ou vence nos próximos 7 dias, do mais antigo para o mais novo. */
export function precisaDeAtencao(lancamentos: Lancamento[]): Atencao[] {
  const dia = hoje()
  const limite = somarDias(dia, 7)
  const emDias = (iso: string) => {
    const [a, m, d] = iso.split('-').map(Number)
    const [a2, m2, d2] = dia.split('-').map(Number)
    return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(a2, m2 - 1, d2)) / 86400000)
  }
  return lancamentos
    .filter((l) => situacao(l) !== 'quitado' && l.vencimento !== null && l.vencimento <= limite)
    .map((l) => ({ id: l.id, titulo: titulo(l), tipo: l.tipo, valor: falta(l), data: l.vencimento!, dias: emDias(l.vencimento!) }))
    .sort((a, b) => a.data.localeCompare(b.data))
}
