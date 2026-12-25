import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Quadro no meio da tela, por cima de tudo, com o fundo escurecido.
 * Usado nas mensagens de confirmação. Tocar fora ou apertar Esc chama `aoFechar`.
 */
export function Popup({ children, titulo, aoFechar, classe }: { children: ReactNode; titulo: string; aoFechar?: () => void; classe?: string }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') aoFechar?.()
    }
    document.addEventListener('keydown', tecla)
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', tecla)
      document.body.style.overflow = antes
    }
  }, [aoFechar])

  return createPortal(
    <div className="popup-fundo" onClick={(e) => e.target === e.currentTarget && aoFechar?.()}>
      <div className={classe ? `popup ${classe}` : 'popup'} role="alertdialog" aria-modal="true" aria-label={titulo}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

type Pergunta = { texto: string; confirmar: string; responder: (sim: boolean) => void }

let atual: Pergunta | null = null
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

/** Pergunta de sim ou não em pop-up. Substitui a caixa de diálogo do navegador. */
export function perguntar(texto: string, confirmar = 'Sim'): Promise<boolean> {
  return new Promise((resolve) => {
    atual?.responder(false)
    atual = {
      texto,
      confirmar,
      responder: (sim) => {
        atual = null
        avisar()
        resolve(sim)
      },
    }
    avisar()
  })
}

/** Fica montado uma vez na raiz do app e mostra a pergunta feita por `perguntar`. */
export function PopupDePerguntas() {
  const p = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => atual,
  )
  if (!p) return null
  return (
    <Popup titulo={p.texto} aoFechar={() => p.responder(false)}>
      {p.texto.split('\n\n').map((trecho) => (
        <p key={trecho}>{trecho}</p>
      ))}
      <div className="confirmacao-botoes">
        <button type="button" className="botao secundario" onClick={() => p.responder(false)}>
          Cancelar
        </button>
        <button type="button" className="botao fundo-saida" onClick={() => p.responder(true)}>
          {p.confirmar}
        </button>
      </div>
    </Popup>
  )
}
