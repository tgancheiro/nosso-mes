import { useState, type FormEvent } from 'react'
import {
  atualizarCaixinha,
  concluirCaixinha,
  CATEGORIA_CAIXINHAS,
  criarAporte,
  criarCaixinha,
  excluirAporte,
  excluirCaixinha,
  resumoDaCaixinha,
  type Caixinha,
  type Categoria,
} from '../dados'
import { dataBR, hoje, lerValor, mascaraValor, reais } from '../formato'
import { mudarMes, nomeDoMes } from '../painel'
import BotaoConfirmar from './BotaoConfirmar'
import { Anel, GraficoMeses, previsao, sequencia } from './GraficosCaixinha'

type Props = {
  caixinhas: Caixinha[]
  categorias: Categoria[]
  aoFechar: () => void
  aoMudar: () => Promise<void>
}

const pct = (parte: number, todo: number) => `${todo > 0 ? Math.max(0, Math.min(100, (parte / todo) * 100)) : 0}%`

export default function Caixinhas({ caixinhas, categorias, aoFechar, aoMudar }: Props) {
  const [abertaId, setAbertaId] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const aberta = caixinhas.find((c) => c.id === abertaId)

  if (aberta) return <Uma caixinha={aberta} categorias={categorias} aoFechar={() => setAbertaId(null)} aoMudar={aoMudar} />
  if (criando) return <Formulario aoFechar={() => setCriando(false)} aoMudar={aoMudar} />

  const guardar = caixinhas.filter((c) => c.tipo === 'guardar')
  const quitar = caixinhas.filter((c) => c.tipo === 'quitar' && !c.concluida_em)
  const conquistas = caixinhas
    .filter((c) => c.concluida_em)
    .sort((a, b) => (b.concluida_em ?? '').localeCompare(a.concluida_em ?? ''))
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

      {conquistas.length > 0 && (
        <>
          <div className="cabeca-lista">
            <h2 className="titulo-secao">Conquistas</h2>
            <span className="suave">
              {conquistas.length} {conquistas.length === 1 ? 'meta quitada' : 'metas quitadas'}
            </span>
          </div>
          {conquistas.map((c) => (
            <button key={c.id} className="cx-cartao cx-conquista" onClick={() => setAbertaId(c.id)}>
              <Trofeu />
              <span className="cx-texto">
                <span className="res-linha">
                  <strong>{c.nome} ›</strong>
                  <strong className="cx-ouro">{reais(c.saldo_devedor_inicial ?? 0)}</strong>
                </span>
                <span className="suave">Dívida quitada em {dataBR(c.concluida_em ?? '')}</span>
              </span>
            </button>
          ))}
        </>
      )}
    </main>
  )
}

/** Troféu de ouro das metas quitadas. */
function Trofeu({ tamanho = 44 }: { tamanho?: number }) {
  return (
    <svg className="cx-trofeu" width={tamanho} height={tamanho} viewBox="0 0 48 48" role="img" aria-label="Troféu de ouro">
      <circle cx="24" cy="24" r="23" fill="#fbf1cf" stroke="#d9a520" strokeWidth="2" />
      <path d="M16 12h16v8a8 8 0 0 1-16 0z" fill="#e0aa1f" />
      <path d="M16 14h-4.5a1 1 0 0 0-1 1c0 4 2.5 6.5 6.5 7M32 14h4.5a1 1 0 0 1 1 1c0 4-2.5 6.5-6.5 7" fill="none" stroke="#c9951a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M22 27.5h4V32h-4z" fill="#c9951a" />
      <path d="M17.5 32h13a1.5 1.5 0 0 1 1.5 1.5V36H16v-2.5a1.5 1.5 0 0 1 1.5-1.5z" fill="#e0aa1f" />
      <path d="M24 14.5l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4z" fill="#fff6d6" />
    </svg>
  )
}

