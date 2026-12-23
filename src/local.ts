import type { Dados } from './dados'

/** Cópia dos dados guardada no próprio aparelho (IndexedDB), atualizada a cada carregamento. */
export type Copia = { dados: Dados; salvoEm: string }

const BANCO = 'nosso-mes'
const LOJA = 'copias'

function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    const pedido = indexedDB.open(BANCO, 1)
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA)
    pedido.onsuccess = () => ok(pedido.result)
    pedido.onerror = () => falha(pedido.error)
  })
}

export async function guardarCopia(casaId: string, dados: Dados): Promise<string | null> {
  try {
    const banco = await abrir()
    const salvoEm = new Date().toISOString()
    await new Promise<void>((ok, falha) => {
      const t = banco.transaction(LOJA, 'readwrite')
      t.objectStore(LOJA).put({ dados, salvoEm } satisfies Copia, casaId)
      t.oncomplete = () => ok()
      t.onerror = () => falha(t.error)
    })
    banco.close()
    return salvoEm
  } catch {
    return null // aparelho sem espaço ou navegação privada: o app segue só com a nuvem
  }
}

export async function lerCopia(casaId: string): Promise<Copia | null> {
  try {
    const banco = await abrir()
    const copia = await new Promise<Copia | null>((ok, falha) => {
      const pedido = banco.transaction(LOJA).objectStore(LOJA).get(casaId)
      pedido.onsuccess = () => ok((pedido.result as Copia | undefined) ?? null)
      pedido.onerror = () => falha(pedido.error)
    })
    banco.close()
    return copia
  } catch {
    return null
  }
}

export async function apagarCopias(): Promise<void> {
  try {
    const banco = await abrir()
    await new Promise<void>((ok) => {
      const t = banco.transaction(LOJA, 'readwrite')
      t.objectStore(LOJA).clear()
      t.oncomplete = () => ok()
      t.onerror = () => ok()
    })
    banco.close()
  } catch {
    /* nada a apagar */
  }
}
