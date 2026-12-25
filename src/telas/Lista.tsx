import { useState, type CSSProperties } from 'react'
import RoscaSaidas from './RoscaSaidas'
import IconeCategoria from './IconeCategoria'
import { perguntar } from './Popup'
import {
  dataDeReferencia,
  emAtraso,
  excluirPagamento,
  falta,
  registrarPagamento,
  rotuloParcela,
  situacao,
  titulo,
  totalPago,
  type Lancamento,
  type Tipo,
} from '../dados'
import { dataBR, hoje, reais, semanaAtual } from '../formato'
import { mesAtual, mudarMes, nomeDoMes } from '../painel'
import { coresDasCategorias, gastosPrevistos, SEM_CATEGORIA } from './GraficoGastos'

type Filtro = 'feito' | 'vencido' | 'afazer' | null
type Periodo = 'dia' | 'semana' | null

type Props = {
  tipo: Tipo
  lancamentos: Lancamento[]
  /** Mês de referência (AAAA-MM): a lista mostra só o que vence ou foi lançado nele. */
  mes: string
  aoMudarMes: (mes: string) => void
  aoAbrir: (id: string) => void
  /** Chamado depois de confirmar ou desfazer um pagamento pela caixinha. */
  aoMudar: () => Promise<void> | void
}

