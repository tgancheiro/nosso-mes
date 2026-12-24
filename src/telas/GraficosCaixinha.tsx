import type { Caixinha } from '../dados'
import { hoje, reais } from '../formato'
import { mudarMes, nomeDoMes } from '../painel'

/** Anel de progresso: quanto da meta já foi alcançado, com o percentual no centro. */
export function Anel({ parte, todo, tamanho = 76, rotulo }: { parte: number; todo: number; tamanho?: number; rotulo: string }) {
  const fracao = todo > 0 ? Math.max(0, Math.min(1, parte / todo)) : 0
  const raio = 40
  const volta = 2 * Math.PI * raio
  const completo = fracao >= 1
  return (
    <svg
      className={completo ? 'anel completo' : 'anel'}
      viewBox="0 0 100 100"
      width={tamanho}
      height={tamanho}
      role="img"
      aria-label={`${rotulo}: ${Math.round(fracao * 100)}%`}
    >
      <circle className="anel-fundo" cx="50" cy="50" r={raio} />
      <circle
        className="anel-valor"
        cx="50"
        cy="50"
        r={raio}
        strokeDasharray={`${fracao * volta} ${volta}`}
        transform="rotate(-90 50 50)"
      />
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central">
        {completo ? '✓' : `${Math.round(fracao * 100)}%`}
      </text>
    </svg>
  )
}

/** Total guardado ou abatido em cada um dos últimos seis meses. */
export function porMes(c: Caixinha, quantos = 6) {
  const atual = hoje().slice(0, 7)
  return Array.from({ length: quantos }, (_, i) => mudarMes(atual, i - quantos + 1)).map((mes) => ({
    mes,
    valor: Math.round(c.aportes.filter((a) => a.data.startsWith(mes)).reduce((s, a) => s + a.valor, 0) * 100) / 100,
  }))
}

/** Quantos meses seguidos, terminando no mês atual ou no anterior, a meta mensal foi batida. */
export function sequencia(c: Caixinha): number {
  if (!c.meta_mensal) return 0
  const meses = porMes(c, 24).reverse()
  // O mês atual ainda está em andamento: se não bateu, a contagem começa no anterior.
  const inicio = meses[0].valor >= c.meta_mensal ? 0 : 1
  let n = 0
  for (let i = inicio; i < meses.length && meses[i].valor >= c.meta_mensal; i++) n++
  return n
}

/** Barras dos últimos seis meses, com uma linha tracejada na meta mensal. */
export function GraficoMeses({ caixinha: c }: { caixinha: Caixinha }) {
  const meses = porMes(c)
  const meta = c.meta_mensal ?? 0
  const topo = Math.max(meta, ...meses.map((m) => m.valor), 1) * 1.15
  const L = 320
  const A = 170
  const base = 140
  const altura = 120
  const passo = L / meses.length
  const y = (v: number) => base - (Math.max(0, v) / topo) * altura
  const curto = (mes: string) => nomeDoMes(mes).slice(0, 3).toLowerCase()

  return (
    <svg className="grafico-cx" viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Valor de cada um dos últimos seis meses">
      <line className="cx-eixo" x1="0" y1={base} x2={L} y2={base} />
      {meses.map((m, i) => {
        const bateu = meta > 0 && m.valor >= meta
        const h = base - y(m.valor)
        const x = i * passo + passo * 0.22
        const larg = passo * 0.56
        return (
          <g key={m.mes}>
            <title>{`${nomeDoMes(m.mes)}: ${reais(m.valor)}${meta ? ` de ${reais(meta)}` : ''}`}</title>
            {h > 0 && (
              <path
                className={bateu ? 'cx-barra-mes bateu' : 'cx-barra-mes'}
                d={`M${x},${base} V${base - h + Math.min(4, h)} q0,-${Math.min(4, h)} ${Math.min(4, h)},-${Math.min(4, h)} H${x + larg - Math.min(4, h)} q${Math.min(4, h)},0 ${Math.min(4, h)},${Math.min(4, h)} V${base} Z`}
              />
            )}
            {bateu && (
              <text className="cx-check" x={x + larg / 2} y={base - h - 6} textAnchor="middle">
                ✓
              </text>
            )}
            <text className="cx-rotulo-mes" x={x + larg / 2} y={base + 16} textAnchor="middle">
              {curto(m.mes)}
            </text>
          </g>
        )
      })}
      {meta > 0 && (
        <>
          <line className="cx-linha-meta" x1="0" y1={y(meta)} x2={L} y2={y(meta)} />
          <text className="cx-rotulo-meta" x={2} y={y(meta) - 5}>
            meta {reais(meta)}
          </text>
        </>
      )}
    </svg>
  )
}

