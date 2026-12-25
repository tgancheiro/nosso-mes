import { useState } from 'react'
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
}

const COR = { feito: '#3f9b72', vencido: '#cf5f52', afazer: '#dba13f' }

/**
 * Resumo das saídas num quadro só: a rosca fica sempre na tela e muda apenas as fatias,
 * entre a situação (pago, vencido, a pagar) e as categorias. As linhas da legenda filtram a lista.
 */
export default function RoscaSaidas(props: Props) {
  const { total, pago, vencido, aPagar, gastos, cores, filtro, aoFiltrar, categoria, aoFiltrarCategoria } = props
  const [modo, setModo] = useState<'situacao' | 'categoria'>(categoria ? 'categoria' : 'situacao')
  const [todas, setTodas] = useState(false)

  const situacao = [
    { chave: 'feito' as const, nome: 'Pago', valor: pago, cor: COR.feito },
    { chave: 'vencido' as const, nome: 'Vencido', valor: vencido, cor: COR.vencido },
    { chave: 'afazer' as const, nome: 'A pagar', valor: aPagar, cor: COR.afazer },
  ]
  const porCategoria = montarFatias(gastos, cores)
  const fatias = modo === 'situacao' ? situacao.map((s) => ({ nome: s.nome, valor: s.valor, cor: s.cor })) : porCategoria.map((f) => ({ nome: f.categoria, valor: f.valor, cor: f.cor }))
  const soma = fatias.reduce((s, f) => s + f.valor, 0)

  let angulo = 0
  const arcos = fatias
    .filter((f) => f.valor > 0)
    .map((f) => {
      const de = angulo
      angulo += (f.valor / soma) * 360
      return { ...f, d: fatia(de, angulo, 92, 64) }
    })

  function trocar(novo: 'situacao' | 'categoria') {
    if (novo === modo) return
    setModo(novo)
    // Um filtro de cada vez: ao trocar a visão, o filtro da outra é desligado.
    if (novo === 'situacao') aoFiltrarCategoria(null)
    else aoFiltrar(null)
  }

  const visiveis = todas ? porCategoria : porCategoria.slice(0, 3)

  return (
    <section className="rosca">
      <div className="rosca-modo" role="tablist" aria-label="Como dividir as saídas">
        <button role="tab" aria-selected={modo === 'situacao'} className={modo === 'situacao' ? 'ativo' : ''} onClick={() => trocar('situacao')}>
          Situação
        </button>
        <button role="tab" aria-selected={modo === 'categoria'} className={modo === 'categoria' ? 'ativo' : ''} onClick={() => trocar('categoria')}>
          Categoria
        </button>
      </div>
      <div className="rosca-corpo">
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
        <ul className="rosca-legenda">
          {modo === 'situacao' &&
            situacao.map((s) => (
              <li key={s.chave}>
                <button className={filtro === s.chave ? 'ativo' : ''} aria-pressed={filtro === s.chave} onClick={() => aoFiltrar(filtro === s.chave ? null : s.chave)}>
                  <span className="rosca-cor" style={{ background: s.cor }} aria-hidden="true" />
                  <span className="rosca-nome">{s.nome}</span>
                  <strong>{reais(s.valor)}</strong>
                </button>
              </li>
            ))}
          {modo === 'categoria' &&
            visiveis.map((f) => (
              <li key={f.categoria}>
                <button
                  className={categoria === f.categoria ? 'ativo' : ''}
                  aria-pressed={categoria === f.categoria}
                  disabled={f.categoria === OUTRAS}
                  onClick={() => aoFiltrarCategoria(categoria === f.categoria ? null : f.categoria)}
                >
                  <span className="rosca-cor" style={{ background: f.cor }} aria-hidden="true" />
                  <span className="rosca-nome">{f.categoria}</span>
                  <strong>{todas ? reais(f.valor) : porcento(f.valor, soma)}</strong>
                </button>
              </li>
            ))}
        </ul>
      </div>
      <div className="rosca-rodape">
        {modo === 'situacao' && <span>Toque em uma linha para filtrar a lista.</span>}
        {modo === 'categoria' && porCategoria.length > 3 && (
          <button className="botao-texto" onClick={() => setTodas(!todas)}>
            {todas ? 'Ver só as maiores' : `Ver todas (${porCategoria.length})`}
          </button>
        )}
        {modo === 'categoria' && porCategoria.length <= 3 && <span>Toque em uma categoria para filtrar a lista.</span>}
      </div>
    </section>
  )
}
