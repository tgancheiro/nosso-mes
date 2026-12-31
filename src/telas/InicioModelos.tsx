import { useState } from 'react'
import { falta, registrarPagamento, type Lancamento, type Tipo } from '../dados'
import type { Atencao } from '../painel'
import { dataBR, hoje, reais } from '../formato'

type Resumo = { total: number; feito: number; vencido: number; noPrazo: number; quantidade: number }

export type DadosDoModelo = {
  lancamentos: Lancamento[]
  entradas: Resumo
  saidas: Resumo
  sobraPrevista: number
  resultado: { entrou: number; saiu: number; saldo: number }
  /** Vencidos e o que vence nos próximos 7 dias, do mais antigo para o mais novo. */
  atencao: Atencao[]
  aoAbrirLista: (tipo: Tipo) => void
  aoAbrirLancamento: (id: string) => void
  /** Abre a página com todos os atrasados, de qualquer mês. */
  aoAbrirAtrasados: () => void
  /** Chamado depois de marcar um lançamento como pago ou recebido. */
  aoMudar: () => Promise<void> | void
}

function quando(a: Atencao): string {
  if (a.dias < 0) return `venceu há ${-a.dias} ${a.dias === -1 ? 'dia' : 'dias'}`
  if (a.dias === 0) return 'vence hoje'
  return `vence em ${a.dias} ${a.dias === 1 ? 'dia' : 'dias'}`
}

const soma = (itens: Atencao[]) => Math.round(itens.reduce((s, a) => s + a.valor, 0) * 100) / 100