export default function Lista({ tipo, lancamentos, mes, aoMudarMes, aoAbrir, aoMudar }: Props) {
  const [recentesPrimeiro, setRecentesPrimeiro] = useState(true)
  const [filtro, setFiltro] = useState<Filtro>(null)
  const [periodo, setPeriodo] = useState<Periodo>(null)
  const [categoria, setCategoria] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const entrada = tipo === 'entrada'

  const ordenar = (a: Lancamento, b: Lancamento) => {
    const ordem = dataDeReferencia(a).localeCompare(dataDeReferencia(b))
    return recentesPrimeiro ? -ordem : ordem
  }

  const itens = lancamentos.filter((l) => l.tipo === tipo && dataDeReferencia(l).startsWith(mes)).sort(ordenar)

  // "Hoje" e "Esta semana" olham a data, não o mês: uma semana pode pegar dois meses.
  const [inicioSemana, fimSemana] = semanaAtual()
  const doPeriodo =
    periodo === null
      ? itens
      : lancamentos
          .filter((l) => {
            if (l.tipo !== tipo) return false
            const d = dataDeReferencia(l)
            return periodo === 'dia' ? d === hoje() : d >= inicioSemana && d <= fimSemana
          })
          .sort(ordenar)

  const total = itens.reduce((s, l) => s + l.valor, 0)
  const pago = itens.reduce((s, l) => s + totalPago(l), 0)
  // Parte do que falta cujo vencimento já passou.
  const vencido = itens.filter(emAtraso).reduce((s, l) => s + falta(l), 0)

  const visiveis = doPeriodo.filter((l) => {
    if (categoria && (l.categoria?.nome ?? SEM_CATEGORIA) !== categoria) return false
    if (filtro === 'feito') return totalPago(l) > 0
    if (filtro === 'vencido') return emAtraso(l)
    if (filtro === 'afazer') return situacao(l) !== 'quitado' && !emAtraso(l)
    return true
  })

  const tituloDaLista = categoria
    ? `Categoria: ${categoria}`
    : filtro === 'feito'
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

  function alternarPeriodo(p: Periodo) {
    if (periodo === p) return setPeriodo(null)
    setPeriodo(p)
    if (mes !== mesAtual()) aoMudarMes(mesAtual())
  }

  function trocarMes(novo: string) {
    setPeriodo(null)
    aoMudarMes(novo)
  }

  /** Caixinha: marca como recebido/pago (quita o que falta, com a data de hoje) ou desfaz. */
  async function marcar(l: Lancamento) {
    setErro('')
    const quitado = situacao(l) === 'quitado'
    if (quitado) {
      const pergunta = `Desmarcar "${titulo(l)}"? Os ${entrada ? 'recebimentos' : 'pagamentos'} registrados nele serão apagados.`
      if (!(await perguntar(pergunta, 'Sim, desmarcar'))) return
    }
    setOcupado(l.id)
    try {
      if (quitado) for (const p of l.pagamentos) await excluirPagamento(p.id)
      else await registrarPagamento(l.id, falta(l), hoje(), '')
      await aoMudar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.')
    } finally {
      setOcupado(null)
    }
  }

  return (
    <main className="tela com-barra">
      <header className={entrada ? 'topo-lista topo-lista-entrada' : 'topo-lista topo-lista-saida'}>
        <div className="topo-lista-linha">
          <h1>{entrada ? 'Entradas' : 'Saídas'}</h1>
          <div className="mes-moldura">
            <button aria-label="Mês anterior" onClick={() => trocarMes(mudarMes(mes, -1))}>
              ‹
            </button>
            <strong>
              {nomeDoMes(mes).split(' de ')[0]}/{mes.slice(2, 4)}
            </strong>
            <button aria-label="Próximo mês" onClick={() => trocarMes(mudarMes(mes, 1))}>
              ›
            </button>
          </div>
        </div>
        <span className="topo-lista-rotulo">
          Previsão de {entrada ? 'entrada' : 'saída'} · {itens.length} {itens.length === 1 ? 'lançamento' : 'lançamentos'}
        </span>
        <strong className="topo-lista-total">{reais(total)}</strong>
      </header>
      {mes !== mesAtual() && (
        <button className="botao-texto centralizado" onClick={() => aoMudarMes(mesAtual())}>
          Voltar para o mês atual
        </button>
      )}
      {itens.length === 0 && periodo === null && (
        <p className="suave centralizado">
          Nenhuma {entrada ? 'entrada' : 'saída'} em {nomeDoMes(mes).toLowerCase()}.
        </p>
      )}

      {itens.length > 0 && !entrada && (
        <RoscaSaidas
          total={total}
          pago={pago}
          vencido={vencido}
          aPagar={Math.round((total - pago - vencido) * 100) / 100}
          gastos={gastosPrevistos(lancamentos, mes)}
          cores={coresDasCategorias(lancamentos)}
          filtro={filtro}
          aoFiltrar={setFiltro}
          categoria={categoria}
          aoFiltrarCategoria={setCategoria}
        />
      )}
      {itens.length > 0 && entrada && (
          <section className="resumo-partes">
            <div
              className="painel-partes"
              style={{ '--n': Math.max(...[pago, vencido, total - pago - vencido].map((v) => reais(v).length)) } as CSSProperties}
            >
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
      )}

      <div className="filtros-periodo">
        <button className={periodo === 'dia' ? 'ativo' : ''} aria-pressed={periodo === 'dia'} onClick={() => alternarPeriodo('dia')}>
          Hoje
        </button>
        <button
          className={periodo === 'semana' ? 'ativo' : ''}
          aria-pressed={periodo === 'semana'}
          onClick={() => alternarPeriodo('semana')}
        >
          Esta semana
        </button>
        <button
          className="ordem"
          aria-label={recentesPrimeiro ? 'Ordem: mais novos primeiro. Tocar para inverter.' : 'Ordem: mais antigos primeiro. Tocar para inverter.'}
          title="Inverter a ordem"
          onClick={() => setRecentesPrimeiro(!recentesPrimeiro)}
        >
          <span className="setas" aria-hidden="true">
            <span className={recentesPrimeiro ? '' : 'ligada'}>▲</span>
            <span className={recentesPrimeiro ? 'ligada' : ''}>▼</span>
          </span>
          {recentesPrimeiro ? 'Novos' : 'Antigos'}
        </button>
      </div>

      {(itens.length > 0 || periodo !== null) && (
        <>
          <div className="cabeca-lista">
            <h2 className="titulo-secao">
              {tituloDaLista}
              {periodo === 'dia' && ` · hoje, ${dataBR(hoje())}`}
              {periodo === 'semana' && ` · semana de ${dataBR(inicioSemana).slice(0, 5)} a ${dataBR(fimSemana).slice(0, 5)}`}
            </h2>
            {(filtro || periodo) && (
              <button
                className="botao-voltar"
                onClick={() => {
                  setFiltro(null)
                  setPeriodo(null)
                }}
              >
                ← Ver todos
              </button>
            )}
          </div>
          {erro && <p className="erro">{erro}</p>}
          {visiveis.length === 0 && <p className="suave">Nenhum lançamento {periodo ? 'neste período' : 'nesta situação'}.</p>}

          <ul className="itens">
            {visiveis.map((l) => {
              const s = situacao(l)
              return (
                <li key={l.id} className="item-linha">
                  <button className="item" onClick={() => aoAbrir(l.id)}>
                    <IconeCategoria nome={l.categoria?.nome} />
                    <span className="item-texto">
                      <strong>{titulo(l)}</strong>
                      <span className="suave">
                        {l.vencimento ? 'vence ' : ''}
                        {dataBR(dataDeReferencia(l))}
                        {l.categoria ? ` · ${l.categoria.nome}` : ''}
                        {rotuloParcela(l) ? ` · ${rotuloParcela(l)}` : ''}
                      </span>
                      {emAtraso(l) && <span className="selo atraso">em atraso</span>}
                      {s === 'aberto' && !emAtraso(l) && <span className="selo aberto">em aberto</span>}
                      {s === 'quitado' && <span className="selo ok">{entrada ? 'recebido' : 'pago'}</span>}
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
                    </span>
                  </button>
                  <button
                    className={s === 'quitado' ? 'check marcado' : 'check'}
                    role="checkbox"
                    aria-checked={s === 'quitado'}
                    aria-label={`${entrada ? 'Recebido' : 'Pago'}: ${titulo(l)}`}
                    disabled={ocupado !== null}
                    onClick={() => marcar(l)}
                  >
                    {s === 'quitado' ? '✓' : ''}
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
