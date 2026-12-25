import type { ReactNode } from 'react'

/** Desenho de cada categoria nativa, pelo nome em minúsculas. As criadas pela pessoa usam a etiqueta. */
const DESENHOS: Record<string, ReactNode> = {
  'salário': (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  'honorários': (
    <>
      <rect x="3" y="7.5" width="18" height="12" rx="2" />
      <path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3 13h18" />
    </>
  ),
  'outras entradas': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  'mercado': (
    <>
      <path d="M3 4h2.2l2.3 11h10.2l2-8H6.3" />
      <circle cx="9" cy="19" r="1.4" />
      <circle cx="17" cy="19" r="1.4" />
    </>
  ),
  'gasolina': (
    <>
      <rect x="4" y="4" width="9" height="16" rx="1.5" />
      <path d="M4 10h9M13 8.5l3.5 2.5v6a1.6 1.6 0 0 0 3.2 0V9l-3-3" />
    </>
  ),
  'casa': <path d="M3.5 11.5 12 4l8.5 7.5M5.5 10v10h13V10M10 20v-5.5h4V20" />,
  'luz, água e internet': <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3z" />,
  'saúde': <path d="M12 20s-7.5-4.6-7.5-10.2A4.1 4.1 0 0 1 12 7.4a4.1 4.1 0 0 1 7.5 2.4C19.500 15.400 12 20 12 20z" />,
  'educação': <path d="M4.500 5.500a2 2 0 0 1 2-2H19.500v14H6.500a2 2 0 0 0-2 2v-14zM4.500 19.500a2 2 0 0 0 2 2H19.500v-4" />,
  'lazer': <path d="m12 3.500 2.600 5.300 5.900.900-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.300-4.100 5.900-.900z" />,
  'cartão de crédito': (
    <>
      <rect x="3" y="5.500" width="18" height="13" rx="2" />
      <path d="M3 10h18M7 14.500h3" />
    </>
  ),
  'outras saídas': (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h8" />
    </>
  ),
  'caixinhas e metas': (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
}

const ETIQUETA = (
  <>
    <path d="M3.500 12V4.500h7.500l9.500 9.500-7.500 7.500z" />
    <circle cx="8" cy="9" r="1.200" />
  </>
)

export default function IconeCategoria({ nome }: { nome?: string | null }) {
  return (
    <span className="icone-categoria" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {DESENHOS[(nome ?? '').trim().toLowerCase()] ?? ETIQUETA}
      </svg>
    </span>
  )
}
