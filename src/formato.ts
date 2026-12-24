const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function reais(valor: number): string {
  return moeda.format(valor)
}

/** Converte "1.234,56", "1234.56" ou "50" em número. Devolve null se não for um valor válido. */
export function lerValor(texto: string): number | null {
  let t = texto.replace(/[R$\s]/g, '')
  if (t === '') return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  const n = Number(t)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100) / 100
}

/** Data de hoje no fuso do aparelho, no formato AAAA-MM-DD. */
export function hoje(): string {
  const d = new Date()
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
}

/** "2026-12-23" vira "23/12/2026". */
export function dataBR(iso: string): string {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

/** Como lerValor, mas aceita zero e valores negativos (para saldo em conta). */
export function lerSaldo(texto: string): number | null {
  let t = texto.replace(/[R$\s]/g, '').replace('\u2212', '-')
  if (t === '' || t === '-') return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return Math.round(n * 100) / 100
}

/**
 * Máscara do campo de valor: a pessoa digita só os números e a vírgula dos centavos
 * entra sozinha. "1" vira "0,01", "150" vira "1,50", "150000" vira "1.500,00".
 */
export function mascaraValor(texto: string, aceitaNegativo = false): string {
  const negativo = aceitaNegativo && /^\s*[-\u2212]/.test(texto)
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '')
  if (digitos === '') return negativo ? '-' : ''
  const cheio = digitos.padStart(3, '0')
  const inteiro = cheio.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${negativo ? '-' : ''}${inteiro},${cheio.slice(-2)}`
}

/** Domingo e sábado da semana de hoje, no formato AAAA-MM-DD. */
export function semanaAtual(): [string, string] {
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const inicio = new Date()
  inicio.setDate(inicio.getDate() - inicio.getDay())
  const fim = new Date(inicio)
  fim.setDate(inicio.getDate() + 6)
  return [iso(inicio), iso(fim)]
}
