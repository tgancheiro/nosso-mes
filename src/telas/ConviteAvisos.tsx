import { useEffect, useState } from 'react'
import { aparelho, estadoDosAvisos, instalado, jaPerguntouSobreAvisos, ligarAvisos, marcarPerguntaSobreAvisos } from '../avisos'
import { ComoLiberar } from './Configuracoes'
import { Popup } from './Popup'
import SeletorHorario from './SeletorHorario'

type Passo = 'convite' | 'instalar' | 'bloqueado' | 'pronto'

/**
 * Convite para ligar as notificações, mostrado uma única vez no primeiro acesso deste aparelho.
 * Quem não ligar agora pode ligar depois em Configurações.
 */
export default function ConviteAvisos() {
  const [passo, setPasso] = useState<Passo | null>(null)
  const [horario, setHorario] = useState('18:00')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (jaPerguntouSobreAvisos()) return
    // Só em desenvolvimento: "#convite" na barra de endereço mostra o convite para conferir o visual.
    if (import.meta.env.DEV && location.hash === '#convite') return setPasso('convite')
    estadoDosAvisos()
      .then((e) => {
        if (e.situacao === 'ligado') marcarPerguntaSobreAvisos()
        else if (e.situacao === 'desligado') setPasso('convite')
        else if (e.situacao === 'bloqueado') setPasso('bloqueado')
        else if (aparelho() === 'iphone' && !instalado()) setPasso('instalar')
      })
      .catch(() => {})
  }, [])

  if (passo === null) return null

  function fechar() {
    marcarPerguntaSobreAvisos()
    setPasso(null)
  }

  async function ligar() {
    setErro('')
    setOcupado(true)
    try {
      await ligarAvisos(horario)
      setPasso('pronto')
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      if (m === 'bloqueado') setPasso('bloqueado')
      else setErro(m)
    } finally {
      setOcupado(false)
    }
  }

  const depois = (
    <p className="suave">
      Se preferir, ative depois em <strong>Configurações</strong>: é a engrenagem ao lado do botão Sair, na tela inicial.
    </p>
  )

  return (
    <Popup titulo="Receber notificações" classe="convite-avisos" aoFechar={ocupado ? undefined : fechar}>
      {passo === 'convite' && (
        <>
          <h2>Quer ser avisado das contas que vencem?</h2>
          <p>Todo dia, no horário que você escolher, o celular mostra o que vence no dia seguinte.</p>
          <div className="grupo">
            <span className="rotulo">Horário do aviso</span>
            <SeletorHorario valor={horario} desabilitado={ocupado} aoMudar={setHorario} />
          </div>
          <p className="suave">Ao tocar em Ativar, o aparelho vai pedir a sua permissão. Toque em <strong>Permitir</strong>.</p>
          {erro && <p className="erro">{erro}</p>}
          <button type="button" className="botao" disabled={ocupado} onClick={ligar}>
            {ocupado ? 'Ativando…' : 'Ativar notificações'}
          </button>
          <button type="button" className="botao secundario" disabled={ocupado} onClick={fechar}>
            Agora não
          </button>
          {depois}
        </>
      )}
      {passo === 'instalar' && (
        <>
          <h2>Quer ser avisado das contas que vencem?</h2>
          <ComoLiberar situacao="sem-suporte" />
          <button type="button" className="botao" onClick={fechar}>
            Entendi
          </button>
        </>
      )}
      {passo === 'bloqueado' && (
        <>
          <h2>Falta liberar as notificações</h2>
          <ComoLiberar situacao="bloqueado" />
          <button type="button" className="botao" onClick={fechar}>
            Entendi
          </button>
          {depois}
        </>
      )}
      {passo === 'pronto' && (
        <>
          <h2>Notificações ativadas</h2>
          <p>Você vai receber o aviso todo dia às {horario}, sempre que houver conta vencendo no dia seguinte.</p>
          <p className="suave">Para mudar o horário, enviar um teste ou desligar, abra Configurações (a engrenagem ao lado do Sair).</p>
          <button type="button" className="botao" onClick={fechar}>
            Fechar
          </button>
        </>
      )}
    </Popup>
  )
}
