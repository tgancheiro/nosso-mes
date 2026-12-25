import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * Duas telas lado a lado que a pessoa arrasta com o dedo: a principal e a `extra`.
 * Sem `extra`, mostra só a principal, sem nada para arrastar.
 */
export default function Deslizar({ children, extra, nomes }: { children: ReactNode; extra: ReactNode; nomes: [string, string] }) {
  const trilho = useRef<HTMLDivElement>(null)
  const [pagina, setPagina] = useState(0)
  const assentar = useRef<number | undefined>(undefined)
  const [altura, setAltura] = useState<number | undefined>(undefined)

  // A altura acompanha a tela que está à mostra, para não sobrar espaço vazio embaixo da menor.
  useEffect(() => {
    const el = trilho.current
    if (!el) return
    const medir = () => setAltura((el.children[pagina] as HTMLElement | undefined)?.offsetHeight)
    medir()
    const observador = new ResizeObserver(medir)
    for (const filho of el.children) observador.observe(filho)
    return () => observador.disconnect()
  }, [pagina, extra])

  if (!extra) return <>{children}</>

  function ir(n: number) {
    const el = trilho.current
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' })
  }

  return (
    <div className="deslizar">
      <div
        className="deslizar-trilho"
        ref={trilho}
        style={{ height: altura }}
        onScroll={(e) => {
          // Só troca de página (e de altura) quando o arrasto assenta, para o resto da tela não pular no meio do gesto.
          const el = e.currentTarget
          window.clearTimeout(assentar.current)
          assentar.current = window.setTimeout(() => {
            const n = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
            setPagina(n)
          }, 90)
        }}
      >
        <div>{children}</div>
        <div>{extra}</div>
      </div>
      <div className="deslizar-pontos">
        {nomes.map((nome, i) => (
          <button key={nome} className={pagina === i ? 'ativo' : ''} aria-pressed={pagina === i} onClick={() => ir(i)}>
            {nome}
          </button>
        ))}
      </div>
    </div>
  )
}
