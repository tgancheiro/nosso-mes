import { useState } from 'react'
import {
  dataDeReferencia,
  emAtraso,
  falta,
  situacao,
  titulo,
  totalPago,
  type Lancamento,
  type Tipo,
} from '../dados'
import { dataBR, reais } from '../formato'
import { mesAtual, mudarMes, nomeDoMes } from '../painel'

type Filtro = 'feito' | 'vencido' | 'afazer' | null

type Props = {
  tipo: Tipo
  lancamentos: Lancamento[]
  /** Mês de referência (AAAA-MM): a lista mostra só o que vence ou foi lançado nele. */
  mes: string
  aoMudarMes: (mes: string) => void
  aoAbrir: (id: string) => void
}

export default function Lista({ tipo, lancamentos, mes, aoMudarMes, aoAbrir }: Props) {
  const [recentesPrimeiro, setRecentesPrimeiro] = useState(true)
  const [filtro, setFiltro] = useState<Filtro>(null)
  const entrada = tipo === 'entrada'

  const itens = lancamentos
    .filter((l) => l.tipo === tipo && dataDeReferencia(l).startsWith(mes))
    .sort((a, b) => {
      const ordem = dataDeReferencia(a).localeCompare(dataDeReferencia(b))
      return recentesPrimeiro ? -ordem : ordem
    })

  const total = itens.reduce((s, l) => s + l.valor, 0)
  const pago = itens.reduce((s, l) => s + totalPago(l), 0)
  // Parte do que falta cujo vencimento já passou.
  const vencido = itens.filter(emAtraso).reduce((s, l) => s + falta(l), 0)

  const visiveis = itens.filter((l) => {
    if (filtro === 'feito') return totalPago(l) > 0
    if (filtro === 'vencido') return emAtraso(l)
    if (filtro === 'afazer') return situacao(l) !== 'quitado' && !emAtraso(l)
    return true
  })

  const tituloDaLista =
    filtro === 'feito'
      ? entrada
        ? 'Quem já pagou'
        : 'O que já foi pago'
      : filtro === 'vencido'
        ? entrada
          ? 'Quem está devendo (vencido)'
          : 'Contas vencidas'
        : filtro === 'afazer'
          ? entrada
            ? 'A receber (ainda no prazo)'
            : 'A pagar (ainda no prazo)'
          : 'Lançamentos'

  const alternar = (f: Filtro) => setFiltro(filtro === f ? null : f)

  return (
    <main className="tela com-barra">
      <header className="topo">
        <h1 className={entrada ? 'cor-entrada' : 'cor-saida'}>{entrada ? 'Entradas' : 'Saídas'}</h1>
        <button className="botao-texto" onClick={() => setRecentesPrimeiro(!recentesPrimeiro)}>
          {recentesPrimeiro ? 'Recentes primeiro' : 'Antigas primeiro'}
        </button>
      </header>

      <div className="seletor-mes">
        <button aria-label="Mês anterior" onClick={() => aoMudarMes(mudarMes(mes, -1))}>
          ‹
        </button>
        <div>
          <strong>{nomeDoMes(mes)}</strong>
          {mes !== mesAtual() && (
            <button className="botao-texto" onClick={() => aoMudarMes(mesAtual())}>
              Voltar para o mês atual
            </button>
          )}
        </div>
        <button aria-label="Próximo mês" onClick={() => aoMudarMes(mudarMes(mes, 1))}>
          ›
        </button>
      </div>

      {itens.length === 0 ? (
        <p className="suave centralizado">
          Nenhuma {entrada ? 'entrada' : 'saída'} em {nomeDoMes(mes).toLowerCase()}.
        </p>
      ) : (
        <>
          <section className="painel">
            <span className="painel-rotulo">
              Previsão de {entrada ? 'entrada' : 'saída'} · {itens.length}{' '}
              {itens.length === 1 ? 'lançamento' : 'lançamentos'}
            </span>
            <strong className="painel-total">{reais(total)}</strong>
            <div className="painel-barra" aria-hidden="true">
              <div className="feito" style={{ width: `${total > 0 ? (pago / total) * 100 : 0}%` }} />
              <div className="vencido" style={{ width: `${total > 0 ? (vencido / total) * 100 : 0}%` }} />
            </div>
            <div className="painel-partes">
              <button
                className={filtro === 'feito' ? 'painel-feito ativo' : 'painel-feito'}
                aria-pressed={filtro === 'feito'}
                onClick={() => alternar('feito')}
              >
                <span className="painel-rotulo">{entrada ? 'Recebido' : 'Pago'}</span>
                <strong>{reais(pago)}</strong>
              </button>
              <button
                className={filtro === 'vencido' ? 'painel-vencido ativo' : 'painel-vencido'}
                aria-pressed={filtro === 'vencido'}
                onClick={() => alternar('vencido')}
              >
                <span className="painel-rotulo">Vencido</span>
                <strong>{reais(vencido)}</strong>
              </button>
              <button
                className={filtro === 'afazer' ? 'painel-falta ativo' : 'painel-falta'}
                aria-pressed={filtro === 'afazer'}
                onClick={() => alternar('afazer')}
              >
                <span className="painel-rotulo">{entrada ? 'A receber' : 'A pagar'}</span>
                <strong>{reais(total - pago - vencido)}</strong>
              </button>
            </div>
          </section>

          <div className="cabeca-lista">
            <h2 className="titulo-secao">{tituloDaLista}</h2>
            {filtro && (
              <button className="botao-voltar" onClick={() => setFiltro(null)}>
                ← Ver todos
              </button>
            )}
          </div>
          {visiveis.length === 0 && <p className="suave">Nenhum lançamento nesta situação.</p>}

          <ul className="itens">
            {visiveis.map((l) => {
              const s = situacao(l)
              return (
                <li key={l.id}>
                  <button className="item" onClick={() => aoAbrir(l.id)}>
                    <span className="item-texto">
                      <strong>{titulo(l)}</strong>
                      <span className="suave">
                        {l.vencimento ? 'vence ' : ''}
                        {dataBR(dataDeReferencia(l))}
                        {l.categoria ? ` · ${l.categoria.nome}` : ''}
                      </span>
                      {emAtraso(l) && <span className="selo atraso">em atraso</span>}
                      {s === 'quitado' && l.vencimento && (
                        <span className="selo ok">{entrada ? 'recebido' : 'pago'}</span>
                      )}
                    </span>
                    <span className="item-valor">
                      <strong className={entrada ? 'cor-entrada' : 'cor-saida'}>{reais(l.valor)}</strong>
                      {s === 'parcial' && (
                        <>
                          <span className="cor-pago">
                            {entrada ? 'recebido' : 'pago'} {reais(totalPago(l))}
                          </span>
                          <span className="suave">falta {reais(falta(l))}</span>
                        </>
                      )}
                      {s === 'aberto' && <span className="suave">em aberto</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </main>
  )
}
