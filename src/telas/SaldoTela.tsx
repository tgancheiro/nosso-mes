import { useState, type FormEvent } from 'react'
import { informarSaldo, type Dados } from '../dados'
import { saldoEsperado } from '../painel'
import { dataBR, hoje, lerSaldo, mascaraValor, reais } from '../formato'

type Props = { dados: Dados; aoFechar: () => void; aoSalvar: () => Promise<void> }

export default function SaldoTela({ dados, aoFechar, aoSalvar }: Props) {
  const atual = saldoEsperado(dados)
  const [valor, setValor] = useState('')
  const [data, setData] = useState(hoje())
  const [observacao, setObservacao] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  const digitado = lerSaldo(valor)
  const diferenca = atual && digitado !== null ? Math.round((digitado - atual.esperado) * 100) / 100 : null

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (digitado === null) return setErro('Informe o saldo, por exemplo 1.250,00.')
    setErro('')
    setOcupado(true)
    try {
      await informarSaldo(digitado, data, observacao)
      await aoSalvar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
      setOcupado(false)
    }
  }

  return (
    <main className="tela">
      <header className="topo">
        <h1>Saldo em conta</h1>
        <button className="botao-texto" onClick={aoFechar}>
          Voltar
        </button>
      </header>

      {atual && (
        <section className="painel">
          <span className="painel-rotulo">Saldo esperado hoje</span>
          <strong className={atual.esperado < 0 ? 'painel-total negativo' : 'painel-total'}>
            {reais(atual.esperado)}
          </strong>
          <ul className="conta">
            <li>
              <span>Informado em {dataBR(atual.base.data)}</span>
              <strong>{reais(atual.base.valor)}</strong>
            </li>
            <li>
              <span>Entrou depois disso</span>
              <strong className="texto-ok">+ {reais(atual.entrou)}</strong>
            </li>
            <li>
              <span>Saiu depois disso</span>
              <strong className="texto-vencido">− {reais(atual.saiu)}</strong>
            </li>
          </ul>
        </section>
      )}

      <form className="cartao" onSubmit={enviar}>
        <h2>{atual ? 'Conferir com o saldo real' : 'Informar o saldo'}</h2>
        <p className="suave">
          Olhe o saldo no aplicativo do banco e digite aqui. O valor vale para o fim do dia escolhido: os lançamentos
          depois dessa data passam a ser somados a ele.
        </p>
        <label>
          Saldo real
          <div className="campo-valor">
            <span>R$</span>
            <input inputMode="text" placeholder="0,00" value={valor} onChange={(e) => setValor(mascaraValor(e.target.value, true))} />
          </div>
        </label>
        {diferenca !== null &&
          (diferenca === 0 ? (
            <p className="aviso">Confere com o esperado pelo app.</p>
          ) : (
            <p className="erro">
              Diferença de {reais(Math.abs(diferenca))}: a conta tem {diferenca > 0 ? 'mais' : 'menos'} do que o app
              esperava. Pode haver lançamento faltando.
            </p>
          ))}
        <label>
          Data do saldo
          <input type="date" required max={hoje()} value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <label>
          Observação (opcional)
          <input value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <button className="botao" disabled={ocupado}>
          {ocupado ? 'Salvando…' : 'Salvar saldo'}
        </button>
      </form>

      {dados.saldos.length > 0 && (
        <section className="cartao">
          <h2>Saldos informados</h2>
          <ul className="conta">
            {dados.saldos.map((s) => (
              <li key={s.id}>
                <span>
                  {dataBR(s.data)}
                  {s.observacao ? ` · ${s.observacao}` : ''}
                </span>
                <strong>{reais(s.valor)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
