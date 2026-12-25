import { dataDeReferencia, titulo, type Lancamento } from '../dados'
import { reais } from '../formato'

export type Gasto = { categoria: string; valor: number }

export const SEM_CATEGORIA = 'Sem categoria'
export const OUTRAS = 'Demais categorias'
const COR_OUTRAS = '#9aa3ad'
/** Cores fixas, na ordem: cada categoria fica sempre com a mesma cor em todos os gráficos. */
const CORES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
/** Quantas fatias com nome próprio cabem antes de juntar o resto em "Outras". */
const MAXIMO = 6

function somar(pares: { categoria: string; valor: number }[]): Gasto[] {
  const mapa = new Map<string, number>()
  for (const p of pares) mapa.set(p.categoria, (mapa.get(p.categoria) ?? 0) + p.valor)
  return [...mapa.entries()]
    .map(([categoria, valor]) => ({ categoria, valor: Math.round(valor * 100) / 100 }))
    .filter((g) => g.valor > 0)
    .sort((a, b) => b.valor - a.valor)
}

const nomeDaCategoria = (l: Lancamento) => l.categoria?.nome ?? SEM_CATEGORIA

/** Saídas lançadas para o mês (pagas ou não), pelo valor cheio de cada uma. */
export function gastosPrevistos(lancamentos: Lancamento[], mes: string): Gasto[] {
  return somar(
    lancamentos
      .filter((l) => l.tipo === 'saida' && dataDeReferencia(l).startsWith(mes))
      .map((l) => ({ categoria: nomeDaCategoria(l), valor: l.valor })),
  )
}

/** Entradas lançadas para o mês (recebidas ou não), somadas por pessoa (ou pela descrição, sem pessoa). */
export function entradasPrevistas(lancamentos: Lancamento[], mes: string): Gasto[] {
  return somar(
    lancamentos
      .filter((l) => l.tipo === 'entrada' && dataDeReferencia(l).startsWith(mes))
      .map((l) => ({ categoria: titulo(l), valor: l.valor })),
  )
}

/** Pessoas mudam de um mês para o outro: a cor segue a ordem de quem mais pesa no próprio mês. */
export function coresDasPessoas(lancamentos: Lancamento[], mes: string): Map<string, string> {
  return new Map(entradasPrevistas(lancamentos, mes).slice(0, CORES.length).map((g, i) => [g.categoria, CORES[i]]))
}

/** O que foi efetivamente pago no período: '' (tudo), '2026' (ano) ou '2026-12' (mês). */
export function gastosPagos(lancamentos: Lancamento[], periodo: string): Gasto[] {
  return somar(
    lancamentos
      .filter((l) => l.tipo === 'saida')
      .flatMap((l) => l.pagamentos.filter((p) => p.data.startsWith(periodo)).map((p) => ({ categoria: nomeDaCategoria(l), valor: p.valor }))),
  )
}

/** A cor de cada categoria, pela ordem do que mais pesa em todo o histórico de saídas. */
export function coresDasCategorias(lancamentos: Lancamento[]): Map<string, string> {
  const todas = somar(lancamentos.filter((l) => l.tipo === 'saida').map((l) => ({ categoria: nomeDaCategoria(l), valor: l.valor })))
  return new Map(todas.slice(0, CORES.length).map((g, i) => [g.categoria, CORES[i]]))
}

function ponto(angulo: number, raio: number): string {
  const rad = ((angulo - 90) * Math.PI) / 180
  return `${(100 + raio * Math.cos(rad)).toFixed(2)} ${(100 + raio * Math.sin(rad)).toFixed(2)}`
}

/** Fatia em forma de anel, do ângulo `de` ao ângulo `ate` (em graus, sentido horário). */
export function fatia(de: number, ate: number, fora = 88, dentro = 52): string {
  const fim = Math.min(ate, de + 359.99)
  const grande = fim - de > 180 ? 1 : 0
  return `M ${ponto(de, fora)} A ${fora} ${fora} 0 ${grande} 1 ${ponto(fim, fora)} L ${ponto(fim, dentro)} A ${dentro} ${dentro} 0 ${grande} 0 ${ponto(de, dentro)} Z`
}

export const porcento = (parte: number, todo: number) => {
  const p = (parte / todo) * 100
  return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`
}

/** Com nome próprio: só categorias que têm cor fixa, até o máximo. O resto vira "Demais categorias". */
export function montarFatias(gastos: Gasto[], cores: Map<string, string>, maximo = MAXIMO): (Gasto & { cor: string })[] {
  const comCor = gastos.filter((g) => cores.has(g.categoria)).slice(0, maximo)
  const resto = gastos.filter((g) => !comCor.includes(g))
  const fatias = comCor.map((g) => ({ ...g, cor: cores.get(g.categoria) as string }))
  if (resto.length === 1 && !cores.has(resto[0].categoria)) fatias.push({ ...resto[0], cor: COR_OUTRAS })
  else if (resto.length > 0) fatias.push({ categoria: OUTRAS, valor: Math.round(resto.reduce((s, g) => s + g.valor, 0) * 100) / 100, cor: COR_OUTRAS })
  return fatias
}

type Props = { titulo: string; gastos: Gasto[]; cores: Map<string, string>; vazio?: string }

/** Gráfico redondo com a divisão das saídas por categoria, e a lista com valor e percentual. */
export default function GraficoGastos({ titulo, gastos, cores, vazio = 'Nenhuma saída neste período.' }: Props) {
  const total = Math.round(gastos.reduce((s, g) => s + g.valor, 0) * 100) / 100

  const fatias = montarFatias(gastos, cores)

  let angulo = 0
  const arcos = fatias.map((f) => {
    const de = angulo
    angulo += (f.valor / total) * 360
    return { ...f, d: fatia(de, angulo) }
  })

  return (
    <section className="pizza">
      <header className="pizza-topo">
        <span className="pizza-titulo">{titulo}</span>
        <strong>{reais(total)}</strong>
      </header>
      {total <= 0 ? (
        <p className="pizza-vazio">{vazio}</p>
      ) : (
        <div className="pizza-corpo">
          <svg viewBox="0 0 200 200" role="img" aria-label={`${titulo}: ${fatias.map((f) => `${f.categoria} ${porcento(f.valor, total)}`).join(', ')}`}>
            {arcos.map((a) => (
              <path key={a.categoria} d={a.d} fill={a.cor}>
                <title>{`${a.categoria}: ${reais(a.valor)} (${porcento(a.valor, total)})`}</title>
              </path>
            ))}
            <text x="100" y="106" textAnchor="middle" className="pizza-centro-numero">
              {gastos.length}
            </text>
            <text x="100" y="124" textAnchor="middle" className="pizza-centro-rotulo">
              {gastos.length === 1 ? 'categoria' : 'categorias'}
            </text>
          </svg>
          <ul className="pizza-legenda">
            {fatias.map((f) => (
              <li key={f.categoria}>
                <span className="pizza-cor" style={{ background: f.cor }} aria-hidden="true" />
                <span className="pizza-nome">{f.categoria}</span>
                <span className="pizza-valor">{reais(f.valor)}</span>
                <strong className="pizza-pct">{porcento(f.valor, total)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