/** B · Duas colunas: a receber e a pagar lado a lado, e os próximos 7 dias. */
export function ModeloB({ entradas, saidas, sobraPrevista, atencao, aoAbrirLista, aoAbrirLancamento, aoAbrirAtrasados }: DadosDoModelo) {
  const [todos, setTodos] = useState(false)
  const proximos = atencao.filter((a) => a.dias >= 0)
  // Tudo o que já venceu e segue em aberto, de qualquer mês, do mais antigo para o mais novo.
  const atrasados = atencao.filter((a) => a.dias < 0)
  const aReceber = atrasados.filter((a) => a.tipo === 'entrada')
  const aPagar = atrasados.filter((a) => a.tipo === 'saida')
  const coluna = (tipo: Tipo, r: Resumo) => (
    <button className="mb-coluna" onClick={() => aoAbrirLista(tipo)}>
      <strong className={tipo === 'entrada' ? 'cor-entrada' : 'cor-saida'}>{tipo === 'entrada' ? 'A receber ›' : 'A pagar ›'}</strong>
      <strong className="mb-total">{reais(r.total)}</strong>
      <span className="mb-pilula feito">
        {tipo === 'entrada' ? 'recebido' : 'pago'}
        <b>{reais(r.feito)}</b>
      </span>
      <span className="mb-pilula vencido">
        vencido
        <b>{reais(r.vencido)}</b>
      </span>
      <span className="mb-pilula prazo">
        no prazo
        <b>{reais(r.noPrazo)}</b>
      </span>
    </button>
  )
  return (
    <>
      <div className="mb-colunas">
        {coluna('entrada', entradas)}
        {coluna('saida', saidas)}
      </div>
      <section className="cartao mb-sobra">
        <span>Sobra prevista do mês</span>
        <strong className={sobraPrevista < 0 ? 'cor-saida' : 'cor-entrada'}>{reais(sobraPrevista)}</strong>
      </section>
      <section className="cartao">
        <h2 className="titulo-secao">Próximos 7 dias</h2>
        {proximos.length === 0 && <p className="suave">Nada vencendo nos próximos 7 dias.</p>}
        <ul className="mb-proximos">
          {proximos.map((a) => (
            <li key={a.id}>
              <button onClick={() => aoAbrirLancamento(a.id)}>
                <span className="suave">{dataBR(a.data).slice(0, 5)}</span>
                <span className="mb-nome">{a.titulo}</span>
                <strong className={a.tipo === 'entrada' ? 'cor-entrada' : 'cor-saida'}>
                  {a.tipo === 'entrada' ? '+ ' : '− '}
                  {reais(a.valor)}
                </strong>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="cartao">
        <div className="mb-atraso-cabeca">
          <button className="mb-balao" onClick={aoAbrirAtrasados}>
            Atrasados{atrasados.length > 0 ? ` · ${atrasados.length}` : ''} ›
          </button>
          <span className="suave">de qualquer mês</span>
        </div>
        {atrasados.length === 0 && <p className="suave">Nenhum valor em atraso.</p>}
        {atrasados.length > 0 && (
          <div className="mb-atraso-totais">
            {aReceber.length > 0 && (
              <span>
                A receber <strong className="cor-entrada">{reais(soma(aReceber))}</strong>
              </span>
            )}
            {aPagar.length > 0 && (
              <span>
                A pagar <strong className="cor-saida">{reais(soma(aPagar))}</strong>
              </span>
            )}
          </div>
        )}
        <ul className="mb-proximos mb-atrasados">
          {(todos ? atrasados : atrasados.slice(0, 2)).map((a) => (
            <li key={a.id}>
              <button onClick={() => aoAbrirLancamento(a.id)}>
                <span className="suave">{dataBR(a.data).slice(0, 6) + dataBR(a.data).slice(8)}</span>
                <span className="mb-nome">
                  {a.titulo}
                  <small>
                    {a.tipo === 'entrada' ? 'a receber' : 'a pagar'} · {quando(a)}
                  </small>
                </span>
                <strong className={a.tipo === 'entrada' ? 'cor-entrada' : 'cor-saida'}>{reais(a.valor)}</strong>
              </button>
            </li>
          ))}
        </ul>
        {atrasados.length > 2 && (
          <button className="botao-texto" onClick={() => setTodos(!todos)}>
            {todos ? 'Ver menos' : `Ver mais (${atrasados.length - 2})`}
          </button>
        )}
        {atrasados.length > 0 && (
          <button className="botao secundario" onClick={aoAbrirAtrasados}>
            Abrir e dar baixa
          </button>
        )}
      </section>
    </>
  )
}

/** C · Agenda: lista por prazo, com a bolinha para marcar como pago ou recebido. */
export function ModeloC({ lancamentos, resultado, atencao, aoAbrirLancamento, aoMudar }: DadosDoModelo) {
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const grupos = [
    { nome: 'Atrasados', classe: 'cor-saida', itens: atencao.filter((a) => a.dias < 0) },
    { nome: 'Hoje', classe: '', itens: atencao.filter((a) => a.dias === 0) },
    { nome: 'Próximos 7 dias', classe: '', itens: atencao.filter((a) => a.dias > 0) },
  ].filter((g) => g.itens.length > 0)

  async function marcar(a: Atencao) {
    const l = lancamentos.find((x) => x.id === a.id)
    if (!l) return
    setErro('')
    setOcupado(a.id)
    try {
      await registrarPagamento(l.id, falta(l), hoje(), '')
      await aoMudar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.')
    } finally {
      setOcupado(null)
    }
  }

  return (
    <>
      <div className="mc-numeros">
        <div>
          <span>Entrou</span>
          <strong className="cor-entrada">{reais(resultado.entrou)}</strong>
        </div>
        <div>
          <span>Saiu</span>
          <strong className="cor-saida">{reais(resultado.saiu)}</strong>
        </div>
        <div>
          <span>{resultado.saldo < 0 ? 'Falta' : 'Sobra'}</span>
          <strong>{reais(Math.abs(resultado.saldo))}</strong>
        </div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {grupos.length === 0 && <p className="suave centralizado">Nada vencido nem vencendo nos próximos 7 dias.</p>}
      {grupos.map((g) => (
        <section key={g.nome} className="mc-grupo">
          <div className="mc-cabeca">
            <strong className={g.classe}>{g.nome}</strong>
            <span className="suave">{reais(soma(g.itens))}</span>
          </div>
          <ul className="itens">
            {g.itens.map((a) => (
              <li key={a.id} className="item-linha">
                <button className="item compacto" onClick={() => aoAbrirLancamento(a.id)}>
                  <span className="item-texto">
                    <strong>{a.titulo}</strong>
                    <span className={a.dias < 0 ? 'res-vencido' : 'res-prazo'}>
                      {a.tipo === 'entrada' ? 'a receber' : 'a pagar'} · {quando(a)}
                    </span>
                  </span>
                  <span className="item-valor">
                    <strong className={a.tipo === 'entrada' ? 'cor-entrada' : 'cor-saida'}>{reais(a.valor)}</strong>
                  </span>
                </button>
                <button
                  className="check"
                  role="checkbox"
                  aria-checked={false}
                  aria-label={`${a.tipo === 'entrada' ? 'Recebido' : 'Pago'}: ${a.titulo}`}
                  disabled={ocupado !== null}
                  onClick={() => marcar(a)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

/** D · Minimalista: um número em destaque e linhas simples dentro de uma moldura só. */
export function ModeloD(
  props: DadosDoModelo & {
    caixinhas: string
    saldo: string
    aoAbrirCaixinhas: () => void
    aoAbrirSaldo: () => void
    aoAbrirPendentes: (tipo: Tipo) => void
  },
) {
  const { entradas, saidas, sobraPrevista, resultado, atencao, aoAbrirLista, aoAbrirLancamento } = props
  const [aberto, setAberto] = useState(false)
  const vencidos = atencao.filter((a) => a.dias < 0)
  return (
    <section className="cartao md">
      <div className="md-sobra">
        <span className="suave">Sobra prevista</span>
        <strong>{reais(sobraPrevista)}</strong>
        <span className="suave">
          até agora {resultado.saldo < 0 ? '− ' : ''}
          {reais(Math.abs(resultado.saldo))}
        </span>
      </div>
      <button className="md-linha md-duplo" onClick={() => aoAbrirLista('entrada')}>
        <span>Entradas</span>
        <span>
          <strong>{reais(entradas.feito)}</strong> <small>de {reais(entradas.total)}</small>
        </span>
      </button>
      <button className="md-linha md-duplo" onClick={() => aoAbrirLista('saida')}>
        <span>Saídas</span>
        <span>
          <strong>{reais(saidas.feito)}</strong> <small>de {reais(saidas.total)}</small>
        </span>
      </button>
      {vencidos.length > 0 && (
        <button className="md-linha md-alerta" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
          <span>
            {vencidos.length} {vencidos.length === 1 ? 'vencido' : 'vencidos'}
          </span>
          <span>
            <strong>{reais(soma(vencidos))}</strong> <small>{aberto ? '▾' : '›'}</small>
          </span>
        </button>
      )}
      {aberto &&
        vencidos.map((a) => (
          <button key={a.id} className="md-linha md-sub" onClick={() => aoAbrirLancamento(a.id)}>
            <span>
              {a.titulo}
              <small> · {a.tipo === 'entrada' ? 'a receber' : 'a pagar'} · {quando(a)}</small>
            </span>
            <span>{reais(a.valor)}</span>
          </button>
        ))}
      <button className="md-linha" onClick={props.aoAbrirCaixinhas}>
        <span>Caixinhas e metas</span>
        <span>
          <small>{props.caixinhas}</small> ›
        </span>
      </button>
      <button className="md-linha" onClick={props.aoAbrirSaldo}>
        <span>Saldo em conta</span>
        <span>
          <small>{props.saldo}</small> ›
        </span>
      </button>
      <button className="md-linha" onClick={() => props.aoAbrirPendentes('entrada')}>
        <span>Quem me deve, por pessoa</span>
        <span>›</span>
      </button>
      <button className="md-linha" onClick={() => props.aoAbrirPendentes('saida')}>
        <span>A quem eu devo, por pessoa</span>
        <span>›</span>
      </button>
    </section>
  )
}