/** Em quantos meses a meta termina, mantendo um valor por mês. Conta o que ainda falta fazer no mês atual. */
export function previsao(falta: number, porMesValor: number, jaNoMes: number) {
  if (falta <= 0 || porMesValor <= 0) return null
  const atual = hoje().slice(0, 7)
  const restoDoMes = Math.max(0, porMesValor - Math.max(0, jaNoMes))
  if (falta <= restoDoMes) return { meses: 1, fim: atual }
  const depois = Math.ceil((falta - restoDoMes) / porMesValor)
  return { meses: depois + (restoDoMes > 0 ? 1 : 0), fim: mudarMes(atual, depois) }
}

/**
 * Evolução: linha cheia com o caminho já feito e linha tracejada com o que falta,
 * seguindo a meta mensal até o fim.
 */
export function GraficoEvolucao({ caixinha: c }: { caixinha: Caixinha }) {
  const quitar = c.tipo === 'quitar'
  const alvo = quitar ? (c.saldo_devedor_inicial ?? 0) : (c.meta_total ?? 0)
  const atual = hoje().slice(0, 7)
  const primeiro = c.aportes.length > 0 ? c.aportes[0].data.slice(0, 7) : atual
  const inicio = primeiro < atual ? primeiro : atual

  // Passado: um ponto por mês, do mês anterior ao primeiro movimento até hoje.
  const passado: { mes: string; valor: number }[] = [{ mes: mudarMes(inicio, -1), valor: quitar ? alvo : 0 }]
  let soma = 0
  for (let m = inicio; m <= atual; m = mudarMes(m, 1)) {
    soma += c.aportes.filter((a) => a.data.startsWith(m)).reduce((s, a) => s + a.valor, 0)
    passado.push({ mes: m, valor: quitar ? Math.max(0, alvo - soma) : soma })
  }
  const agora = passado[passado.length - 1]
  const falta = quitar ? agora.valor : Math.max(0, alvo - agora.valor)
  const noMes = c.aportes.filter((a) => a.data.startsWith(atual)).reduce((s, a) => s + a.valor, 0)
  const p = alvo > 0 && c.meta_mensal ? previsao(falta, c.meta_mensal, noMes) : null
  const fim = p ? p.fim : atual

  const indice = (mes: string) => {
    const [a, m] = mes.split('-').map(Number)
    const [a0, m0] = passado[0].mes.split('-').map(Number)
    return (a - a0) * 12 + (m - m0)
  }
  const total = Math.max(1, indice(fim))
  const topo = Math.max(alvo, ...passado.map((x) => x.valor), 1)
  const L = 320
  const A = 180
  const esq = 8
  const dir = 312
  const cima = 24
  const baixo = 146
  const x = (mes: string) => esq + (indice(mes) / total) * (dir - esq)
  const y = (v: number) => baixo - (v / topo) * (baixo - cima)
  const curto = (mes: string) => `${nomeDoMes(mes).slice(0, 3).toLowerCase()}/${mes.slice(2, 4)}`
  const linha = passado.map((pt, i) => `${i === 0 ? 'M' : 'L'}${x(pt.mes).toFixed(1)},${y(pt.valor).toFixed(1)}`).join(' ')
  const final = quitar ? 0 : alvo

  return (
    <svg className="grafico-cx" viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Evolução: hoje em ${reais(agora.valor)}${p ? `, previsão de terminar em ${nomeDoMes(fim)}` : ''}`}>
      <line className="cx-eixo" x1={esq} y1={baixo} x2={dir} y2={baixo} />
      {!quitar && alvo > 0 && <line className="cx-linha-meta" x1={esq} y1={y(alvo)} x2={dir} y2={y(alvo)} />}
      <path className="cx-evolucao" d={linha} />
      {p && fim !== atual && (
        <line className="cx-projecao" x1={x(atual)} y1={y(agora.valor)} x2={x(fim)} y2={y(final)} />
      )}
      <circle className="cx-ponto" cx={x(atual)} cy={y(agora.valor)} r="5" />
      <text className="cx-rotulo-ponto" x={Math.min(dir - 4, Math.max(esq + 4, x(atual)))} y={y(agora.valor) - 10} textAnchor={x(atual) > L * 0.6 ? 'end' : 'start'}>
        hoje {reais(agora.valor)}
      </text>
      {p && fim !== atual && <circle className="cx-ponto fim" cx={x(fim)} cy={y(final)} r="5" />}
      <text className="cx-rotulo-mes" x={esq} y={baixo + 16}>
        {curto(passado[0].mes)}
      </text>
      <text className="cx-rotulo-mes" x={dir} y={baixo + 16} textAnchor="end">
        {curto(fim)}
      </text>
      {!quitar && alvo > 0 && (
        <text className="cx-rotulo-meta" x={esq} y={y(alvo) - 5}>
          objetivo {reais(alvo)}
        </text>
      )}
    </svg>
  )
}
