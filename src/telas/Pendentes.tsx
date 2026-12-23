import { useState } from 'react'
import { dataDeReferencia, emAtraso, falta, titulo, type Lancamento, type Tipo } from '../dados'
import { nomeDoMes } from '../painel'
import { dataBR, reais } from '../formato'

type Props = { tipo: Tipo; lancamentos: Lancamento[]; aoFechar: () => void; aoAbrir: (lancamentoId: string) => void }

type Grupo = { nome: string; total: number; atrasado: number; desde: string; itens: Lancamento[] }

/** Tudo o que está em aberto, juntado por pessoa: quanto falta e desde quando. */
export default function Pendentes({ tipo, lancamentos, aoFechar, aoAbrir }: Props) {
  const [aberto, setAberto] = useState<string | null>(null)
  const entrada = tipo === 'entrada'

  const mapa = new Map<string, Grupo>()
  for (const l of lancamentos) {
    if (l.tipo !== tipo || falta(l) <= 0) continue
    const nome = titulo(l)
    const chave = nome.toLowerCase()
    const g = mapa.get(chave) ?? { nome, total: 0, atrasado: 0, desde: dataDeReferencia(l), itens: [] }
    g.total += falta(l)
    if (emAtraso(l)) g.atrasado += falta(l)
    if (dataDeReferencia(l) < g.desde) g.desde = dataDeReferencia(l)
    g.itens.push(l)
    mapa.set(chave, g)
  }
  const grupos = [...mapa.values()].sort((a, b) => a.desde.localeCompare(b.desde))
  for (const g of grupos) g.itens.sort((a, b) => dataDeReferencia(a).localeCompare(dataDeReferencia(b)))
  const total = Math.round(grupos.reduce((s, g) => s + g.total, 0) * 100) / 100
  const atrasado = Math.round(grupos.reduce((s, g) => s + g.atrasado, 0) * 100) / 100

  return (
    <main className="tela">
      <header className="topo">
        <button className="botao-voltar" onClick={aoFechar}>
          ← Voltar
        </button>
      </header>

      <section className="painel">
        <span className="painel-rotulo">{entrada ? 'Quem me deve' : 'A quem eu devo'}</span>
        <strong className="painel-total">{reais(total)}</strong>
        <div className="painel-duas empilhada">
          <div className="painel-vencido">
            <span className="painel-rotulo">Já venceu</span>
            <strong>{reais(atrasado)}</strong>
          </div>
          <div className="painel-falta">
            <span className="painel-rotulo">Ainda no prazo</span>
            <strong>{reais(Math.round((total - atrasado) * 100) / 100)}</strong>
          </div>
        </div>
      </section>

      {grupos.length === 0 ? (
        <p className="suave centralizado">{entrada ? 'Ninguém está devendo no momento.' : 'Nenhuma conta em aberto.'}</p>
      ) : (
        <>
          <h2 className="titulo-secao">Por pessoa, do mais antigo para o mais recente</h2>
          <ul className="itens">
            {grupos.map((g) => {
              const chave = g.nome.toLowerCase()
              const expandido = aberto === chave
              return (
                <li key={chave}>
                  <button
                    className={`mes-linha${expandido ? ' aberto' : ''}${g.atrasado > 0 ? ' negativo' : ''}`}
                    onClick={() => setAberto(expandido ? null : chave)}
                    aria-expanded={expandido}
                  >
                    <span className="item-texto">
                      <strong className="mes-nome">{g.nome}</strong>
                      <span className="suave">
                        desde {nomeDoMes(g.desde.slice(0, 7)).toLowerCase()} ·{' '}
                        {g.itens.length === 1 ? '1 lançamento' : `${g.itens.length} lançamentos`}
                      </span>
                    </span>
                    <span className="mes-valores">
                      <span className={g.atrasado > 0 ? 'texto-vencido' : 'texto-alerta'}>{reais(g.total)}</span>
                      {g.atrasado > 0 && g.atrasado < g.total && <span className="suave">{reais(g.atrasado)} vencido</span>}
                    </span>
                    <span className="mes-seta">{expandido ? '▾' : '▸'}</span>
                  </button>
                  {expandido && (
                    <div className="mes-detalhe">
                      <ul className="itens">
                        {g.itens.map((l) => (
                          <li key={l.id}>
                            <button className="item compacto" onClick={() => aoAbrir(l.id)}>
                              <span className="item-texto">
                                <strong>{l.descricao || l.categoria?.nome || (entrada ? 'Entrada' : 'Saída')}</strong>
                                <span className="suave">
                                  {emAtraso(l) ? 'venceu em ' : 'vence em '}
                                  {dataBR(dataDeReferencia(l))}
                                </span>
                              </span>
                              <span className="item-valor">
                                <strong className={emAtraso(l) ? 'texto-vencido' : 'texto-alerta'}>{reais(falta(l))}</strong>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </main>
  )
}
