import { useState, type FormEvent } from 'react'
import {
  atualizarCaixinha,
  criarAporte,
  criarCaixinha,
  excluirAporte,
  excluirCaixinha,
  resumoDaCaixinha,
  type Caixinha,
} from '../dados'
import { dataBR, hoje, lerValor, mascaraValor, reais } from '../formato'
import { mudarMes, nomeDoMes } from '../painel'
import BotaoConfirmar from './BotaoConfirmar'

type Props = {
  caixinhas: Caixinha[]
  aoFechar: () => void
  aoMudar: () => Promise<void>
}

const pct = (parte: number, todo: number) => `${todo > 0 ? Math.max(0, Math.min(100, (parte / todo) * 100)) : 0}%`

export default function Caixinhas({ caixinhas, aoFechar, aoMudar }: Props) {
  const [abertaId, setAbertaId] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const aberta = caixinhas.find((c) => c.id === abertaId)

  if (aberta) return <Uma caixinha={aberta} aoFechar={() => setAbertaId(null)} aoMudar={aoMudar} />
  if (criando) return <Formulario aoFechar={() => setCriando(false)} aoMudar={aoMudar} />

  const guardar = caixinhas.filter((c) => c.tipo === 'guardar')
  const quitar = caixinhas.filter((c) => c.tipo === 'quitar')
  const totalGuardado = guardar.reduce((s, c) => s + resumoDaCaixinha(c).acumulado, 0)

  return (
    <main className="tela">
      <header className="topo">
        <button className="botao-texto" onClick={aoFechar}>
          ← Voltar
        </button>
        <h1>Caixinhas e metas</h1>
      </header>

      {caixinhas.length === 0 && (
        <p className="suave">
          Crie uma caixinha para guardar dinheiro todo mês, ou uma meta para ir abatendo uma dívida, como o financiamento
          da casa.
        </p>
      )}

      {guardar.length > 0 && (
        <>
          <div className="cabeca-lista">
            <h2 className="titulo-secao">Guardar dinheiro</h2>
            <strong className="cor-entrada">{reais(totalGuardado)}</strong>
          </div>
          {guardar.map((c) => (
            <Cartao key={c.id} caixinha={c} aoAbrir={() => setAbertaId(c.id)} />
          ))}
        </>
      )}

      {quitar.length > 0 && (
        <>
          <h2 className="titulo-secao">Quitar dívidas</h2>
          {quitar.map((c) => (
            <Cartao key={c.id} caixinha={c} aoAbrir={() => setAbertaId(c.id)} />
          ))}
        </>
      )}

      <button className="botao" onClick={() => setCriando(true)}>
        Nova caixinha ou meta
      </button>
    </main>
  )
}

function Cartao({ caixinha: c, aoAbrir }: { caixinha: Caixinha; aoAbrir: () => void }) {
  const r = resumoDaCaixinha(c)
  const quitar = c.tipo === 'quitar'
  return (
    <button className="cx-cartao" onClick={aoAbrir}>
      <span className="res-linha">
        <strong>{c.nome} ›</strong>
        <strong className={quitar ? 'cor-saida' : 'cor-entrada'}>{reais(quitar ? r.restante : r.acumulado)}</strong>
      </span>
      <span className="suave">
        {quitar
          ? `falta quitar · já abatido ${reais(r.acumulado)}`
          : c.meta_total
            ? `guardado · objetivo de ${reais(c.meta_total)}`
            : 'guardado até agora'}
      </span>
      {(quitar || c.meta_total) && (
        <span className="cx-barra" aria-hidden="true">
          <span style={{ width: pct(r.acumulado, quitar ? (c.saldo_devedor_inicial ?? 0) : (c.meta_total ?? 0)) }} />
        </span>
      )}
      {c.meta_mensal ? (
        <span className={r.noMes >= c.meta_mensal ? 'cx-mes batida' : 'cx-mes'}>
          Este mês: {reais(r.noMes)} de {reais(c.meta_mensal)}
          {r.noMes >= c.meta_mensal ? ' · meta batida' : ` · faltam ${reais(c.meta_mensal - r.noMes)}`}
        </span>
      ) : (
        <span className="cx-mes">Este mês: {reais(r.noMes)}</span>
      )}
    </button>
  )
}

