import { useState } from 'react'

type Props = {
  rotulo: string
  pergunta: string
  /** Texto do botão que confirma, por exemplo "Sim, excluir". */
  confirmar: string
  classe?: string
  desabilitado?: boolean
  aoConfirmar: () => void
}

/**
 * Botão que pede confirmação na própria tela, sem a caixa de diálogo do navegador
 * (que não aparece em todos os aparelhos).
 */
export default function BotaoConfirmar({ rotulo, pergunta, confirmar, classe, desabilitado, aoConfirmar }: Props) {
  const [perguntando, setPerguntando] = useState(false)

  if (!perguntando)
    return (
      <button className={classe ?? 'botao-texto perigo'} disabled={desabilitado} onClick={() => setPerguntando(true)}>
        {rotulo}
      </button>
    )

  return (
    <div className="confirmacao" role="alertdialog" aria-label={pergunta}>
      <p>{pergunta}</p>
      <div className="confirmacao-botoes">
        <button className="botao secundario" onClick={() => setPerguntando(false)}>
          Cancelar
        </button>
        <button
          className="botao fundo-saida"
          disabled={desabilitado}
          onClick={() => {
            setPerguntando(false)
            aoConfirmar()
          }}
        >
          {confirmar}
        </button>
      </div>
    </div>
  )
}
