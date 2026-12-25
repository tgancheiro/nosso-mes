import { useState, type FormEvent } from 'react'
import {
  emAtraso,
  encerrarSerie,
  excluirLancamento,
  veioDeCaixinha,
  excluirPagamento,
  falta,
  registrarPagamento,
  rotuloParcela,
  salvarObservacao,
  situacao,
  titulo,
  totalPago,
  type Lancamento,
} from '../dados'
import { dataBR, hoje, lerValor, mascaraValor, reais } from '../formato'
import BotaoConfirmar from './BotaoConfirmar'

type Props = {
  lancamento: Lancamento
  aoFechar: () => void
  aoEditar: () => void
  aoMudar: () => Promise<void>
  aoExcluir: () => void | Promise<void>
}

export default function Detalhe({ lancamento: l, aoFechar, aoEditar, aoMudar, aoExcluir }: Props) {
  const entrada = l.tipo === 'entrada'
  const pago = totalPago(l)
  const resta = falta(l)
  const s = situacao(l)
  const verboPago = entrada ? 'Recebido' : 'Pago'

  const [valor, setValor] = useState('')
  const [data, setData] = useState(hoje())
  const [obsPagamento, setObsPagamento] = useState('')
  const [observacao, setObservacao] = useState(l.observacao)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  async function executar(acao: () => Promise<void>) {
    setErro('')
    setOcupado(true)
    try {
      await acao()
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
    setOcupado(false)
  }

  function pagar(e: FormEvent) {
    e.preventDefault()
    const numero = valor.trim() === '' ? resta : lerValor(valor)
    if (numero === null) return setErro('Informe um valor maior que zero.')
    if (numero > resta) return setErro(`O valor passa do que falta (${reais(resta)}).`)
    executar(async () => {
      await registrarPagamento(l.id, numero, data, obsPagamento)
      setValor('')
      setObsPagamento('')
      await aoMudar()
    })
  }

  return (
    <main className="tela">
      <header className="topo">
        <button className="botao-texto" onClick={aoFechar}>
          ← Voltar
        </button>
        <span className={entrada ? 'selo-tipo fundo-entrada' : 'selo-tipo fundo-saida'}>
          {entrada ? 'Entrada' : 'Saída'}
        </span>
      </header>

      <section className="cartao">
        <h1>{titulo(l)}</h1>
        <p className="suave">
          {l.descricao && l.pessoa ? `${l.descricao} · ` : ''}
          {l.categoria ? `${l.categoria.nome} · ` : ''}
          {l.vencimento ? `vence ${dataBR(l.vencimento)}` : dataBR(l.data)}
          {rotuloParcela(l) ? ` · ${rotuloParcela(l)}` : ''}
        </p>
        {emAtraso(l) && <span className="selo atraso">em atraso</span>}

        <div className="valores">
          <strong className={entrada ? 'valor-total cor-entrada' : 'valor-total cor-saida'}>{reais(l.valor)}</strong>
          {s !== 'aberto' && (
            <span className="valor-pago cor-pago">
              {verboPago.toLowerCase()} {reais(pago)}
            </span>
          )}
          {s !== 'quitado' && <span className="valor-falta">falta {reais(resta)}</span>}
        </div>
        <div className="progresso" aria-hidden="true">
          <div style={{ width: `${Math.min(100, (pago / l.valor) * 100)}%` }} />
        </div>
        <button className="botao secundario" disabled={ocupado} onClick={aoEditar}>
          Editar lançamento
        </button>
      </section>

      {s !== 'quitado' && (
        <form className="cartao" onSubmit={pagar}>
          <h2>{entrada ? 'Registrar recebimento' : 'Registrar pagamento'}</h2>
          <label>
            Valor
            <div className="campo-valor">
              <span>R$</span>
              <input
                inputMode="numeric"
                placeholder={mascaraValor(resta.toFixed(2))}
                value={valor}
                onChange={(e) => setValor(mascaraValor(e.target.value))}
              />
            </div>
          </label>
          <p className="suave">Deixe em branco para quitar tudo o que falta.</p>
          <label>
            Data
            <input type="date" required value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <label>
            Observação (opcional)
            <input
              placeholder="Ex.: pagou metade, resto dia 10"
              value={obsPagamento}
              onChange={(e) => setObsPagamento(e.target.value)}
            />
          </label>
          <button className="botao" disabled={ocupado}>
            {entrada ? 'Registrar recebimento' : 'Registrar pagamento'}
          </button>
        </form>
      )}

      {l.pagamentos.length > 0 && (
        <section className="cartao">
          <h2>{entrada ? 'Recebimentos' : 'Pagamentos'}</h2>
          <ul className="historico">
            {l.pagamentos.map((p) => (
              <li key={p.id}>
                <span>
                  <strong className="cor-pago">{reais(p.valor)}</strong>
                  <span className="suave"> em {dataBR(p.data)}</span>
                  {p.observacao && <span className="obs">{p.observacao}</span>}
                </span>
                <BotaoConfirmar
                  rotulo="Desfazer"
                  pergunta={`Desfazer o registro de ${reais(p.valor)}?`}
                  confirmar="Sim, desfazer"
                  desabilitado={ocupado}
                  aoConfirmar={() =>
                    executar(async () => {
                      await excluirPagamento(p.id)
                      await aoMudar()
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="cartao">
        <h2>Observação</h2>
        <textarea rows={3} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        <button
          className="botao secundario"
          disabled={ocupado || observacao.trim() === l.observacao}
          onClick={() =>
            executar(async () => {
              await salvarObservacao(l.id, observacao)
              await aoMudar()
            })
          }
        >
          Salvar observação
        </button>
      </section>

      {erro && <p className="erro">{erro}</p>}

      {l.serie && (l.repeticao === 'mensal' || l.repeticao === 'parcelado') && (
        <BotaoConfirmar
          rotulo={l.repeticao === 'mensal' ? 'Parar de repetir todo mês' : 'Cancelar as próximas parcelas'}
          pergunta={
            l.repeticao === 'mensal'
              ? 'Parar esta repetição? Os meses seguintes a este que ainda não tiveram pagamento serão apagados, e o aplicativo não cria mais nenhum. Este lançamento e os anteriores ficam como estão.'
              : 'Cancelar as parcelas depois desta? As que ainda não tiveram pagamento serão apagadas. Esta parcela e as anteriores ficam como estão.'
          }
          confirmar={l.repeticao === 'mensal' ? 'Sim, parar' : 'Sim, cancelar'}
          desabilitado={ocupado}
          aoConfirmar={() =>
            executar(async () => {
              await encerrarSerie(l)
              await aoMudar()
            })
          }
        />
      )}

      <BotaoConfirmar
        rotulo="Excluir lançamento"
        pergunta={
          veioDeCaixinha(l)
            ? 'Excluir este lançamento? Ele veio de uma caixinha ou meta: o registro de lá também será apagado. Isso não pode ser desfeito.'
            : 'Excluir este lançamento e todos os pagamentos dele? Isso não pode ser desfeito.'
        }
        confirmar="Sim, excluir"
        desabilitado={ocupado}
        aoConfirmar={() =>
          executar(async () => {
            await excluirLancamento(l.id)
            await aoExcluir()
          })
        }
      />
    </main>
  )
}
