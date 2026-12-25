import { useEffect, useRef, useState } from 'react'
import { reais } from '../formato'
import { fatia, montarFatias, OUTRAS, porcento, type Gasto } from './GraficoGastos'

export type FiltroSituacao = 'feito' | 'vencido' | 'afazer' | null

type Props = {
  total: number
  pago: number
  vencido: number
  aPagar: number
  gastos: Gasto[]
  cores: Map<string, string>
  filtro: FiltroSituacao
  aoFiltrar: (f: FiltroSituacao) => void
  categoria: string | null
  aoFiltrarCategoria: (c: string | null) => void
  /** Tela de Entradas: muda os nomes (recebido, a receber) e a segunda página é por pessoa. */
  entrada?: boolean
}

const COR = { feito: '#3f9b72', vencido: '#cf5f52', afazer: '#dba13f' }

/**
 * Resumo das saídas num quadro só: a rosca fica sempre na tela e muda apenas as fatias,
 * entre a situação (pago, vencido, a pagar) e as categorias. As linhas da legenda filtram a lista.
 */
type Modo = 'situacao' | 'categoria'
const MODOS: Modo[] = ['situacao', 'categoria']

export default function RoscaSaidas(props: Props) {
  const { total, pago, vencido, aPagar, gastos, cores, filtro, aoFiltrar, categoria, aoFiltrarCategoria, entrada = false } = props
  const [modo, setModo] = useState<Modo>('situacao')
  const [todas, setTodas] = useState(false)
  const trilho = useRef<HTMLDivElement>(null)
  const assentar = useRef<number | undefined>(undefined)
  const [altura, setAltura] = useState<number | undefined>(undefined)

  // A altura acompanha a página à mostra (a de categorias cresce ao abrir "Ver todas").
  useEffect(() => {
    const el = trilho.current
    if (!el) return
    const medir = () => setAltura((el.children[MODOS.indexOf(modo)] as HTMLElement | undefined)?.offsetHeight)
    medir()
    const observador = new ResizeObserver(medir)
    for (const filho of el.children) observador.observe(filho)
    return () => observador.disconnect()
  }, [modo])

  const situacao = [
    { chave: 'feito' as const, nome: entrada ? 'Recebido' : 'Pago', valor: pago, cor: COR.feito },
    { chave: 'vencido' as const, nome: 'Vencido', valor: vencido, cor: COR.vencido },
    { chave: 'afazer' as const, nome: entrada ? 'A receber' : 'A pagar', valor: aPagar, cor: COR.afazer },
  ]
  const porCategoria = montarFatias(gastos, cores)
  const visiveis = todas ? porCategoria : porCategoria.slice(0, 3)

  function assentou(novo: Modo) {
    if (novo === modo) return
    setModo(novo)
    // Um filtro de cada vez: ao trocar a visão, o filtro da outra é desligado.
    if (novo === 'situacao') aoFiltrarCategoria(null)
    else aoFiltrar(null)
  }

  function ir(novo: Modo) {
    const el = trilho.current
    if (el) el.scrollTo({ left: MODOS.indexOf(novo) * el.clientWidth, behavior: 'smooth' })
  }

  function desenho(fatias: { nome: string; valor: number; cor: string }[]) {
    const soma = fatias.reduce((s, f) => s + f.valor, 0)
    let angulo = 0
    const arcos = fatias
      .filter((f) => f.valor > 0)
      .map((f) => {
        const de = angulo
        angulo += (f.valor / soma) * 360
        return { ...f, d: fatia(de, angulo, 92, 64) }
      })
    return (
      <svg viewBox="0 0 200 200" role="img" aria-label={fatias.map((f) => `${f.nome} ${soma > 0 ? porcento(f.valor, soma) : '0%'}`).join(', ')}>
        {soma <= 0 && <circle cx="100" cy="100" r="78" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="28" />}
        {arcos.map((a) => (
          <path key={a.nome} d={a.d} fill={a.cor}>
            <title>{`${a.nome}: ${reais(a.valor)} (${porcento(a.valor, soma)})`}</title>
          </path>
        ))}
        <text x="100" y="92" textAnchor="middle" className="rosca-centro-rotulo">
          previsto
        </text>
        <text x="100" y="114" textAnchor="middle" className="rosca-centro-numero" style={{ fontSize: reais(total).length > 12 ? 15 : 18 }}>
          {reais(total).replace('R$', '').trim()}
        </text>
      </svg>
    )
  }

  const somaSit = pago + vencido + aPagar
  const somaCat = porCategoria.reduce((s, f) => s + f.valor, 0)

  return (
    <section className="rosca">
      <div className="rosca-modo" role="tablist" aria-label={entrada ? 'Como dividir as entradas' : 'Como dividir as saídas'}>
        <button role="tab" aria-selected={modo === 'situacao'} className={modo === 'situacao' ? 'ativo' : ''} onClick={() => ir('situacao')}>
          Situação
        </button>
        <button role="tab" aria-selected={modo === 'categoria'} className={modo === 'categoria' ? 'ativo' : ''} onClick={() => ir('categoria')}>
          {entrada ? 'Pessoa' : 'Categoria'}
        </button>
      </div>
      <div
        className="deslizar-trilho"
        ref={trilho}
        style={{ height: altura }}
        onScroll={(e) => {
          const el = e.currentTarget
          window.clearTimeout(assentar.current)
          assentar.current = window.setTimeout(() => assentou(MODOS[Math.round(el.scrollLeft / Math.max(1, el.clientWidth))] ?? 'situacao'), 90)
        }}
      >
        <div className="rosca-pagina">
          {desenho(situacao.map((s) => ({ nome: s.nome, valor: s.valor, cor: s.cor })))}
          <ul className="rosca-legenda">
            {situacao.map((s) => (
              <li key={s.chave}>
                <button className={filtro === s.chave ? 'ativo' : ''} aria-pressed={filtro === s.chave} onClick={() => aoFiltrar(filtro === s.chave ? null : s.chave)}>
                  <span className="rosca-cor" style={{ background: s.cor }} aria-hidden="true" />
                  <span className="rosca-nome">{s.nome}</span>
                  <strong>{reais(s.valor)}</strong>
                  <span className="rosca-pct">{somaSit > 0 ? porcento(s.valor, somaSit) : '0%'}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="rosca-rodape">Toque em uma linha para filtrar a lista.</div>
        </div>
        <div className="rosca-pagina">
          {desenho(porCategoria.map((f) => ({ nome: f.categoria, valor: f.valor, cor: f.cor })))}
          <ul className="rosca-legenda">
            {visiveis.map((f) => (
              <li key={f.categoria}>
                <button
                  className={categoria === f.categoria ? 'ativo' : ''}
                  aria-pressed={categoria === f.categoria}
                  disabled={f.categoria === OUTRAS}
                  onClick={() => aoFiltrarCategoria(categoria === f.categoria ? null : f.categoria)}
                >
                  <span className="rosca-cor" style={{ background: f.cor }} aria-hidden="true" />
                  <span className="rosca-nome">{f.categoria === OUTRAS && entrada ? 'Demais pessoas' : f.categoria}</span>
                  <strong>{reais(f.valor)}</strong>
                  <span className="rosca-pct">{porcento(f.valor, somaCat)}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="rosca-rodape">
            {porCategoria.length > 3 ? (
              <button className="botao-texto" onClick={() => setTodas(!todas)}>
                {todas ? 'Ver só as maiores' : `Ver todas (${porCategoria.length})`}
              </button>
            ) : (
              entrada ? 'Toque em uma pessoa para filtrar a lista.' : 'Toque em uma categoria para filtrar a lista.'
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