function Formulario({ editar, aoFechar, aoMudar }: { editar?: Caixinha; aoFechar: () => void; aoMudar: () => Promise<void> }) {
  const numero = (n: number | null | undefined) => (n ? mascaraValor(n.toFixed(2)) : '')
  const [tipo, setTipo] = useState<'guardar' | 'quitar'>(editar?.tipo ?? 'guardar')
  const [nome, setNome] = useState(editar?.nome ?? '')
  const [mensal, setMensal] = useState(numero(editar?.meta_mensal))
  const [total, setTotal] = useState(numero(editar?.meta_total))
  const [divida, setDivida] = useState(numero(editar?.saldo_devedor_inicial))
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const quitar = tipo === 'quitar'

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (nome.trim() === '') return setErro('Dê um nome, por exemplo "Reserva" ou "Casa".')
    const valorDivida = lerValor(divida)
    if (quitar && valorDivida === null) return setErro('Informe quanto falta pagar da dívida hoje.')
    setErro('')
    setOcupado(true)
    try {
      const campos = {
        nome: nome.trim(),
        tipo,
        meta_mensal: lerValor(mensal),
        meta_total: quitar ? null : lerValor(total),
        saldo_devedor_inicial: quitar ? valorDivida : null,
      }
      if (editar) await atualizarCaixinha(editar.id, campos)
      else await criarCaixinha(campos)
      await aoMudar()
      aoFechar()
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
      setOcupado(false)
    }
  }

  return (
    <main className="tela">
      <header className="topo">
        <h1>{editar ? 'Editar' : 'Nova caixinha ou meta'}</h1>
        <button className="botao-texto" onClick={aoFechar}>
          Cancelar
        </button>
      </header>
      <form className="formulario" onSubmit={salvar}>
        {!editar && (
          <div className="grupo">
            <span className="rotulo">Para quê?</span>
            <div className="abas">
              <button type="button" className={!quitar ? 'ativa' : ''} onClick={() => setTipo('guardar')}>
                Guardar dinheiro
              </button>
              <button type="button" className={quitar ? 'ativa' : ''} onClick={() => setTipo('quitar')}>
                Quitar uma dívida
              </button>
            </div>
          </div>
        )}
        <label>
          Nome
          <input placeholder={quitar ? 'Ex.: Financiamento da casa' : 'Ex.: Reserva, viagem'} value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        {quitar && (
          <label>
            Quanto falta pagar da dívida {editar ? '(valor de partida)' : 'hoje'}
            <div className="campo-valor">
              <span>R$</span>
              <input inputMode="numeric" placeholder="0,00" value={divida} onChange={(e) => setDivida(mascaraValor(e.target.value))} />
            </div>
          </label>
        )}
        <label>
          {quitar ? 'Meta de abatimento por mês (opcional)' : 'Meta para guardar por mês (opcional)'}
          <div className="campo-valor">
            <span>R$</span>
            <input inputMode="numeric" placeholder="0,00" value={mensal} onChange={(e) => setMensal(mascaraValor(e.target.value))} />
          </div>
        </label>
        {!quitar && (
          <label>
            Objetivo total (opcional)
            <div className="campo-valor">
              <span>R$</span>
              <input inputMode="numeric" placeholder="0,00" value={total} onChange={(e) => setTotal(mascaraValor(e.target.value))} />
            </div>
          </label>
        )}
        {erro && <p className="erro">{erro}</p>}
        <button className="botao" disabled={ocupado}>
          {ocupado ? 'Salvando…' : 'Salvar'}
        </button>
      </form>
    </main>
  )
}

