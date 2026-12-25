import { useState } from 'react'
import { Popup } from './Popup'

type Props = {
  rotulo: string
  pergunta: string
  /** Texto do botão que confirma, por exemplo "Sim, excluir". */
  confirmar: string
  classe?: string
  /** Classe do botão que confirma. Sem ela, vermelho (ação que apaga). */
  classeConfirmar?: string
  desabilitado?: boolean
  aoConfirmar: () => void
}

/**
 * Botão que pede confirmação num pop-up no meio da tela, sem a caixa de diálogo do navegador
 * (que não aparece em todos os aparelhos).
 */
export default function BotaoConfirmar({ rotulo, pergunta, confirmar, classe, classeConfirmar, desabilitado, aoConfirmar }: Props) {
  const [perguntando, setPerguntando] = useState(false)

  return (
    <>
      <button className={classe ?? 'botao-texto perigo'} disabled={desabilitado} onClick={() => setPerguntando(true)}>
        {rotulo}
      </button>
      {perguntando && (
        <Popup titulo={pergunta} aoFechar={() => setPerguntando(false)}>
          <p>{pergunta}</p>
      <div className="confirmacao-botoes">
        <button className="botao secundario" onClick={() => setPerguntando(false)}>
          Cancelar
        </button>
        <button
          className={classeConfirmar ?? 'botao fundo-saida'}
          disabled={desabilitado}
          onClick={() => {
            setPerguntando(false)
            aoConfirmar()
          }}
        >
          {confirmar}
        </button>
      </div>
        </Popup>
      )}
    </>
  )
}
