import type { Dados, Tipo } from './dados'

/** O que foi entendido de uma frase como "abastecimento no posto de gasolina, 50 reais". */
export type Entendido = {
  frase: string
  tipo: Tipo
  valor: number | null
  categoriaId: string | null
  pessoaNome: string
  descricao: string
  quitado: boolean
}

function simples(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

const UNIDADES: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18,
  dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80,
  noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500,
  seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900,
}

/** Troca números por extenso por algarismos: "cento e vinte reais" vira "120 reais". */
function extensoParaNumero(texto: string): string {
  const palavras = texto.split(/\s+/)
  const saida: string[] = []
  let total = 0
  let parcial = 0
  let dentro = false
  const fechar = () => {
    if (dentro) saida.push(String(total + parcial))
    total = 0
    parcial = 0
    dentro = false
  }
  for (let i = 0; i < palavras.length; i++) {
    const p = palavras[i].replace(/[.,;!?]+$/, '')
    const proxima = (palavras[i + 1] ?? '').replace(/[.,;!?]+$/, '')
    if (p in UNIDADES) {
      parcial += UNIDADES[p]
      dentro = true
    } else if (p === 'mil') {
      total += (parcial || 1) * 1000
      parcial = 0
      dentro = true
    } else if (p === 'e' && dentro && (proxima in UNIDADES || proxima === 'mil')) {
      // "cento e vinte": o "e" liga as partes do mesmo número.
    } else {
      fechar()
      saida.push(palavras[i])
    }
  }
  fechar()
  return saida.join(' ')
}

/** Acha o valor em dinheiro e devolve também o trecho da frase que o continha. */
function acharValor(texto: string): { valor: number | null; trecho: string } {
  const numero = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?`
  const padroes = [
    // "50 reais e 30 centavos", "50 reais"
    new RegExp(String.raw`(?:r\$\s*)?(${numero})\s*(?:reais|real|conto|contos|pila|pilas)(?:\s+e\s+(\d{1,2})(?:\s*centavos?)?)?`),
    // "R$ 50", "R$ 49,90"
    new RegExp(String.raw`r\$\s*(${numero})`),
    // "50 e 30" (reais e centavos sem a palavra)
    new RegExp(String.raw`(${numero})\s+e\s+(\d{2})\b(?!\s*(?:de|do|da|/))`),
    // qualquer número solto, por último
    new RegExp(String.raw`(${numero})`),
  ]
  for (const p of padroes) {
    const m = texto.match(p)
    if (!m) continue
    let bruto = m[1]
    if (bruto.includes(',')) bruto = bruto.replace(/\./g, '').replace(',', '.')
    else if (/^\d{1,3}(\.\d{3})+$/.test(bruto)) bruto = bruto.replace(/\./g, '')
    let valor = Number(bruto)
    if (m[2]) valor += Number(m[2]) / 100
    if (Number.isFinite(valor) && valor > 0) return { valor: Math.round(valor * 100) / 100, trecho: m[0] }
  }
  return { valor: null, trecho: '' }
}

const PALAVRAS_ENTRADA = ['recebi', 'recebemos', 'recebimento', 'entrou', 'entrada', 'ganhei', 'ganhamos', 'me pagou', 'me pagaram', 'deposito', 'depositou', 'vou receber', 'a receber', 'me deve']
const PALAVRAS_SAIDA = ['gastei', 'gastamos', 'paguei', 'pagamos', 'comprei', 'compramos', 'saiu', 'saida', 'vou pagar', 'a pagar', 'devo']
const PALAVRAS_FUTURO = ['vou pagar', 'vou receber', 'a pagar', 'a receber', 'vence', 'vencimento', 'vai pagar', 'vai me pagar', 'me deve', 'devo', 'para pagar', 'pra pagar', 'ainda nao']

function contem(texto: string, termo: string): boolean {
  return new RegExp(String.raw`(^|[^a-z0-9])${termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(texto)
}

export function interpretar(frase: string, dados: Dados): Entendido {
  const original = frase.trim()
  const texto = extensoParaNumero(simples(original))
  const { valor, trecho } = acharValor(texto)

  // Categoria: a que tiver a palavra-chave (ou o próprio nome) mais longa dentro da frase.
  let categoria: Dados['categorias'][number] | null = null
  let tamanho = 0
  for (const c of dados.categorias) {
    for (const termo of [c.nome, ...c.palavras]) {
      const t = simples(termo)
      if (t.length > tamanho && t.length >= 3 && contem(texto, t)) {
        categoria = c
        tamanho = t.length
      }
    }
  }

  // Pessoa já cadastrada cujo nome aparece na frase (a de nome mais longo).
  let pessoaNome = ''
  for (const p of dados.pessoas) {
    const n = simples(p.nome)
    if (n.length >= 3 && n.length > simples(pessoaNome).length && contem(texto, n)) pessoaNome = p.nome
  }

  let tipo: Tipo = 'saida'
  if (PALAVRAS_ENTRADA.some((p) => contem(texto, p))) tipo = 'entrada'
  else if (PALAVRAS_SAIDA.some((p) => contem(texto, p))) tipo = 'saida'
  else if (categoria) tipo = categoria.tipo
  if (categoria && categoria.tipo !== tipo) categoria = null

  const quitado = !PALAVRAS_FUTURO.some((p) => contem(texto, p))

  // Descrição: a frase original sem o trecho do valor.
  let descricao = original
  if (trecho) {
    const semValor = simples(original).indexOf(trecho)
    if (semValor >= 0) descricao = original.slice(0, semValor) + original.slice(semValor + trecho.length)
  }
  descricao = descricao
    .replace(/R\$\s*[\d.,]+/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '')
    .replace(/\s+(de|no valor de|por|foi|deu)$/i, '')
  if (descricao) descricao = descricao[0].toUpperCase() + descricao.slice(1)

  return { frase: original, tipo, valor, categoriaId: categoria?.id ?? null, pessoaNome, descricao, quitado }
}

type Reconhecedor = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

/** Cria o reconhecedor de fala do navegador, ou null se o aparelho não tiver. */
export function criarReconhecedor(): Reconhecedor | null {
  const w = window as unknown as Record<string, new () => Reconhecedor>
  const Classe = w.SpeechRecognition ?? w.webkitSpeechRecognition
  if (!Classe) return null
  const r = new Classe()
  r.lang = 'pt-BR'
  r.interimResults = true
  r.continuous = false
  return r
}
