import { useState } from 'react'
import { supabase, mensagemDeErro, type Casa, type Membro } from '../supabase'
import type { Dados, Tipo } from '../dados'
import { mesAtual, montarBlocos, mudarMes, nomeDoMes, resultadoDoMes, saldoEsperado, type Bloco } from '../painel'
import { dataBR, reais } from '../formato'
import BotaoConfirmar from './BotaoConfirmar'
import { IconeMicrofone } from './Voz'
import { baixarBackup, baixarPlanilha } from '../backup'
import { apagarCopias } from '../local'

type Props = {
  casa: Casa
  membros: Membro[]
  meuId: string
  dados: Dados
  mes: string
  aoMudarMes: (mes: string) => void
  aoLancar: (tipo: Tipo) => void
  aoFalar: () => void
  aoAbrirPendentes: (tipo: Tipo) => void
  /** Data e hora da cópia automática guardada neste aparelho. */
  copiaLocal: string | null
  aoAbrirBloco: (chave: string) => void
  aoAbrirSaldo: () => void
}

export default function Inicio(props: Props) {
  const { casa, membros, meuId, dados, mes, aoMudarMes, aoLancar, aoFalar, aoAbrirPendentes, copiaLocal, aoAbrirBloco, aoAbrirSaldo } = props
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
  const aPagar = montarBlocos(dados.lancamentos, 'saida', mes)
  const aReceber = montarBlocos(dados.lancamentos, 'entrada', mes)
  const saldo = saldoEsperado(dados)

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
        <button className="botao-texto" onClick={async () => {
            await apagarCopias()
            await supabase.auth.signOut()
          }}>
          Sair
        </button>
      </header>

      <div className="coluna">
      <div className="dupla">
        <button className="botao-grande entrada" onClick={() => aoLancar('entrada')}>
          <span className="sinal">+</span>
          Entrou dinheiro
        </button>
        <button className="botao-grande saida" onClick={() => aoLancar('saida')}>
          <span className="sinal">−</span>
          Saiu dinheiro
        </button>
      </div>

      <button className="botao-voz" onClick={aoFalar}>
        <IconeMicrofone />
        Falar um lançamento
      </button>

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

      <section className="painel">
        <span className="painel-rotulo">Resultado do mês</span>
        <strong className={resultado.saldo < 0 ? 'painel-total negativo' : 'painel-total'}>
          {reais(resultado.saldo)}
        </strong>
        <div className="painel-duas">
          <div className="painel-feito">
            <span className="painel-rotulo">Entrou</span>
            <strong>{reais(resultado.entrou)}</strong>
          </div>
          <div className="painel-vencido">
            <span className="painel-rotulo">Saiu</span>
            <strong>{reais(resultado.saiu)}</strong>
          </div>
        </div>
      </section>

      </div>
      <div className="coluna">
      <Grupo
        titulo="Contas a pagar"
        blocos={aPagar}
        aoAbrir={aoAbrirBloco}
        rotuloPessoas="A quem eu devo, por pessoa"
        aoAbrirPessoas={() => aoAbrirPendentes('saida')}
      />
      <Grupo
        titulo="A receber"
        blocos={aReceber}
        aoAbrir={aoAbrirBloco}
        rotuloPessoas="Quem me deve, por pessoa"
        aoAbrirPessoas={() => aoAbrirPendentes('entrada')}
      />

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

function Grupo(props: {
  titulo: string
  blocos: Bloco[]
  aoAbrir: (chave: string) => void
  rotuloPessoas: string
  aoAbrirPessoas: () => void
}) {
  const { titulo, blocos, aoAbrir, rotuloPessoas, aoAbrirPessoas } = props
  return (
    <section className="grupo-blocos">
      <h2 className="titulo-secao">{titulo}</h2>
      <div className="blocos">
        {blocos.map((b) => (
          <button key={b.chave} className={`bloco tom-${b.tom}`} onClick={() => aoAbrir(b.chave)}>
            <span className="bloco-rotulo">{b.rotulo}</span>
            <strong>{reais(b.total)}</strong>
            <span className="bloco-qtd">
              {b.linhas.length === 0 ? 'nenhum' : b.linhas.length === 1 ? '1 item' : `${b.linhas.length} itens`} ›
            </span>
          </button>
        ))}
      </div>
      <button className="botao secundario" onClick={aoAbrirPessoas}>
        {rotuloPessoas} ›
      </button>
    </section>
  )
}
