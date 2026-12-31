import { useState, type CSSProperties } from 'react'
import { supabase, mensagemDeErro, type Casa, type Membro } from '../supabase'
import { resumoDaCaixinha, type Dados, type Tipo } from '../dados'
import { mesAtual, mudarMes, nomeDoMes, precisaDeAtencao, type Atencao, resultadoDoMes, resumoDoMes, saldoEsperado } from '../painel'
import { dataBR, reais } from '../formato'
import BotaoConfirmar from './BotaoConfirmar'
import Deslizar from './Deslizar'
import { baixarBackup, baixarPlanilha } from '../backup'
import { Anel } from './GraficosCaixinha'
import { apagarCopias } from '../local'
import { desligarAvisos } from '../avisos'
import ConviteAvisos from './ConviteAvisos'
import { ModeloB, ModeloC, ModeloD, type DadosDoModelo } from './InicioModelos'
import { lerTelaInicial } from '../preferencias'

type Props = {
  casa: Casa
  membros: Membro[]
  meuId: string
  dados: Dados
  mes: string
  aoMudarMes: (mes: string) => void
  aoAbrirPendentes: (tipo: Tipo) => void
  aoAbrirAtrasados: () => void
  /** Data e hora da cópia automática guardada neste aparelho. */
  copiaLocal: string | null
  /** Abre a aba Entradas ou Saídas no mês escolhido. */
  aoAbrirLista: (tipo: Tipo) => void
  aoAbrirLancamento: (id: string) => void
  aoAbrirSaldo: () => void
  aoAbrirCaixinhas: () => void
  aoAbrirConfiguracoes: () => void
  /** Recarrega os dados depois de marcar um lançamento como pago pela tela inicial. */
  aoMudar: () => Promise<void> | void
}

