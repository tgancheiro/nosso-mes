import { useState } from 'react'
import { titulo, type Lancamento } from '../dados'
import { nomeDoMes, resultadoDoMes } from '../painel'
import { dataBR, hoje, reais } from '../formato'
import GraficoAnual from './GraficoAnual'
import GraficoGastos, { coresDasCategorias, gastosPagos } from './GraficoGastos'

type Props = { lancamentos: Lancamento[]; aoAbrir: (lancamentoId: string) => void }

type Movimento = { chave: string; lancamentoId: string; entrada: boolean; titulo: string; valor: number; data: string }

/** Tudo o que foi efetivamente recebido ou pago no mês, em ordem de data. */
function movimentosDoMes(lancamentos: Lancamento[], mes: string): Movimento[] {
  return lancamentos
    .flatMap((l) =>
      l.pagamentos
        .filter((p) => p.data.startsWith(mes))
        .map((p) => ({
          chave: p.id,
          lancamentoId: l.id,
          entrada: l.tipo === 'entrada',
          titulo: titulo(l),
          valor: p.valor,
          data: p.data,
        })),
    )
    .sort((a, b) => a.data.localeCompare(b.data))
}

export default function Anual({ lancamentos, aoAbrir }: Props) {
  const anoAtual = Number(hoje().slice(0, 4))
  const [ano, setAno] = useState(anoAtual)
  const [aberto, setAberto] = useState<string | null>(null)
  // No detalhe do mês: mostrar só entradas, só saídas ou ambos (null).
  const [so, setSo] = useState<'entrada' | 'saida' | null>(null)

  const meses = Array.from({ length: 12 }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, '0')}`
    return { mes, ...resultadoDoMes(lancamentos, mes) }
  })
  const entrou = Math.round(meses.reduce((s, m) => s + m.entrou, 0) * 100) / 100
  const saiu = Math.round(meses.reduce((s, m) => s + m.saiu, 0) * 100) / 100
  const saldo = Math.round((entrou - saiu) * 100) / 100

  // Relatório geral: soma de tudo o que já foi recebido e pago, em todos os anos.
  const [geral, setGeral] = useState(false)
  const cores = coresDasCategorias(lancamentos)
  const pagos = lancamentos.flatMap((l) => l.pagamentos.map((p) => ({ entrada: l.tipo === 'entrada', valor: p.valor, ano: p.data.slice(0, 4) })))
  const recebiTotal = Math.round(pagos.filter((p) => p.entrada).reduce((s, p) => s + p.valor, 0) * 100) / 100
  const pagueiTotal = Math.round(pagos.filter((p) => !p.entrada).reduce((s, p) => s + p.valor, 0) * 100) / 100
  const saldoTotal = Math.round((recebiTotal - pagueiTotal) * 100) / 100
  const anos = pagos.map((p) => p.ano).sort()
  const periodo = anos.length === 0 ? '' : anos[0] === anos[anos.length - 1] ? anos[0] : `${anos[0]} a ${anos[anos.length - 1]}`

  if (geral)
    return (
      <main className="tela com-barra">
        <header className="topo tarja">
          <h1>Relatório geral</h1>
        </header>
        <div className="tarja-acao">
          <button className="botao-texto" onClick={() => setGeral(false)}>
            ← Voltar
          </button>
        </div>
        <section className="painel">
          <span className="painel-rotulo">Resultado geral{periodo && ` · ${periodo}`}</span>
          <strong className={saldoTotal < 0 ? 'painel-total negativo' : 'painel-total'}>{reais(saldoTotal)}</strong>
          <div className="painel-duas empilhada">
            <div className="painel-feito">
              <span className="painel-rotulo">Recebi no total</span>
              <strong>{reais(recebiTotal)}</strong>
            </div>
            <div className="painel-vencido">
              <span className="painel-rotulo">Paguei no total</span>
              <strong>{reais(pagueiTotal)}</strong>
            </div>
          </div>
        </section>
        <p className="suave centralizado">Soma de tudo o que foi efetivamente recebido e pago em todos os anos.</p>
        <GraficoGastos titulo={`No que foi gasto${periodo && ` · ${periodo}`}`} gastos={gastosPagos(lancamentos, '')} cores={cores} />
      </main>
    )

  function mudarAno(novo: number) {
    setAno(novo)
    setAberto(null)
  }

  return (
    <main className="tela com-barra larga">
      <header className="topo tarja">
        <h1>Relatório anual</h1>
      </header>
      <div className="tarja-acao">
        <button className="botao secundario compacto" onClick={() => setGeral(true)}>
          Relatório geral
        </button>
      </div>

      <div className="coluna">
      <div className="seletor-mes">
        <button aria-label="Ano anterior" onClick={() => mudarAno(ano - 1)}>
          ‹
        </button>
        <div>
          <strong>{ano}</strong>
          {ano !== anoAtual && (
            <button className="botao-texto" onClick={() => mudarAno(anoAtual)}>
              Voltar para {anoAtual}
            </button>
          )}
        </div>
        <button aria-label="Próximo ano" onClick={() => mudarAno(ano + 1)}>
          ›
        </button>
      </div>

      <GraficoAnual
        meses={meses.map((m) => ({ mes: m.mes, nome: nomeDoMes(m.mes).split(' ')[0], entrou: m.entrou, saiu: m.saiu }))}
        selecionado={aberto}
        aoSelecionar={(mes) => setAberto(aberto === mes ? null : mes)}
      />

      <section className="painel">
        <span className="painel-rotulo">Resultado de {ano}</span>
        <strong className={saldo < 0 ? 'painel-total negativo' : 'painel-total'}>{reais(saldo)}</strong>
        <div className="painel-duas">
          <div className="painel-feito">
            <span className="painel-rotulo">Recebi no ano</span>
            <strong>{reais(entrou)}</strong>
          </div>
          <div className="painel-vencido">
            <span className="painel-rotulo">Paguei no ano</span>
            <strong>{reais(saiu)}</strong>
          </div>
        </div>
      </section>

      <GraficoGastos titulo={`No que foi gasto em ${ano}`} gastos={gastosPagos(lancamentos, String(ano))} cores={cores} vazio="Nada foi pago neste ano." />

      </div>
      <div className="coluna">
      <h2 className="titulo-secao">Mês a mês</h2>
      <ul className="itens">
        {meses.map((m) => {
          const expandido = aberto === m.mes
          const vazio = m.entrou === 0 && m.saiu === 0
          const nome = nomeDoMes(m.mes).split(' ')[0]
          return (
            <li key={m.mes}>
              <button
                className={`mes-linha${expandido ? ' aberto' : ''}${m.saiu > m.entrou ? ' negativo' : ''}`}
                aria-expanded={expandido}
                onClick={() => setAberto(expandido ? null : m.mes)}
              >
                <strong className="mes-nome">{nome}</strong>
                {vazio ? (
                  <span className="suave">sem movimento</span>
                ) : (
                  <span className="mes-valores">
                    <span className="texto-ok">+ {reais(m.entrou)}</span>
                    <span className="texto-vencido">− {reais(m.saiu)}</span>
                  </span>
                )}
                <span className="mes-seta">{expandido ? '▾' : '▸'}</span>
              </button>

              {expandido && (
                <div className="mes-detalhe">
                  <div className="mes-topo">
                    <p className="mes-saldo">
                      Resultado do mês: <strong>{reais(m.saldo)}</strong>
                    </p>
                    {!vazio && (
                      <div className="mes-filtro">
                        <button
                          className={so === 'entrada' ? 'filtro-entrada ativo' : 'filtro-entrada'}
                          aria-pressed={so === 'entrada'}
                          onClick={() => setSo(so === 'entrada' ? null : 'entrada')}
                        >
                          Entradas
                        </button>
                        <button
                          className={so === 'saida' ? 'filtro-saida ativo' : 'filtro-saida'}
                          aria-pressed={so === 'saida'}
                          onClick={() => setSo(so === 'saida' ? null : 'saida')}
                        >
                          Saídas
                        </button>
                      </div>
                    )}
                  </div>
                  {so && !vazio && (
                    <p className="suave">
                      Mostrando só {so === 'entrada' ? 'entradas' : 'saídas'}. Toque de novo no botão para ver ambos.
                    </p>
                  )}
                  {m.saiu > 0 && so !== 'entrada' && (
                    <GraficoGastos titulo={`No que foi gasto em ${nome.toLowerCase()}`} gastos={gastosPagos(lancamentos, m.mes)} cores={cores} />
                  )}
                  {vazio ? (
                    <p className="suave">Nada foi recebido nem pago neste mês.</p>
                  ) : (
                    <ul className="itens">
                      {movimentosDoMes(lancamentos, m.mes)
                        .filter((mv) => so === null || mv.entrada === (so === 'entrada'))
                        .map((mv) => (
                        <li key={mv.chave}>
                          <button className="item compacto" onClick={() => aoAbrir(mv.lancamentoId)}>
                            <span className="item-texto">
                              <strong>{mv.titulo}</strong>
                              <span className="suave">
                                {mv.entrada ? 'recebido' : 'pago'} em {dataBR(mv.data)}
                              </span>
                            </span>
                            <span className="item-valor">
                              <strong className={mv.entrada ? 'texto-ok' : 'texto-vencido'}>
                                {mv.entrada ? '+' : '−'} {reais(mv.valor)}
                              </strong>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      </div>
    </main>
  )
}
