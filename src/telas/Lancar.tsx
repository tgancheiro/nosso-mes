import { useState, type FormEvent } from 'react'
import {
  atualizarValor,
  categoriaNativa,
  criarCategoria,
  criarLancamento,
  excluirCategoria,
  dataDeReferencia,
  editarLancamento,
  falta,
  mesAlvoDosMensais,
  situacao,
  somarMeses,
  type Categoria,
  type Dados,
  type Lancamento,
  type Tipo,
} from '../dados'
import { dataBR, hoje, lerValor, mascaraValor, reais } from '../formato'
import { nomeDoMes } from '../painel'
import type { Entendido } from '../voz'
import { IconeMicrofone } from './Voz'
import { Popup, perguntar } from './Popup'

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
    editar ? mascaraValor(editar.valor.toFixed(2)) : falado?.valor ? mascaraValor(falado.valor.toFixed(2)) : '',
  )
  const [pessoa, setPessoa] = useState(editar?.pessoa?.nome ?? falado?.pessoaNome ?? '')
  const [categoriaId, setCategoriaId] = useState<string | null>(editar?.categoria?.id ?? falado?.categoriaId ?? null)
  const [descricao, setDescricao] = useState(editar?.descricao ?? falado?.descricao ?? '')
  const [quitado, setQuitado] = useState(eraQuitado)
  const [data, setData] = useState(editar?.data ?? hoje())
  const [vencimento, setVencimento] = useState(editar?.vencimento ?? '')
  const [observacao, setObservacao] = useState(editar?.observacao ?? '')
  const [repeticao, setRepeticao] = useState<'unico' | 'mensal' | 'parcelado'>('unico')
  const [totalParcelas, setTotalParcelas] = useState('')
  const [parcelaAtual, setParcelaAtual] = useState('1')
  const [ocupado, setOcupado] = useState(false)
  const [criadas, setCriadas] = useState<Categoria[]>([])
  const [novaCategoria, setNovaCategoria] = useState(false)
  const [nomeCategoria, setNomeCategoria] = useState('')
  const [criandoCategoria, setCriandoCategoria] = useState(false)
  const [erroCategoria, setErroCategoria] = useState('')
  const [excluindo, setExcluindo] = useState(false)
  const [removidas, setRemovidas] = useState<string[]>([])
  const [erro, setErro] = useState('')
  // Lançamentos da mesma pessoa no mesmo mês, encontrados ao salvar: pede confirmação antes de duplicar.
  const [repetidos, setRepetidos] = useState<Lancamento[] | null>(null)
  // Data passada encontrada ao salvar: pede confirmação antes de lançar. Guarda a data já confirmada.
  const [dataAntiga, setDataAntiga] = useState<string | null>(null)
  const [dataConfirmada, setDataConfirmada] = useState<string | null>(null)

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
  const categorias = [...dados.categorias, ...criadas.filter((n) => !dados.categorias.some((c) => c.id === n.id))]
    .filter((c) => c.tipo === tipo && !removidas.includes(c.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  async function apagarCategoria(c: Categoria) {
    if (categoriaNativa(c)) return
    const usos = dados.lancamentos.filter((l) => l.categoria?.id === c.id).length
    const aviso =
      usos === 0
        ? `Excluir a categoria "${c.nome}"?`
        : `Excluir a categoria "${c.nome}"?\n\n${usos} ${usos === 1 ? 'lançamento usa' : 'lançamentos usam'} essa categoria. ${usos === 1 ? 'Ele continua' : 'Eles continuam'} no app, só ${usos === 1 ? 'fica' : 'ficam'} sem categoria. Isso não pode ser desfeito.`
    if (!(await perguntar(aviso, 'Sim, excluir'))) return
    setErroCategoria('')
    try {
      await excluirCategoria(c.id)
      setRemovidas((antes) => [...antes, c.id])
      if (categoriaId === c.id) setCategoriaId(null)
    } catch (e) {
      setErroCategoria(e instanceof Error ? e.message : 'Não consegui excluir a categoria.')
    }
  }

  async function salvarCategoria() {
    if (!tipo || criandoCategoria) return
    setErroCategoria('')
    setCriandoCategoria(true)
    try {
      const nova = await criarCategoria(nomeCategoria, tipo, [...dados.categorias, ...criadas])
      setCriadas((antes) => [...antes, nova])
      setCategoriaId(nova.id)
      setNomeCategoria('')
      setNovaCategoria(false)
    } catch (e) {
      setErroCategoria(e instanceof Error ? e.message : 'Não consegui criar a categoria.')
    } finally {
      setCriandoCategoria(false)
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    salvar(false)
  }

  /** Troca o valor de um lançamento que já existia, em vez de criar outro. */
  async function trocarValor(existente: Lancamento) {
    const numero = lerValor(valor)
    if (numero === null) return
    setErro('')
    setOcupado(true)
    try {
      await atualizarValor(existente, numero)
      await aoSalvar(tipo!)
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
      setOcupado(false)
    }
  }

  /** Diz se a data do lançamento pede confirmação por estar no passado. */
  function dataPedeConfirmacao(ref: string): boolean {
    if (ref === '') return false
    if (editar && ref === (quitado ? editar.data : editar.vencimento)) return false
    if (!quitado) return ref < hoje()
    const repete = !editar && repeticao !== 'unico'
    if (repete && ref.slice(0, 7) < hoje().slice(0, 7)) return true
    return ref < somarMeses(hoje(), -2)
  }

  /** Quantos lançamentos uma repetição cria a partir da data informada. */
  function quantosSeraoCriados(ref: string): number {
    if (editar || repeticao === 'unico') return 1
    if (repeticao === 'parcelado') return Math.max(1, Number(totalParcelas) - Number(parcelaAtual) + 1)
    const [a1, m1] = ref.slice(0, 7).split('-').map(Number)
    const [a2, m2] = mesAlvoDosMensais().split('-').map(Number)
    return Math.max(1, (a2 - a1) * 12 + (m2 - m1) + 1)
  }

  async function salvar(confirmado: boolean, dataOk: string | null = dataConfirmada) {
    const numero = lerValor(valor)
    if (numero === null) return setErro('Informe um valor maior que zero, por exemplo 50 ou 49,90.')
    if (!quitado && vencimento === '') return setErro('Informe a data de vencimento.')
    const total = Number(totalParcelas)
    const atual = Number(parcelaAtual)
    if (!editar && repeticao === 'parcelado') {
      if (!Number.isInteger(total) || total < 2 || total > 360) return setErro('Informe o número de parcelas (de 2 a 360).')
      if (!Number.isInteger(atual) || atual < 1 || atual > total)
        return setErro('A parcela atual precisa ficar entre 1 e o número de parcelas.')
    }
    setErro('')
    const ref = quitado ? data : vencimento
    if (dataOk !== ref && dataPedeConfirmacao(ref)) {
      setRepetidos(null)
      return setDataAntiga(ref)
    }
    setDataAntiga(null)
    if (!editar && !confirmado) {
      const nome = pessoa.trim().toLowerCase()
      const mes = (quitado ? data : vencimento).slice(0, 7)
      const iguais = nome
        ? dados.lancamentos
            .filter((l) => l.tipo === tipo && l.pessoa?.nome.trim().toLowerCase() === nome && dataDeReferencia(l).startsWith(mes))
            .sort((a, b) => dataDeReferencia(a).localeCompare(dataDeReferencia(b)))
        : []
      if (iguais.length > 0) return setRepetidos(iguais)
    }
    setRepetidos(null)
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
            repetir:
              repeticao === 'mensal'
                ? { tipo: 'mensal' }
                : repeticao === 'parcelado'
                  ? { tipo: 'parcelado', atual, total }
                  : undefined,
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
              inputMode="numeric"
              placeholder="0,00"
              autoFocus={!editar}
              value={valor}
              onChange={(e) => setValor(mascaraValor(e.target.value))}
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
          <div className="rotulo-linha">
            <span className="rotulo">{excluindo ? 'Toque na categoria para excluir' : 'Categoria'}</span>
          </div>
          <div className="fichas">
            {categorias.map((c) => (
              <button
                type="button"
                key={c.id}
                className={excluindo ? (categoriaNativa(c) ? 'ficha ficha-fixa' : 'ficha ficha-excluir') : categoriaId === c.id ? 'ficha ativa' : 'ficha'}
                aria-label={excluindo && !categoriaNativa(c) ? `Excluir a categoria ${c.nome}` : undefined}
                disabled={excluindo && categoriaNativa(c)}
                onClick={() => (excluindo ? apagarCategoria(c) : setCategoriaId(categoriaId === c.id ? null : c.id))}
              >
                {c.nome}
                {excluindo && !categoriaNativa(c) && <span aria-hidden="true"> ✕</span>}
              </button>
            ))}
            {!novaCategoria && !excluindo && (
              <button type="button" className="ficha ficha-nova" onClick={() => setNovaCategoria(true)}>
                + Nova categoria
              </button>
            )}
            {!novaCategoria && !excluindo && categorias.some((c) => !categoriaNativa(c)) && (
              <button
                type="button"
                className="ficha ficha-excluir"
                onClick={() => {
                  setExcluindo(true)
                  setErroCategoria('')
                }}
              >
                − Excluir categoria
              </button>
            )}
            {excluindo && (
              <button type="button" className="ficha ficha-nova" onClick={() => setExcluindo(false)}>
                Pronto
              </button>
            )}
          </div>
          {novaCategoria && (
            <div className="nova-categoria">
              <input
                autoFocus
                maxLength={40}
                placeholder="Nome da categoria. Ex.: Academia"
                aria-label="Nome da nova categoria"
                value={nomeCategoria}
                onChange={(e) => setNomeCategoria(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    salvarCategoria()
                  }
                }}
              />
              <div className="nova-categoria-botoes">
                <button type="button" className="botao compacto" disabled={criandoCategoria || nomeCategoria.trim() === ''} onClick={salvarCategoria}>
                  {criandoCategoria ? 'Criando…' : 'Criar'}
                </button>
                <button
                  type="button"
                  className="botao secundario compacto"
                  onClick={() => {
                    setNovaCategoria(false)
                    setNomeCategoria('')
                    setErroCategoria('')
                  }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
          {erroCategoria && <p className="erro">{erroCategoria}</p>}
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

        {!editar && (
          <div className="grupo">
            <span className="rotulo">Parcela</span>
            <div className="abas tres">
              <button type="button" className={repeticao === 'unico' ? 'ativa' : ''} onClick={() => setRepeticao('unico')}>
                Único
              </button>
              <button type="button" className={repeticao === 'mensal' ? 'ativa' : ''} onClick={() => setRepeticao('mensal')}>
                Mensal
              </button>
              <button
                type="button"
                className={repeticao === 'parcelado' ? 'ativa' : ''}
                onClick={() => setRepeticao('parcelado')}
              >
                Parcelado
              </button>
            </div>
            {repeticao === 'mensal' && (
              <p className="suave">
                Repete todo mês no mesmo dia. Já ficam lançados os meses até {nomeDoMes(mesAlvoDosMensais()).toLowerCase()}, e a
                cada mês que passa o aplicativo acrescenta mais um.
              </p>
            )}
            {repeticao === 'parcelado' && (
              <>
                <div className="dupla-campos">
                  <label>
                    Número de parcelas
                    <input
                      inputMode="numeric"
                      placeholder="Ex.: 6"
                      value={totalParcelas}
                      onChange={(e) => setTotalParcelas(e.target.value.replace(/\D/g, ''))}
                    />
                  </label>
                  <label>
                    Esta é a parcela nº
                    <input
                      inputMode="numeric"
                      value={parcelaAtual}
                      onChange={(e) => setParcelaAtual(e.target.value.replace(/\D/g, ''))}
                    />
                  </label>
                </div>
                {Number(totalParcelas) >= 2 &&
                  Number(parcelaAtual) >= 1 &&
                  Number(parcelaAtual) <= Number(totalParcelas) &&
                  (quitado ? data : vencimento) !== '' && (
                    <p className="suave">
                      {Number(totalParcelas) - Number(parcelaAtual) + 1 === 1
                        ? 'É a última parcela: será criado só este lançamento.'
                        : `Serão criados ${Number(totalParcelas) - Number(parcelaAtual) + 1} lançamentos de ${reais(lerValor(valor) ?? 0)}, um por mês, da parcela ${parcelaAtual}/${totalParcelas} até a ${totalParcelas}/${totalParcelas}, em ${nomeDoMes(
                            somarMeses(quitado ? data : vencimento, Number(totalParcelas) - Number(parcelaAtual)).slice(0, 7),
                          ).toLowerCase()}.`}
                    </p>
                  )}
              </>
            )}
          </div>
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
        {dataAntiga ? (
          <Popup titulo="Data no passado" classe="repetido data-antiga" aoFechar={ocupado ? undefined : () => setDataAntiga(null)}>
            <h2>A data {dataBR(dataAntiga)} já passou</h2>
            <p>
              {quitado
                ? `Você informou ${entrada ? 'um recebimento' : 'um pagamento'} com data de ${dataBR(dataAntiga)}.`
                : `Você informou o vencimento em ${dataBR(dataAntiga)}. Como essa data já passou, ${
                    quantosSeraoCriados(dataAntiga) === 1 ? 'o lançamento vai entrar' : 'os lançamentos antigos vão entrar'
                  } como em atraso.`}
              {quantosSeraoCriados(dataAntiga) > 1 &&
                ` Por ser ${repeticao === 'mensal' ? 'mensal' : 'parcelado'}, serão criados ${quantosSeraoCriados(dataAntiga)} lançamentos, um por mês, a partir de ${nomeDoMes(dataAntiga.slice(0, 7)).toLowerCase()}.`}
            </p>
            <p>
              <strong>Confira principalmente o ano.</strong> Tem certeza de que quer lançar com essa data?
            </p>
            <button
              type="button"
              className={entrada ? 'botao fundo-entrada' : 'botao fundo-saida'}
              disabled={ocupado}
              onClick={() => {
                setDataConfirmada(dataAntiga)
                salvar(false, dataAntiga)
              }}
            >
              {ocupado ? 'Salvando…' : `Sim, lançar em ${dataBR(dataAntiga)}`}
            </button>
            <button type="button" className="botao secundario" disabled={ocupado} onClick={() => setDataAntiga(null)}>
              Não, corrigir a data
            </button>
          </Popup>
        ) : repetidos ? (
          <Popup titulo="Lançamento parecido já existe" classe="repetido" aoFechar={ocupado ? undefined : () => setRepetidos(null)}>
            <h2>
              Já existe lançamento de “{pessoa.trim()}” em {nomeDoMes((quitado ? data : vencimento).slice(0, 7)).toLowerCase()}
            </h2>
            <p>Confira se não é o mesmo. Você pode trocar o valor de um que já existe ou lançar um novo.</p>
            <ul>
              {repetidos.map((l) => (
                <li key={l.id}>
                  <div>
                    <strong>{reais(l.valor)}</strong>
                    <span className="suave">
                      {l.vencimento ? `vence ${dataBR(l.vencimento)}` : dataBR(l.data)} ·{' '}
                      {falta(l) <= 0 ? (entrada ? 'recebido' : 'pago') : 'em aberto'}
                      {l.descricao ? ` · ${l.descricao}` : ''}
                    </span>
                  </div>
                  <button type="button" className="botao secundario" disabled={ocupado} onClick={() => trocarValor(l)}>
                    Trocar este para {reais(lerValor(valor) ?? 0)}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className={entrada ? 'botao fundo-entrada' : 'botao fundo-saida'} disabled={ocupado} onClick={() => salvar(true)}>
              {ocupado ? 'Salvando…' : 'Lançar como novo'}
            </button>
            <button type="button" className="botao-texto" disabled={ocupado} onClick={() => setRepetidos(null)}>
              Voltar e revisar
            </button>
          </Popup>
        ) : null}
        <button className={entrada ? 'botao fundo-entrada' : 'botao fundo-saida'} disabled={ocupado}>
          {ocupado ? 'Salvando…' : editar ? 'Salvar alterações' : 'Salvar'}
        </button>
      </form>
    </main>
  )
}
