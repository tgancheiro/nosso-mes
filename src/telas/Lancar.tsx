import { useState, type FormEvent } from 'react'
import { criarLancamento, editarLancamento, situacao, type Dados, type Lancamento, type Tipo } from '../dados'
import { hoje, lerValor } from '../formato'
import type { Entendido } from '../voz'
import { IconeMicrofone } from './Voz'

type Props = {
  tipoInicial: Tipo | null
  /** Quando vem preenchido, a tela edita este lançamento em vez de criar um novo. */
  editar?: Lancamento
  /** Lançamento entendido de uma frase falada: preenche o formulário para conferência. */
  falado?: Entendido
  aoFalar?: () => void
  dados: Dados
  aoFechar: () => void
  aoSalvar: (tipo: Tipo) => void | Promise<void>
}

export default function Lancar({ tipoInicial, editar, falado, aoFalar, dados, aoFechar, aoSalvar }: Props) {
  const eraQuitado = editar ? situacao(editar) === 'quitado' : (falado?.quitado ?? true)
  const [tipo, setTipo] = useState<Tipo | null>(editar?.tipo ?? tipoInicial)
  const [valor, setValor] = useState(
    editar ? editar.valor.toFixed(2).replace('.', ',') : falado?.valor ? falado.valor.toFixed(2).replace('.', ',') : '',
  )
  const [pessoa, setPessoa] = useState(editar?.pessoa?.nome ?? falado?.pessoaNome ?? '')
  const [categoriaId, setCategoriaId] = useState<string | null>(editar?.categoria?.id ?? falado?.categoriaId ?? null)
  const [descricao, setDescricao] = useState(editar?.descricao ?? falado?.descricao ?? '')
  const [quitado, setQuitado] = useState(eraQuitado)
  const [data, setData] = useState(editar?.data ?? hoje())
  const [vencimento, setVencimento] = useState(editar?.vencimento ?? '')
  const [observacao, setObservacao] = useState(editar?.observacao ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  if (tipo === null)
    return (
      <main className="tela centro">
        <h1 className="centralizado">O que aconteceu?</h1>
        <button className="botao-grande entrada alto" onClick={() => setTipo('entrada')}>
          <span className="sinal">+</span>
          Entrou dinheiro
        </button>
        <button className="botao-grande saida alto" onClick={() => setTipo('saida')}>
          <span className="sinal">−</span>
          Saiu dinheiro
        </button>
        {aoFalar && (
          <button className="botao-grande voz alto" onClick={aoFalar}>
            <span className="sinal">
              <IconeMicrofone />
            </span>
            Falar o lançamento
          </button>
        )}
        <button className="botao-texto" onClick={aoFechar}>
          Cancelar
        </button>
      </main>
    )

  const entrada = tipo === 'entrada'
  const categorias = dados.categorias.filter((c) => c.tipo === tipo)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const numero = lerValor(valor)
    if (numero === null) return setErro('Informe um valor maior que zero, por exemplo 50 ou 49,90.')
    if (!quitado && vencimento === '') return setErro('Informe a data de vencimento.')
    setErro('')
    setOcupado(true)
    try {
      if (editar)
        await editarLancamento(
          editar,
          {
            tipo: tipo!,
            valor: numero,
            pessoaNome: pessoa,
            categoriaId,
            descricao,
            data: quitado ? data : editar.data,
            // Quitado mantém o vencimento que a conta já tinha; em aberto usa o do formulário.
            vencimento: quitado ? editar.vencimento : vencimento,
            observacao,
            quitado,
          },
          dados.pessoas,
        )
      else
        await criarLancamento(
          {
            tipo: tipo!,
            valor: numero,
            pessoaNome: pessoa,
            categoriaId,
            descricao,
            data: quitado ? data : hoje(),
            vencimento: quitado ? null : vencimento,
            observacao,
            quitado,
          },
          dados.pessoas,
        )
      await aoSalvar(tipo!)
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
      setOcupado(false)
    }
  }

  return (
    <main className="tela">
      <header className="topo">
        <h1 className={entrada ? 'cor-entrada' : 'cor-saida'}>
          {editar ? (entrada ? 'Editar entrada' : 'Editar saída') : entrada ? 'Nova entrada' : 'Nova saída'}
        </h1>
        <button className="botao-texto" onClick={aoFechar}>
          Cancelar
        </button>
      </header>

      {falado && (
        <div className="ouvi">
          <p>
            <span>Ouvi:</span> “{falado.frase}”
          </p>
          <div className="abas">
            <button type="button" className={entrada ? 'ativa' : ''} onClick={() => { setTipo('entrada'); setCategoriaId(null) }}>
              Entrou
            </button>
            <button type="button" className={!entrada ? 'ativa' : ''} onClick={() => { setTipo('saida'); setCategoriaId(null) }}>
              Saiu
            </button>
          </div>
          <p className="suave">Confira os campos e toque em Salvar.{falado.valor === null && ' Não entendi o valor.'}</p>
          {aoFalar && (
            <button type="button" className="botao-texto" onClick={aoFalar}>
              Falar de novo
            </button>
          )}
        </div>
      )}

      <form className="formulario" onSubmit={enviar}>
        <label>
          Valor
          <div className="campo-valor">
            <span>R$</span>
            <input
              inputMode="decimal"
              placeholder="0,00"
              autoFocus={!editar}
              value={valor}
              onChange={(e) => setValor(e.target.value)}
            />
          </div>
        </label>

        <label>
          {entrada ? 'Quem paga (devedor)' : 'Para quem (credor)'}
          <input
            list="pessoas"
            placeholder={entrada ? 'Ex.: Fulano' : 'Ex.: Posto, escola'}
            value={pessoa}
            onChange={(e) => setPessoa(e.target.value)}
          />
          <datalist id="pessoas">
            {dados.pessoas.map((p) => (
              <option key={p.id} value={p.nome} />
            ))}
          </datalist>
        </label>

        <div className="grupo">
          <span className="rotulo">Categoria</span>
          <div className="fichas">
            {categorias.map((c) => (
              <button
                type="button"
                key={c.id}
                className={categoriaId === c.id ? 'ficha ativa' : 'ficha'}
                onClick={() => setCategoriaId(categoriaId === c.id ? null : c.id)}
              >
                {c.nome}
              </button>
            ))}
          </div>
        </div>

        <div className="grupo">
          <span className="rotulo">Situação</span>
          <div className="abas">
            <button type="button" className={quitado ? 'ativa' : ''} onClick={() => setQuitado(true)}>
              {entrada ? 'Já recebi' : 'Já paguei'}
            </button>
            <button type="button" className={!quitado ? 'ativa' : ''} onClick={() => setQuitado(false)}>
              {entrada ? 'Vou receber' : 'Vou pagar'}
            </button>
          </div>
        </div>

        {editar && eraQuitado && !quitado && editar.pagamentos.length > 0 && (
          <p className="aviso-alerta">
            Ao salvar, {editar.pagamentos.length === 1 ? 'o pagamento registrado será apagado' : 'os pagamentos registrados serão apagados'} e
            o lançamento volta a ficar em aberto.
          </p>
        )}

        {quitado ? (
          <label>
            Data
            <input type="date" required value={data} onChange={(e) => setData(e.target.value)} />
          </label>
        ) : (
          <label>
            Vencimento
            <input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
          </label>
        )}

        <label>
          Descrição (opcional)
          <input
            placeholder={entrada ? 'Ex.: empréstimo, serviço' : 'Ex.: abastecimento'}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
        </label>

        <label>
          Observação (opcional)
          <textarea rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </label>

        {erro && <p className="erro">{erro}</p>}
        <button className={entrada ? 'botao fundo-entrada' : 'botao fundo-saida'} disabled={ocupado}>
          {ocupado ? 'Salvando…' : editar ? 'Salvar alterações' : 'Salvar'}
        </button>
      </form>
    </main>
  )
}