function Uma({ caixinha: c, aoFechar, aoMudar }: { caixinha: Caixinha; aoFechar: () => void; aoMudar: () => Promise<void> }) {
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState('')
  const [data, setData] = useState(hoje())
  const [observacao, setObservacao] = useState('')
  const [retirada, setRetirada] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  if (editando) return <Formulario editar={c} aoFechar={() => setEditando(false)} aoMudar={aoMudar} />

  const quitar = c.tipo === 'quitar'
  const r = resumoDaCaixinha(c)
  const alvo = quitar ? (c.saldo_devedor_inicial ?? 0) : (c.meta_total ?? 0)

  // Últimos seis meses, do mais recente para o mais antigo.
  const meses = Array.from({ length: 6 }, (_, i) => mudarMes(hoje().slice(0, 7), -i))
  const noMes = (mes: string) =>
    Math.round(c.aportes.filter((a) => a.data.startsWith(mes)).reduce((s, a) => s + a.valor, 0) * 100) / 100

  async function executar(acao: () => Promise<void>) {
    setErro('')
    setOcupado(true)
    try {
      await acao()
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    } finally {
      setOcupado(false)
    }
  }

  function lancar(e: FormEvent) {
    e.preventDefault()
    const numero = lerValor(valor)
    if (numero === null) return setErro('Informe um valor maior que zero.')
    if (retirada && numero > r.acumulado) return setErro('A retirada é maior do que o que está guardado.')
    executar(async () => {
      await criarAporte(c.id, retirada ? -numero : numero, data, observacao)
      await aoMudar()
      setValor('')
      setObservacao('')
      setRetirada(false)
    })
  }

  return (
    <main className="tela">
      <header className="topo">
        <button className="botao-texto" onClick={aoFechar}>
          ← Voltar
        </button>
        <span className={quitar ? 'selo-tipo fundo-saida' : 'selo-tipo fundo-entrada'}>{quitar ? 'Quitar dívida' : 'Guardar'}</span>
      </header>

      <section className="cartao">
        <h1>{c.nome}</h1>
        <div className="valores">
          <strong className={quitar ? 'valor-total cor-saida' : 'valor-total cor-entrada'}>{reais(quitar ? r.restante : r.acumulado)}</strong>
          <span className="suave">
            {quitar
              ? `falta quitar · já abatido ${reais(r.acumulado)} de ${reais(alvo)}`
              : alvo > 0
                ? `guardado · faltam ${reais(Math.max(0, alvo - r.acumulado))} para o objetivo de ${reais(alvo)}`
                : 'guardado até agora'}
          </span>
        </div>
        {alvo > 0 && (
          <span className="cx-barra" aria-hidden="true">
            <span style={{ width: pct(r.acumulado, alvo) }} />
          </span>
        )}
        {c.meta_mensal ? (
          <p className={r.noMes >= c.meta_mensal ? 'cx-mes batida' : 'cx-mes'}>
            Meta do mês: {reais(r.noMes)} de {reais(c.meta_mensal)}
            {r.noMes >= c.meta_mensal ? ' · meta batida' : ` · faltam ${reais(c.meta_mensal - r.noMes)}`}
          </p>
        ) : (
          <p className="suave">Sem meta mensal definida.</p>
        )}
        <button className="botao secundario" disabled={ocupado} onClick={() => setEditando(true)}>
          Editar nome e metas
        </button>
      </section>

      <form className="cartao" onSubmit={lancar}>
        <h2>{quitar ? 'Registrar abatimento' : retirada ? 'Registrar retirada' : 'Guardar dinheiro'}</h2>
        {!quitar && (
          <div className="abas">
            <button type="button" className={!retirada ? 'ativa' : ''} onClick={() => setRetirada(false)}>
              Guardar
            </button>
            <button type="button" className={retirada ? 'ativa' : ''} onClick={() => setRetirada(true)}>
              Retirar
            </button>
          </div>
        )}
        <label>
          Valor
          <div className="campo-valor">
            <span>R$</span>
            <input inputMode="numeric" placeholder="0,00" value={valor} onChange={(e) => setValor(mascaraValor(e.target.value))} />
          </div>
        </label>
        <label>
          Data
          <input type="date" required value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <label>
          Observação (opcional)
          <input placeholder={quitar ? 'Ex.: balão de dezembro' : 'Ex.: sobra do mês'} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <button className="botao" disabled={ocupado}>
          {ocupado ? 'Salvando…' : quitar ? 'Registrar abatimento' : retirada ? 'Registrar retirada' : 'Guardar'}
        </button>
      </form>

      <section className="cartao">
        <h2>Mês a mês</h2>
        <ul className="historico">
          {meses.map((m) => {
            const v = noMes(m)
            const bateu = c.meta_mensal ? v >= c.meta_mensal : false
            return (
              <li key={m} className="cx-linha-mes">
                <span>{nomeDoMes(m)}</span>
                <span className={bateu ? 'cx-mes batida' : 'cx-mes'}>
                  {reais(v)}
                  {c.meta_mensal ? ` de ${reais(c.meta_mensal)}${bateu ? ' ✓' : ''}` : ''}
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="cartao">
        <h2>Movimentos</h2>
        {c.aportes.length === 0 && <p className="suave">Nenhum movimento ainda.</p>}
        <ul className="historico">
          {[...c.aportes].reverse().map((a) => (
            <li key={a.id} className="cx-linha-mes">
              <span>
                <strong className={a.valor < 0 ? 'cor-saida' : 'cor-entrada'}>{reais(a.valor)}</strong>
                <br />
                <span className="suave">
                  {dataBR(a.data)}
                  {a.observacao ? ` · ${a.observacao}` : ''}
                </span>
              </span>
              <BotaoConfirmar
                rotulo="Desfazer"
                pergunta="Apagar este movimento?"
                confirmar="Sim, apagar"
                desabilitado={ocupado}
                aoConfirmar={() =>
                  executar(async () => {
                    await excluirAporte(a.id)
                    await aoMudar()
                  })
                }
              />
            </li>
          ))}
        </ul>
      </section>

      <BotaoConfirmar
        rotulo={quitar ? 'Excluir esta meta' : 'Excluir esta caixinha'}
        pergunta="Excluir e apagar todos os movimentos registrados aqui? Isso não pode ser desfeito."
        confirmar="Sim, excluir"
        desabilitado={ocupado}
        aoConfirmar={() =>
          executar(async () => {
            await excluirCaixinha(c.id)
            await aoMudar()
            aoFechar()
          })
        }
      />
    </main>
  )
}