function Cartao({ caixinha: c, aoAbrir }: { caixinha: Caixinha; aoAbrir: () => void }) {
  const r = resumoDaCaixinha(c)
  const quitar = c.tipo === 'quitar'
  return (
    <button className={quitar ? 'cx-cartao cx-quitar' : 'cx-cartao cx-guardar'} onClick={aoAbrir}>
      <span className="cx-com-anel">
        <Anel
          parte={c.meta_mensal ? r.noMes : r.acumulado}
          todo={c.meta_mensal ?? (quitar ? (c.saldo_devedor_inicial ?? 0) : (c.meta_total ?? 0))}
          rotulo={c.meta_mensal ? 'Meta do mês' : 'Progresso'}
        />
        <span className="cx-texto">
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
        </span>
      </span>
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

function Uma({ caixinha: c, categorias, aoFechar, aoMudar }: { caixinha: Caixinha; categorias: Categoria[]; aoFechar: () => void; aoMudar: () => Promise<void> }) {
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState('')
  const [data, setData] = useState(hoje())
  const [observacao, setObservacao] = useState('')
  const [retirada, setRetirada] = useState(false)
  const [comSaida, setComSaida] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  if (editando) return <Formulario editar={c} aoFechar={() => setEditando(false)} aoMudar={aoMudar} />

  const quitar = c.tipo === 'quitar'
  const concluida = Boolean(c.concluida_em)
  const r = resumoDaCaixinha(c)
  const alvo = quitar ? (c.saldo_devedor_inicial ?? 0) : (c.meta_total ?? 0)

  const seguidos = sequencia(c)
  const incentivo =
    quitar && r.restante === 0 && alvo > 0
      ? 'Dívida quitada. Parabéns!'
      : !quitar && alvo > 0 && r.acumulado >= alvo
        ? 'Objetivo alcançado. Parabéns!'
        : seguidos >= 2
          ? `${seguidos} meses seguidos batendo a meta. Continue assim!`
          : c.meta_mensal && r.noMes >= c.meta_mensal
            ? 'Meta deste mês batida. Muito bem!'
            : c.meta_mensal && r.noMes > 0
              ? `Você já fez ${Math.round((r.noMes / c.meta_mensal) * 100)}% da meta deste mês.`
              : ''

  const falta = quitar ? r.restante : Math.max(0, alvo - r.acumulado)
  const prev = alvo > 0 && c.meta_mensal ? previsao(falta, c.meta_mensal, r.noMes) : null
  // "E se": um quarto a mais por mês, arredondado para a dezena.
  const maior = c.meta_mensal ? Math.ceil((c.meta_mensal * 1.25) / 10) * 10 : 0
  const prevMaior = prev && maior ? previsao(falta, maior, r.noMes) : null
  const tempo = (meses: number) => {
    const anos = Math.floor(meses / 12)
    const resto = meses % 12
    const a = anos > 0 ? `${anos} ${anos === 1 ? 'ano' : 'anos'}` : ''
    const m = resto > 0 ? `${resto} ${resto === 1 ? 'mês' : 'meses'}` : ''
    return a && m ? `${a} e ${m}` : a || m
  }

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
      await criarAporte(c, retirada ? -numero : numero, data, observacao, !retirada && comSaida ? { categorias } : undefined)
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
        {concluida ? (
          <span className="selo-tipo cx-selo-ouro">Meta concluída</span>
        ) : quitar ? (
          <BotaoConfirmar
            rotulo="Quitar dívida ✓"
            classe="selo-tipo selo-botao fundo-saida"
            pergunta={
              r.restante > 0
                ? `Dar quitação em “${c.nome}”? Ainda constam ${reais(r.restante)} em aberto. A meta será dada como concluída e passará para as suas conquistas. A quitação não cria nenhuma saída: se você pagou algum valor, registre antes em “Registrar abatimento”.`
                : `Dar quitação em “${c.nome}”? A meta será dada como concluída e passará para as suas conquistas. A quitação não cria nenhuma saída: se você pagou algum valor, registre antes em “Registrar abatimento”.`
            }
            confirmar="Sim, dar quitação"
            classeConfirmar="botao fundo-entrada"
            desabilitado={ocupado}
            aoConfirmar={() =>
              executar(async () => {
                await concluirCaixinha(c.id, hoje())
                await aoMudar()
              })
            }
          />
        ) : (
          <span className="selo-tipo fundo-entrada">Guardar</span>
        )}
      </header>

      {concluida && (
        <section className="cartao cx-conquista-topo">
          <Trofeu tamanho={72} />
          <h1>{c.nome}</h1>
          <p className="cx-ouro">
            <strong>Dívida quitada em {dataBR(c.concluida_em ?? '')}</strong>
          </p>
          <p className="suave">
            {reais(alvo)} de dívida · {reais(r.acumulado)} abatidos por aqui. Esta conquista fica guardada até você excluir.
          </p>
          <BotaoConfirmar
            rotulo="Reabrir esta meta"
            classe="botao-texto"
            pergunta="Reabrir esta meta? Ela volta para a lista de dívidas a quitar."
            confirmar="Sim, reabrir"
            classeConfirmar="botao"
            desabilitado={ocupado}
            aoConfirmar={() =>
              executar(async () => {
                await concluirCaixinha(c.id, null)
                await aoMudar()
              })
            }
          />
          {erro && <p className="erro">{erro}</p>}
        </section>
      )}

      {!concluida && (
      <section className="cartao">
        <h1>{c.nome}</h1>
        {(alvo > 0 || c.meta_mensal) && (
          <div className="cx-aneis">
            {alvo > 0 && (
              <div>
                <Anel parte={r.acumulado} todo={alvo} tamanho={104} rotulo={quitar ? 'Dívida quitada' : 'Objetivo'} />
                <span>{quitar ? 'da dívida quitada' : 'do objetivo'}</span>
              </div>
            )}
            {c.meta_mensal && (
              <div>
                <Anel parte={r.noMes} todo={c.meta_mensal} tamanho={104} rotulo="Meta do mês" />
                <span>da meta do mês</span>
              </div>
            )}
          </div>
        )}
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
        {incentivo && <p className="cx-incentivo">{incentivo}</p>}
        <button className="botao secundario" disabled={ocupado} onClick={() => setEditando(true)}>
          Editar nome e metas
        </button>
      </section>
      )}

      {alvo > 0 && !concluida && (
        <section className="cartao">
          <h2>Previsão</h2>
          {falta === 0 ? (
            <p className="cx-incentivo">{quitar ? 'Dívida quitada.' : 'Objetivo alcançado.'}</p>
          ) : prev ? (
            <>
              <div className="cx-previsao">
                <div>
                  <span>{quitar ? 'Falta quitar' : 'Falta guardar'}</span>
                  <strong>{reais(falta)}</strong>
                </div>
                <div>
                  <span>Por mês</span>
                  <strong>{reais(c.meta_mensal ?? 0)}</strong>
                </div>
                <div>
                  <span>Tempo</span>
                  <strong>{prev.meses} {prev.meses === 1 ? 'mês' : 'meses'}</strong>
                </div>
              </div>
              <p>
                Mantendo a meta, você termina em <strong>{nomeDoMes(prev.fim).toLowerCase()}</strong>
                {prev.meses >= 12 ? ` (${tempo(prev.meses)})` : ''}.
              </p>
              {prevMaior && prevMaior.meses < prev.meses && (
                <p className="cx-incentivo">
                  Com {reais(maior)} por mês, termina {tempo(prev.meses - prevMaior.meses)} antes, em{' '}
                  {nomeDoMes(prevMaior.fim).toLowerCase()}.
                </p>
              )}
              <h3 className="cx-marcos-titulo">Marcos do caminho</h3>
              <ol className="cx-marcos">
                {[25, 50, 75, 100].map((p) => {
                  const ponto = (alvo * p) / 100
                  const feito = r.acumulado >= ponto
                  const quando = feito ? null : previsao(ponto - r.acumulado, c.meta_mensal ?? 0, r.noMes)
                  return (
                    <li key={p} className={feito ? 'feito' : ''}>
                      <span className="cx-marco-bola" aria-hidden="true">{feito ? '✓' : ''}</span>
                      <span className="cx-marco-texto">
                        <strong>
                          {p === 100 ? (quitar ? 'Dívida quitada' : 'Objetivo completo') : `${p}% ${quitar ? 'quitado' : 'guardado'}`}
                        </strong>
                        <span>
                          {reais(ponto)} · {feito ? 'já alcançado' : quando ? `previsto para ${nomeDoMes(quando.fim).toLowerCase()}` : ''}
                        </span>
                      </span>
                    </li>
                  )
                })}
              </ol>
            </>
          ) : (
            <p className="suave">Defina uma meta por mês em "Editar nome e metas" para ver em quanto tempo você termina.</p>
          )}
        </section>
      )}

      <section className="cartao">
        <h2>{quitar ? 'Abatido nos últimos meses' : 'Guardado nos últimos meses'}</h2>
        <GraficoMeses caixinha={c} />
      </section>

      {!concluida && (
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
        {!retirada && (
          <label className="marcar">
            <input type="checkbox" checked={comSaida} onChange={(e) => setComSaida(e.target.checked)} />
            <span>
              Lançar também como saída
              <small>
                {comSaida
                  ? `Cria sozinho uma saída paga de mesmo valor e data, na categoria “${CATEGORIA_CAIXINHAS}”.`
                  : 'Só registra aqui. Use se essa saída já foi lançada.'}
              </small>
            </span>
          </label>
        )}
        {erro && <p className="erro">{erro}</p>}
        <button className="botao" disabled={ocupado}>
          {ocupado ? 'Salvando…' : quitar ? 'Registrar abatimento' : retirada ? 'Registrar retirada' : 'Guardar'}
        </button>
      </form>
      )}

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
                pergunta="Apagar este movimento? Se ele criou uma saída, ela é apagada junto."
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
