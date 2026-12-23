import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Dados } from '../dados'
import { criarReconhecedor, interpretar, type Entendido } from '../voz'

type Props = { dados: Dados; aoFechar: () => void; aoEntender: (e: Entendido) => void }

const ERROS: Record<string, string> = {
  'no-speech': 'Não ouvi nada. Toque no microfone e fale de novo.',
  'audio-capture': 'Não encontrei um microfone neste aparelho.',
  network: 'O reconhecimento de fala precisa de internet e não conseguiu conectar.',
}

export default function Voz({ dados, aoFechar, aoEntender }: Props) {
  const [ouvindo, setOuvindo] = useState(false)
  const [frase, setFrase] = useState('')
  const [erro, setErro] = useState('')
  const [temVoz] = useState(() => criarReconhecedor() !== null)
  const reconhecedor = useRef<ReturnType<typeof criarReconhecedor>>(null)
  const ultima = useRef('')
  const [bloqueado, setBloqueado] = useState(false)
  const [semDitado, setSemDitado] = useState(false)

  useEffect(() => () => reconhecedor.current?.abort(), [])

  function ouvir() {
    if (ouvindo) return reconhecedor.current?.stop()
    setErro('')
    setBloqueado(false)
    // O reconhecimento é ligado direto no toque, sem etapa anterior: o iPhone recusa o microfone
    // se ele for aberto antes por outro caminho ou fora do gesto de tocar.
    const r = criarReconhecedor()
    if (!r) return
    reconhecedor.current = r
    ultima.current = ''
    setSemDitado(false)
    setFrase('')
    r.onresult = (e) => {
      const texto = Array.from(e.results, (parte) => parte[0].transcript).join(' ')
      ultima.current = texto
      setFrase(texto)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setBloqueado(true)
      else if (e.error === 'audio-capture' && /iPhone|iPad|iPod/.test(navigator.userAgent)) setSemDitado(true)
      else if (e.error !== 'aborted') setErro(ERROS[e.error] ?? `Não foi possível ouvir (${e.error}).`)
    }
    r.onend = () => {
      setOuvindo(false)
      // Terminou de falar: já abre o lançamento preenchido para conferir.
      if (ultima.current.trim()) aoEntender(interpretar(ultima.current, dados))
    }
    try {
      r.start()
      setOuvindo(true)
    } catch {
      setErro('Não foi possível ligar o microfone.')
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (frase.trim()) aoEntender(interpretar(frase, dados))
  }

  return (
    <main className="tela centro voz">
      <h1 className="centralizado">Fale o lançamento</h1>
      <p className="suave centralizado">Exemplo: “abastecimento no posto de gasolina, 50 reais”</p>

      {temVoz ? (
        <button
          className={ouvindo ? 'microfone ouvindo' : 'microfone'}
          onClick={ouvir}
          aria-label={ouvindo ? 'Parar de ouvir' : 'Começar a falar'}
        >
          <IconeMicrofone />
        </button>
      ) : (
        <p className="aviso-alerta">
          Este navegador não tem reconhecimento de fala. Use o microfone do teclado do celular para ditar no campo
          abaixo.
        </p>
      )}
      {temVoz && <p className="voz-estado">{ouvindo ? 'Ouvindo… fale agora' : 'Toque no microfone e fale'}</p>}
      {erro && <p className="erro">{erro}</p>}
      {bloqueado && <ComoLiberar aoTentar={ouvir} />}
      {semDitado && (
        <section className="liberar">
          <h2>O iPhone não liberou o microfone para o app</h2>
          <p>Confira estes pontos e toque no microfone de novo:</p>
          <ol>
            <li>
              Em <b>Ajustes → Geral → Teclado</b>, ligue <b>Ativar Ditado</b>.
            </li>
            <li>
              Em <b>Ajustes → Apps → Safari → Microfone</b>, escolha <b>Perguntar</b> ou <b>Permitir</b>.
            </li>
            <li>
              Se você abriu pelo ícone da tela inicial, abra o endereço direto no <b>Safari</b> e teste por lá.
            </li>
          </ol>
          <p>
            Enquanto isso, toque no campo abaixo e use o <b>microfone do teclado</b> para ditar a frase: funciona do
            mesmo jeito.
          </p>
        </section>
      )}

      <form className="formulario" onSubmit={enviar}>
        <label>
          {temVoz ? 'Ou escreva a frase' : 'Frase'}
          <input
            placeholder="Ex.: mercado 230 reais"
            value={frase}
            onChange={(e) => setFrase(e.target.value)}
          />
        </label>
        <button className="botao" disabled={!frase.trim() || ouvindo}>
          Continuar
        </button>
      </form>

      <button className="botao-texto" onClick={aoFechar}>
        Cancelar
      </button>
    </main>
  )
}

export function IconeMicrofone() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
  )
}

/** Passo a passo para liberar o microfone, conforme o aparelho. */
function ComoLiberar({ aoTentar }: { aoTentar: () => void }) {
  const agente = navigator.userAgent
  const iphone = /iPhone|iPad|iPod/.test(agente)
  const android = /Android/.test(agente)
  return (
    <section className="liberar">
      <h2>O microfone está bloqueado para o app</h2>
      <p>O navegador não deixa o app abrir essa configuração sozinho. São três toques:</p>
      {iphone ? (
        <ol>
          <li>
            Toque em <b>aA</b> (ou no ícone de página) ao lado do endereço, na barra do Safari.
          </li>
          <li>
            Toque em <b>Ajustes do site</b> e depois em <b>Microfone</b>.
          </li>
          <li>
            Escolha <b>Permitir</b> e volte para cá.
          </li>
        </ol>
      ) : (
        <ol>
          <li>
            Toque no <IconeAjustes /> que fica <b>à esquerda do endereço</b> do site, lá no topo{android ? '' : ' da janela'}.
          </li>
          <li>
            Toque em <b>{android ? 'Permissões' : 'Microfone'}</b>
            {android ? ' e depois em Microfone.' : ' (ou em Configurações do site).'}
          </li>
          <li>
            Escolha <b>Permitir</b> e volte para cá.
          </li>
        </ol>
      )}
      <button className="botao" onClick={aoTentar}>
        Já liberei, tentar de novo
      </button>
    </section>
  )
}

function IconeAjustes() {
  return (
    <svg className="icone-ajustes" viewBox="0 0 24 24" width="1.3em" height="1.3em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-label="ícone de ajustes do site">
      <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
      <circle cx="16" cy="8" r="2.5" />
      <circle cx="8" cy="16" r="2.5" />
    </svg>
  )
}
