import { useEffect, useRef, useState, type ReactNode } from 'react'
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
import GraficoGastos, { coresDasCategorias, gastosPrevistos } from './GraficoGastos'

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
      if (!window.confirm(pergunta)) return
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
      <header className={entrada ? 'topo tarja tarja-entrada' : 'topo tarja tarja-saida'}>
        <h1>{entrada ? 'Entradas' : 'Saídas'}</h1>
      </header>

      <div className="seletor-mes">
        <button aria-label="Mês anterior" onClick={() => trocarMes(mudarMes(mes, -1))}>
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
        <button aria-label="Próximo mês" onClick={() => trocarMes(mudarMes(mes, 1))}>
          ›
        </button>
      </div>

      {itens.length === 0 && periodo === null && (
        <p className="suave centralizado">
          Nenhuma {entrada ? 'entrada' : 'saída'} em {nomeDoMes(mes).toLowerCase()}.
        </p>
      )}

      {itens.length > 0 && (
        <Deslizar
          nomes={['Resumo', 'Por categoria']}
          extra={
            entrada ? null : (
              <GraficoGastos
                titulo={`Saídas de ${nomeDoMes(mes).toLowerCase()}`}
                gastos={gastosPrevistos(lancamentos, mes)}
                cores={coresDasCategorias(lancamentos)}
              />
            )
          }
        >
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
        </Deslizar>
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

/**
 * Duas telas lado a lado que a pessoa arrasta com o dedo: a principal e a `extra`.
 * Sem `extra`, mostra só a principal, sem nada para arrastar.
 */
function Deslizar({ children, extra, nomes }: { children: ReactNode; extra: ReactNode; nomes: [string, string] }) {
  const trilho = useRef<HTMLDivElement>(null)
  const [pagina, setPagina] = useState(0)
  const [altura, setAltura] = useState<number | undefined>(undefined)

  // A altura acompanha a tela que está à mostra, para não sobrar espaço vazio embaixo da menor.
  useEffect(() => {
    const el = trilho.current
    if (!el) return
    const medir = () => setAltura((el.children[pagina] as HTMLElement | undefined)?.offsetHeight)
    medir()
    const observador = new ResizeObserver(medir)
    for (const filho of el.children) observador.observe(filho)
    return () => observador.disconnect()
  }, [pagina, extra])

  if (!extra) return <>{children}</>

  function ir(n: number) {
    const el = trilho.current
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' })
  }

  return (
    <div className="deslizar">
      <div
        className="deslizar-trilho"
        ref={trilho}
        style={{ height: altura }}
        onScroll={(e) => {
          const el = e.currentTarget
          const n = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
          if (n !== pagina) setPagina(n)
        }}
      >
        <div>{children}</div>
        <div>{extra}</div>
      </div>
      <div className="deslizar-pontos">
        {nomes.map((nome, i) => (
          <button key={nome} className={pagina === i ? 'ativo' : ''} aria-pressed={pagina === i} onClick={() => ir(i)}>
            {nome}
          </button>
        ))}
      </div>
    </div>
  )
}
