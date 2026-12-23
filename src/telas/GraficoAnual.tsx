import { reais } from '../formato'

export type MesDoGrafico = { mes: string; nome: string; entrou: number; saiu: number }

type Props = { meses: MesDoGrafico[]; selecionado: string | null; aoSelecionar: (mes: string) => void }

const LARGURA = 360
const ALTURA = 190
const ESQUERDA = 46
const DIREITA = 4
const TOPO = 10
const BASE = ALTURA - 24
const BARRA = 9
const VAO = 2

const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })

/** Arredonda o topo da escala para um número "redondo" (1, 2, 2,5 ou 5 vezes uma potência de 10). */
function topoDaEscala(maximo: number): number {
  if (maximo <= 0) return 100
  const potencia = 10 ** Math.floor(Math.log10(maximo))
  const passo = [1, 2, 2.5, 5, 10].find((p) => p * potencia >= maximo) ?? 10
  return passo * potencia
}

/** Barra com as pontas de cima arredondadas e a base reta, apoiada no eixo. */
function barra(x: number, altura: number): string {
  const r = Math.min(3, altura)
  const y = BASE - altura
  return `M${x},${BASE} V${y + r} Q${x},${y} ${x + r},${y} H${x + BARRA - r} Q${x + BARRA},${y} ${x + BARRA},${y + r} V${BASE} Z`
}

export default function GraficoAnual({ meses, selecionado, aoSelecionar }: Props) {
  const maximo = Math.max(...meses.map((m) => Math.max(m.entrou, m.saiu)))
  const topo = topoDaEscala(maximo)
  const escala = (v: number) => (v / topo) * (BASE - TOPO)
  const coluna = (LARGURA - ESQUERDA - DIREITA) / 12
  const escolhido = meses.find((m) => m.mes === selecionado)

  return (
    <section className="grafico">
      <div className="grafico-legenda">
        <span>
          <i className="amostra recebido" /> Recebido
        </span>
        <span>
          <i className="amostra pago" /> Pago
        </span>
      </div>

      <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label="Recebido e pago em cada mês do ano">
        {[0, 0.5, 1].map((f) => {
          const y = BASE - f * (BASE - TOPO)
          return (
            <g key={f}>
              <line x1={ESQUERDA} x2={LARGURA - DIREITA} y1={y} y2={y} className={f === 0 ? 'eixo' : 'grade'} />
              <text x={ESQUERDA - 6} y={y + 4} textAnchor="end" className="rotulo-eixo">
                {compacto.format(topo * f)}
              </text>
            </g>
          )
        })}

        {meses.map((m, i) => {
          const x0 = ESQUERDA + i * coluna
          const centro = x0 + coluna / 2
          const ativo = m.mes === selecionado
          return (
            <g key={m.mes} className={selecionado && !ativo ? 'coluna apagada' : 'coluna'}>
              {ativo && <rect x={x0} y={TOPO - 4} width={coluna} height={BASE - TOPO + 4} className="realce" />}
              {m.entrou > 0 && <path d={barra(centro - BARRA - VAO / 2, escala(m.entrou))} className="barra-recebido" />}
              {m.saiu > 0 && <path d={barra(centro + VAO / 2, escala(m.saiu))} className="barra-pago" />}
              <text x={centro} y={ALTURA - 7} textAnchor="middle" className={ativo ? 'rotulo-mes ativo' : 'rotulo-mes'}>
                {m.nome.slice(0, 3).toLowerCase()}
              </text>
              {/* Área de toque: a coluna inteira, maior que as barras. */}
              <rect
                x={x0}
                y={0}
                width={coluna}
                height={ALTURA}
                fill="transparent"
                role="button"
                tabIndex={0}
                aria-label={`${m.nome}: recebido ${reais(m.entrou)}, pago ${reais(m.saiu)}`}
                onClick={() => aoSelecionar(m.mes)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') aoSelecionar(m.mes)
                }}
              >
                <title>{`${m.nome}: recebido ${reais(m.entrou)} · pago ${reais(m.saiu)}`}</title>
              </rect>
            </g>
          )
        })}
      </svg>

      <p className="grafico-leitura" aria-live="polite">
        {escolhido ? (
          <>
            <strong>{escolhido.nome}</strong>
            <span>
              <i className="amostra recebido" /> {reais(escolhido.entrou)}
            </span>
            <span>
              <i className="amostra pago" /> {reais(escolhido.saiu)}
            </span>
          </>
        ) : maximo === 0 ? (
          'Nenhum valor recebido ou pago neste ano.'
        ) : (
          'Toque num mês do gráfico para ver os valores.'
        )}
      </p>
    </section>
  )
}