export default function Inicio(props: Props) {
  const { casa, membros, meuId, dados, mes, aoMudarMes, aoAbrirPendentes, copiaLocal, aoAbrirLista, aoAbrirLancamento, aoAbrirSaldo, aoAbrirCaixinhas, aoAbrirConfiguracoes } = props
  // Metas já quitadas são conquistas: não entram no que falta guardar ou quitar.
  const caixinhas = (dados.caixinhas ?? []).filter((c) => !c.concluida_em)
  const guardado = caixinhas.filter((c) => c.tipo === 'guardar').reduce((s, c) => s + resumoDaCaixinha(c).acumulado, 0)
  const comMeta = caixinhas.filter((c) => c.meta_mensal)
  const metaDoMes = comMeta.reduce((s, c) => s + (c.meta_mensal ?? 0), 0)
  const feitoNoMes = comMeta.reduce((s, c) => s + Math.min(Math.max(0, resumoDaCaixinha(c).noMes), c.meta_mensal ?? 0), 0)
  const aQuitar = caixinhas.filter((c) => c.tipo === 'quitar').reduce((s, c) => s + resumoDaCaixinha(c).restante, 0)
  const [todaAtencao, setTodaAtencao] = useState(false)
  // Modelo de tela inicial escolhido em Configurações (guardado neste aparelho).
  const [modelo] = useState(lerTelaInicial)
  const [backup, setBackup] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [codigo, setCodigo] = useState(casa.codigo_convite)
  const [erroCodigo, setErroCodigo] = useState('')
  const [outroCodigo, setOutroCodigo] = useState('')
  const [erroOutra, setErroOutra] = useState('')
  // Só quem está sozinho numa casa ainda vazia pode trocá-la por outra.
  const podeTrocarDeCasa = membros.length === 1 && dados.lancamentos.length === 0

  async function entrarEmOutra() {
    setErroOutra('')
    const meuNome = membros.find((m) => m.user_id === meuId)?.nome ?? 'Eu'
    const { error } = await supabase.rpc('entrar_na_casa', { p_codigo: outroCodigo, p_meu_nome: meuNome })
    if (error) return setErroOutra(mensagemDeErro(error))
    await apagarCopias()
    window.location.reload()
  }
  const eu = membros.find((m) => m.user_id === meuId)

  const resultado = resultadoDoMes(dados.lancamentos, mes)
  const entradas = resumoDoMes(dados.lancamentos, 'entrada', mes)
  const saidas = resumoDoMes(dados.lancamentos, 'saida', mes)
  const sobraPrevista = Math.round((entradas.total - saidas.total) * 100) / 100
  const atencao = precisaDeAtencao(dados.lancamentos)
  const LIMITE_ATENCAO = 3
  const aReceber = atencao.filter((a) => a.tipo === 'entrada')
  const aPagar = atencao.filter((a) => a.tipo === 'saida')

  /** Um dos dois quadros de atenção: os três mais antigos, com a opção de ver todos. */
  function quadroDeAtencao(itens: Atencao[], tipo: Tipo) {
    const visiveis = todaAtencao ? itens : itens.slice(0, LIMITE_ATENCAO)
    const total = Math.round(itens.reduce((s, a) => s + a.valor, 0) * 100) / 100
    return (
      <div className={tipo === 'entrada' ? 'atencao-quadro atencao-receber' : 'atencao-quadro atencao-pagar'}>
        <div className="atencao-cabeca">
          <span className="titulo-secao">{tipo === 'entrada' ? 'A receber' : 'A pagar'}</span>
          {itens.length > 0 && <strong className={tipo === 'entrada' ? 'cor-entrada' : 'cor-saida'}>{reais(total)}</strong>}
        </div>
        {itens.length === 0 && (
          <p className="suave">
            {tipo === 'entrada' ? 'Nada a receber' : 'Nada a pagar'} vencido ou vencendo nos próximos 7 dias.
          </p>
        )}
        <ul className="itens">
          {visiveis.map((a) => (
            <li key={a.id}>
              <button className="item compacto" onClick={() => aoAbrirLancamento(a.id)}>
                <span className="item-texto">
                  <strong>{a.titulo}</strong>
                  <span className={a.dias < 0 ? 'res-vencido' : 'res-prazo'}>
                    {a.dias < 0
                      ? `venceu há ${-a.dias} ${a.dias === -1 ? 'dia' : 'dias'}`
                      : a.dias === 0
                        ? 'vence hoje'
                        : `vence em ${a.dias} ${a.dias === 1 ? 'dia' : 'dias'}`}
                  </span>
                </span>
                <span className="item-valor">
                  <strong className={a.tipo === 'entrada' ? 'cor-entrada' : 'cor-saida'}>{reais(a.valor)}</strong>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {itens.length > LIMITE_ATENCAO && (
          <button className="botao-texto" onClick={() => setTodaAtencao(!todaAtencao)}>
            {todaAtencao ? 'Ver menos' : `Ver todos (${itens.length})`}
          </button>
        )}
      </div>
    )
  }
  const saldo = saldoEsperado(dados)
  const paraModelo: DadosDoModelo = {
    lancamentos: dados.lancamentos,
    entradas,
    saidas,
    sobraPrevista,
    resultado,
    atencao,
    aoAbrirLista,
    aoAbrirLancamento,
    aoAbrirAtrasados: props.aoAbrirAtrasados,
    aoMudar: props.aoMudar,
  }

  async function copiarCodigo() {
    try {
      await navigator.clipboard.writeText(codigo)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {
      // Sem permissão de área de transferência: o código já está visível na tela.
    }
  }

  async function trocarCodigo() {
    const { data, error } = await supabase.rpc('novo_codigo_convite')
    if (error) setErroCodigo(mensagemDeErro(error))
    else {
      setErroCodigo('')
      setCodigo(data as string)
    }
  }

  return (
    <main className="tela com-barra larga">
      <header className="topo">
        <div>
          <p className="suave">Olá, {eu?.nome ?? 'você'}</p>
          <h1>{casa.nome}</h1>
        </div>
        <div className="topo-acoes">
          <button className="botao-icone" aria-label="Configurações" title="Configurações" onClick={aoAbrirConfiguracoes}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3.2" />
              <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.04 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.04H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.04-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.04 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1.04H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1Z" />
            </svg>
          </button>
          <button className="botao-texto" onClick={async () => {
              // Sair também desliga os avisos deste aparelho, para a casa não continuar aparecendo nele.
              await desligarAvisos().catch(() => {})
              await apagarCopias()
              await supabase.auth.signOut()
            }}>
            Sair
          </button>
        </div>
      </header>
      <ConviteAvisos />

      <div className="coluna">
      <div className="seletor-mes">
        <button aria-label="Mês anterior" onClick={() => aoMudarMes(mudarMes(mes, -1))}>
          ‹
        </button>
        <div>
          <strong>{nomeDoMes(mes)}</strong>
          {mes !== mesAtual() && (
            <button className="botao-texto" onClick={() => aoMudarMes(mesAtual())}>
              Voltar para o mês atual
            </button>
          )}
        </div>
        <button aria-label="Próximo mês" onClick={() => aoMudarMes(mudarMes(mes, 1))}>
          ›
        </button>
      </div>

      {modelo === 'b' && <ModeloB {...paraModelo} />}
      {modelo === 'c' && <ModeloC {...paraModelo} />}
      {modelo === 'd' && (
        <ModeloD
          {...paraModelo}
          caixinhas={caixinhas.length === 0 ? 'criar' : caixinhas.some((c) => c.tipo === 'guardar') ? `guardado ${reais(guardado)}` : `falta ${reais(aQuitar)}`}
          saldo={saldo ? reais(saldo.esperado) : 'informar'}
          aoAbrirCaixinhas={aoAbrirCaixinhas}
          aoAbrirSaldo={aoAbrirSaldo}
          aoAbrirPendentes={aoAbrirPendentes}
        />
      )}
      {modelo === 'a' && (
      <>
      <section className="res-sobra">
        <span className="res-rotulo">Sobra prevista do mês</span>
        <strong className={sobraPrevista < 0 ? 'negativo' : ''}>{reais(sobraPrevista)}</strong>
        <span className="suave">
          Até agora: entrou {reais(resultado.entrou)}, saiu {reais(resultado.saiu)}, {resultado.saldo < 0 ? 'faltam' : 'sobram'}{' '}
          {reais(Math.abs(resultado.saldo))}
        </span>
      </section>

      <Resumo titulo="Entradas" tipo="entrada" r={entradas} aoAbrir={() => aoAbrirLista('entrada')} />
      <Resumo titulo="Saídas" tipo="saida" r={saidas} aoAbrir={() => aoAbrirLista('saida')} />
      </>
      )}
      {modelo !== 'd' && (
      <button className="cx-destaque" onClick={aoAbrirCaixinhas}>
        <span className="cx-destaque-texto">
          <strong className="cx-destaque-titulo">Caixinhas e metas ›</strong>
          {caixinhas.length === 0 ? (
            <span>Guarde dinheiro todo mês ou vá quitando a casa. Toque para criar a primeira.</span>
          ) : (
            <>
              {caixinhas.some((c) => c.tipo === 'guardar') && (
                <span>
                  Guardado <strong>{reais(guardado)}</strong>
                </span>
              )}
              {caixinhas.some((c) => c.tipo === 'quitar') && (
                <span>
                  Falta quitar <strong>{reais(aQuitar)}</strong>
                </span>
              )}
              {metaDoMes > 0 && (
                <span className="cx-destaque-mes">
                  {feitoNoMes >= metaDoMes
                    ? 'Metas do mês batidas'
                    : `Meta do mês: faltam ${reais(metaDoMes - feitoNoMes)}`}
                </span>
              )}
            </>
          )}
        </span>
        {metaDoMes > 0 ? (
          <Anel parte={feitoNoMes} todo={metaDoMes} tamanho={84} rotulo="Metas do mês" />
        ) : (
          <svg className="cx-icone" viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="5" />
            <circle cx="12" cy="12" r="1.2" fill="currentColor" />
          </svg>
        )}
      </button>
      )}
      </div>

      <div className="coluna">
      {modelo === 'a' && (
      <section className="res-atencao">
        <h2 className="titulo-secao">Precisa de atenção</h2>
        <Deslizar nomes={[`A receber (${aReceber.length})`, `A pagar (${aPagar.length})`]} extra={quadroDeAtencao(aPagar, 'saida')}>
          {quadroDeAtencao(aReceber, 'entrada')}
        </Deslizar>
      </section>
      )}

      {modelo !== 'd' && (
      <>
      <button className="botao secundario" onClick={() => aoAbrirPendentes('entrada')}>
        Quem me deve, por pessoa ›
      </button>
      <button className="botao secundario" onClick={() => aoAbrirPendentes('saida')}>
        A quem eu devo, por pessoa ›
      </button>

      <button className="cartao saldo-cartao" onClick={aoAbrirSaldo}>
        <span className="titulo-secao">Saldo em conta</span>
        {saldo ? (
          <>
            <strong className="saldo-valor">{reais(saldo.esperado)}</strong>
            <span className="suave">
              Esperado hoje, a partir de {reais(saldo.base.valor)} informado em {dataBR(saldo.base.data)}.
            </span>
          </>
        ) : (
          <span className="suave">Toque para informar quanto há na conta hoje. O app passa a acompanhar o saldo.</span>
        )}
      </button>
      </>
      )}

      <details className="cartao">
        <summary>Casa e convite</summary>
        <ul className="lista">
          {membros.map((m) => (
            <li key={m.user_id}>
              {m.nome}
              {m.user_id === meuId && <span className="etiqueta">você</span>}
            </li>
          ))}
        </ul>
        <p className="suave">
          Para convidar alguém: a pessoa abre o aplicativo, cria a conta dela com e-mail e senha e, na tela seguinte, toca em "Tenho um convite" e digita este código.
        </p>
        <button className="codigo-convite" onClick={copiarCodigo}>
          {codigo}
        </button>
        <p className="suave">{copiado ? 'Código copiado.' : 'Toque no código para copiar.'}</p>
        <p className="suave">
          Quem tem este código entra na casa e vê tudo. Depois que a pessoa entrar, gere um código novo para o antigo
          parar de funcionar.
        </p>
        {erroCodigo && <p className="erro">{erroCodigo}</p>}
        <BotaoConfirmar
          rotulo="Gerar novo código"
          classe="botao secundario"
          pergunta="Gerar um novo código? O código atual deixa de funcionar. Quem já entrou na casa continua dentro."
          confirmar="Sim, gerar"
          aoConfirmar={trocarCodigo}
        />
      </details>

      {podeTrocarDeCasa && (
      <details className="cartao" open>
        <summary>Entrar em outra casa</summary>
        <p className="suave">
          Use isto se você criou esta casa por engano e na verdade recebeu um convite. Só funciona enquanto esta casa
          não tiver lançamentos nem outras pessoas; ela é apagada e você passa para a casa do convite.
        </p>
        <label>
          Código de convite
          <input
            className="codigo"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={8}
            value={outroCodigo}
            onChange={(e) => setOutroCodigo(e.target.value.toUpperCase())}
          />
        </label>
        {erroOutra && <p className="erro">{erroOutra}</p>}
        <button className="botao secundario" disabled={outroCodigo.trim().length < 8} onClick={entrarEmOutra}>
          Entrar na casa do convite
        </button>
      </details>
      )}

      <details className="cartao">
        <summary>Backup dos dados</summary>
        <p className="copia-local">
          {copiaLocal
            ? `Cópia automática neste aparelho: atualizada em ${copiaLocal}.`
            : 'Cópia automática neste aparelho: ainda não foi possível gravar.'}
        </p>
        <p className="suave">
          Os dados ficam na nuvem e, a cada alteração, uma cópia é regravada em cada aparelho que usa o app. O botão
          abaixo baixa um arquivo com tudo, para guardar fora do app (pasta do computador, pen drive, OneDrive). Com
          ele dá para restaurar os dados se algo acontecer com a nuvem.
        </p>
        <button
          className="botao"
          onClick={() => setBackup(`Cópia baixada: ${dados.lancamentos.length} lançamentos, ${Math.max(1, Math.round(baixarBackup(casa, membros, dados) / 1024))} KB.`)}
        >
          Baixar cópia completa
        </button>
        <button className="botao secundario" onClick={() => baixarPlanilha(dados)}>
          Baixar planilha para o Excel
        </button>
        {backup && <p className="suave">{backup}</p>}
      </details>
      </div>
    </main>
  )
}

function Resumo(props: {
  titulo: string
  tipo: Tipo
  r: { total: number; feito: number; vencido: number; noPrazo: number; quantidade: number }
  aoAbrir: () => void
}) {
  const { titulo, tipo, r, aoAbrir } = props
  const entrada = tipo === 'entrada'
  const parte = (v: number) => `${r.total > 0 ? (v / r.total) * 100 : 0}%`
  return (
    <button className="res-cartao" onClick={aoAbrir}>
      <span className="res-linha">
        <strong className={entrada ? 'cor-entrada' : 'cor-saida'}>{titulo} ›</strong>
        <strong>{reais(r.total)}</strong>
      </span>
      <span className="res-barra" aria-hidden="true">
        <span className="feito" style={{ width: parte(r.feito) }} />
        <span className="vencido" style={{ width: parte(r.vencido) }} />
        <span className="prazo" style={{ width: parte(r.noPrazo) }} />
      </span>
      <span className="res-partes" style={{ '--n': Math.max(...[r.feito, r.vencido, r.noPrazo].map((v) => reais(v).length)) } as CSSProperties}>
        <span className="feito">
          {entrada ? 'recebido' : 'pago'}
          <strong>{reais(r.feito)}</strong>
        </span>
        <span className="vencido">
          vencido
          <strong>{reais(r.vencido)}</strong>
        </span>
        <span className="prazo">
          {entrada ? 'a receber' : 'a pagar'}
          <strong>{reais(r.noPrazo)}</strong>
        </span>
      </span>
    </button>
  )
}
