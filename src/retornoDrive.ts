// Volta do Google depois de autorizar o backup no Drive: o endereço chega com "?code=...&state=...".
// Este arquivo é o primeiro a rodar: guarda os dois valores e limpa o endereço, antes de qualquer outra coisa ler a URL.
const CHAVE = 'nosso-mes:drive-retorno'

export type RetornoDoDrive = { codigo: string; estado: string; erro: string }

try {
  const p = new URLSearchParams(location.search)
  if (p.get('state') && (p.get('code') || p.get('error'))) {
    const retorno: RetornoDoDrive = { codigo: p.get('code') ?? '', estado: p.get('state') ?? '', erro: p.get('error') ?? '' }
    sessionStorage.setItem(CHAVE, JSON.stringify(retorno))
    history.replaceState(null, '', location.pathname)
  }
} catch {
  /* navegador sem sessionStorage: a ligação com o Drive só não conclui */
}

export const temRetornoDoDrive = () => {
  try {
    return sessionStorage.getItem(CHAVE) !== null
  } catch {
    return false
  }
}

/** Lê e apaga: o código do Google só vale uma vez. */
export function pegarRetornoDoDrive(): RetornoDoDrive | null {
  try {
    const t = sessionStorage.getItem(CHAVE)
    sessionStorage.removeItem(CHAVE)
    return t ? (JSON.parse(t) as RetornoDoDrive) : null
  } catch {
    return null
  }
}
