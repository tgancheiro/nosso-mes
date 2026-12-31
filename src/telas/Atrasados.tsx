import { useState } from 'react'
import { dataDeReferencia, emAtraso, falta, registrarPagamento, situacao, titulo, totalPago, type Lancamento, type Tipo } from '../dados'
import { dataBR, hoje, reais } from '../formato'
import IconeCategoria from './IconeCategoria'

type Props = {
  lancamentos: Lancamento[]
  aoFechar: () => void
  aoAbrir: (lancamentoId: string) => void
  /** Chamado depois de dar baixa em um lançamento. */
  aoMudar: () => Promise<void> | void
}

const soma = (itens: Lancamento[]) => Math.round(itens.reduce((s, l) => s + falta(l), 0) * 100) / 100

function haQuanto(data: string): string {
  const dias = Math.round((Date.parse(hoje()) - Date.parse(data)) / 86400000)
  return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}

/** Atalho do início: tudo o que já venceu e segue em aberto, de qualquer mês, com a caixinha para dar baixa. */
export default function Atrasados({ lancamentos, aoFechar, aoAbrir, aoMudar }: Props) {
  const [filtro, setFiltro] = useState<Tipo | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState('')

  const atrasados = lancamentos
    .filter((l) => emAtraso(l) && falta(l) > 0)
    .sort((a, b) => dataDeReferencia(a).localeCompare(dataDeReferencia(b)))
  const aReceber = atrasados.filter((l) => l.tipo === 'entrada')
  const aPagar = atrasados.filter((l) => l.tipo === 'saida')
  const visiveis = filtro ? atrasados.filter((l) => l.tipo === filtro) : atrasados

  /** Dá baixa no que falta, com a data de hoje. O lançamento fica pago no mês dele e sai desta lista. */
  async function baixar(l: Lancamento) {
    setErro('')
    setOcupado(l.id)
    try {
      await registrarPagamento(l.id, falta(l), hoje(), '')
      await aoMudar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.')
    } finally {
      setOcupado(null)
    }
  }

  const alternar = (t: Tipo) => setFiltro(filtro === t ? null : t)

  return (
    <main className="tela">
      <header className="topo-lista topo-atrasados">
        <div className="topo-lista-linha">
          <button className="botao-voltar" onClick={aoFechar}>
            ← Voltar
          </button>
          <div className="mes-moldura">
            <strong>Atrasados</strong>
          </div>
          <span aria-hidden="true" />
        </div>
        <span className="topo-lista-rotulo">Em aberto, de qualquer mês</span>
        <strong className="topo-lista-total">{reais(soma(atrasados))}</strong>
      </header>

      <div className="atr-totais">
        <button className={filtro === 'entrada' ? 'ativo' : ''} aria-pressed={filtro === 'entrada'} onClick={() => alternar('entrada')}>
          <span>A receber · {aReceber.length}</span>
          <strong className="cor-entrada">{reais(soma(aReceber))}</strong>
        </button>
        <button className={filtro === 'saida' ? 'ativo' : ''} aria-pressed={filtro === 'saida'} onClick={() => alternar('saida')}>
          <span>A pagar · {aPagar.length}</span>
          <strong className="cor-saida">{reais(soma(aPagar))}</strong>
        </button>
      </div>

      <div className="cabeca-lista">
        <h2 className="titulo-secao">{filtro === 'entrada' ? 'Atrasados a receber' : filtro === 'saida' ? 'Atrasados a pagar' : 'Todos os atrasados'}</h2>
        {filtro && (
          <button className="botao-voltar" onClick={() => setFiltro(null)}>
            Ver todos
          </button>
        )}
      </div>
      <p className="suave">Toque na caixinha para dar baixa. O lançamento fica pago ou recebido no mês dele.</p>
      {erro && <p className="erro">{erro}</p>}
      {visiveis.length === 0 && <p className="suave centralizado">Nenhum valor em atraso. Tudo em dia!</p>}

      <ul className="itens">
        {visiveis.map((l) => {
          const entrada = l.tipo === 'entrada'
          return (
            <li key={l.id} className="item-linha">
              <button className="item" onClick={() => aoAbrir(l.id)}>
                <IconeCategoria nome={l.categoria?.nome} />
                <span className="item-texto">
                  <strong>{titulo(l)}</strong>
                  <span className="suave">
                    {dataBR(dataDeReferencia(l))} · {haQuanto(dataDeReferencia(l))}
                  </span>
                  <span className="selo atraso">{entrada ? 'a receber' : 'a pagar'}</span>
                </span>
                <span className="item-valor">
                  <strong className={entrada ? 'cor-entrada' : 'cor-saida'}>{reais(l.valor)}</strong>
                  {situacao(l) === 'parcial' && (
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
                className="check"
                role="checkbox"
                aria-checked={false}
                aria-label={`${entrada ? 'Recebido' : 'Pago'}: ${titulo(l)}`}
                disabled={ocupado !== null}
                onClick={() => baixar(l)}
              >
                {ocupado === l.id ? '…' : ''}
              </button>
            </li>
          )
        })}
      </ul>
    </main>
  )
}
