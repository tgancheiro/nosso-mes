import type { Bloco } from '../painel'
import { reais } from '../formato'

type Props = { bloco: Bloco; aoFechar: () => void; aoAbrir: (lancamentoId: string) => void }

export default function Relatorio({ bloco, aoFechar, aoAbrir }: Props) {
  return (
    <main className="tela">
      <header className="topo">
        <button className="botao-voltar" onClick={aoFechar}>
          ← Voltar
        </button>
      </header>

      <section className={`bloco bloco-cabeca tom-${bloco.tom}`}>
        <span className="bloco-rotulo">{bloco.descricao}</span>
        <strong>{reais(bloco.total)}</strong>
        <span className="bloco-qtd">
          {bloco.linhas.length === 1 ? '1 item' : `${bloco.linhas.length} itens`}, em ordem de data
        </span>
      </section>

      {bloco.linhas.length === 0 ? (
        <p className="suave">Nada por aqui neste momento.</p>
      ) : (
        <ul className="itens">
          {bloco.linhas.map((l) => (
            <li key={l.chave}>
              <button className="item" onClick={() => aoAbrir(l.lancamentoId)}>
                <span className="item-texto">
                  <strong>{l.titulo}</strong>
                  <span className="suave">{l.sub}</span>
                </span>
                <span className="item-valor">
                  <strong className={`texto-${bloco.tom}`}>{reais(l.valor)}</strong>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
