import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { supabase, type Casa, type Membro } from '../supabase'
import { guardarCopia, lerCopia } from '../local'
import { dataBR } from '../formato'
import { carregarDados, renovarMensais, type Dados, type Tipo } from '../dados'
import { mesAtual, montarBlocos } from '../painel'
import Inicio from './Inicio'
import Lancar from './Lancar'
import Lista from './Lista'
import Detalhe from './Detalhe'
import Caixinhas from './Caixinhas'
import Configuracoes from './Configuracoes'
import Relatorio from './Relatorio'
import SaldoTela from './SaldoTela'
import Anual from './Anual'
import Voz from './Voz'
import Pendentes from './Pendentes'
import type { Entendido } from '../voz'

type Aba = 'inicio' | 'entradas' | 'saidas' | 'ano'
const ABAS: Aba[] = ['inicio', 'entradas', 'saidas', 'ano']


/**
 * Se o toque começou no painel deslizante, diz em que ponta ele estava: no começo
 * (primeira tela), no fim (última) ou no meio. Fora do painel, devolve null.
 */
function pontaDoPainel(alvo: EventTarget | null): 'inicio' | 'fim' | 'meio' | null {
  const trilho = alvo instanceof Element ? alvo.closest('.deslizar-trilho') : null
  if (!trilho) return null
  if (trilho.scrollLeft >= trilho.scrollWidth - trilho.clientWidth - 4) return 'fim'
  return trilho.scrollLeft <= 4 ? 'inicio' : 'meio'
}

/** O gesto começou em algo que já usa o arrasto lateral (painel deslizante, campo de texto)? */
function arrastoOcupado(alvo: EventTarget | null): boolean {
  let el = alvo instanceof Element ? alvo : null
  while (el) {
    if (el.matches('input, textarea, select')) return true
    if (el.matches('.deslizar-trilho')) return false
    if (el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
    el = el.parentElement
  }
  return false
}
type Sobreposta =
  | { tela: 'lancar'; tipo: Tipo | null; falado?: Entendido }
  | { tela: 'voz' }
  | { tela: 'pendentes'; tipo: Tipo }
  | { tela: 'detalhe'; id: string }
  | { tela: 'editar'; id: string }
  | { tela: 'relatorio'; chave: string }
  | { tela: 'saldo' }
  | { tela: 'caixinhas' }
  | { tela: 'config' }

type Props = { casa: Casa; membros: Membro[]; meuId: string }

export default function Principal({ casa, membros, meuId }: Props) {
  const [aba, setAba] = useState<Aba>('inicio')
  // De que lado a tela nova entra ao trocar de aba; some logo depois, para não repetir o efeito ao voltar de outra tela.
  const [sentido, setSentido] = useState<'frente' | 'tras' | null>(null)
  const fimDoEfeito = useRef<number | undefined>(undefined)
  function irPara(destino: Aba, desde = 0) {
    if (destino === aba) return
    const frente = ABAS.indexOf(destino) > ABAS.indexOf(aba)
    const velha = document.querySelector<HTMLElement>('.abas-arrastar > main')
    const animar =
      !!velha && window.matchMedia('(max-width: 899px)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.querySelector('.aba-saindo')?.remove()
    if (animar && velha) {
      // A tela que sai é copiada para uma camada fixa e desliza para fora, enquanto a nova entra pelo outro lado.
      const camada = document.createElement('div')
      camada.className = 'aba-saindo'
      const dentro = document.createElement('div')
      dentro.style.cssText = `position:absolute;left:0;right:0;top:${-window.scrollY}px`
      const copia = velha.cloneNode(true) as HTMLElement
      copia.style.transform = ''
      copia.style.transition = ''
      copia.style.animation = 'none'
      dentro.appendChild(copia)
      camada.appendChild(dentro)
      document.body.appendChild(camada)
      const trilhos = velha.querySelectorAll('.deslizar-trilho')
      copia.querySelectorAll('.deslizar-trilho').forEach((t, n) => (t.scrollLeft = trilhos[n]?.scrollLeft ?? 0))
      // Solto no meio do arrasto, a tela só desacelera; pelo botão, ela parte devagar e chega devagar.
      const curva = desde ? 'cubic-bezier(0.25, 0.8, 0.25, 1)' : 'cubic-bezier(0.45, 0, 0.2, 1)'
      const duracao = desde ? 420 : 480
      const raiz = document.documentElement.style
      raiz.setProperty('--aba-de', `calc(${frente ? 100 : -100}vw + ${desde}px)`)
      raiz.setProperty('--aba-curva', curva)
      raiz.setProperty('--aba-tempo', `${duracao}ms`)
      window.clearTimeout(fimDoEfeito.current)
      fimDoEfeito.current = window.setTimeout(() => setSentido(null), duracao + 200)
      // A tela nova é montada já; a que sai só começa a andar depois, para as duas partirem no mesmo instante.
      flushSync(() => {
        setSentido(frente ? 'frente' : 'tras')
        setAba(destino)
      })
      window.scrollTo(0, 0)
      const saida = dentro.animate(
        [
          { transform: `translateX(${desde}px)`, opacity: 1 },
          { transform: `translateX(${frente ? -100 : 100}vw)`, opacity: 0.35 },
        ],
        { duration: duracao, easing: curva, fill: 'forwards' },
      )
      saida.onfinish = saida.oncancel = () => camada.remove()
      // Garantia: se o aparelho pausar a animação, a camada some do mesmo jeito.
      window.setTimeout(() => camada.remove(), duracao + 150)
      return
    }
    setSentido(null)
    setAba(destino)
    window.scrollTo(0, 0)
  }

  // O dedo arrasta a tela para o lado; soltando depois de um trecho, troca de aba (esquerda avança, direita volta).
  const abaAtual = useRef(aba)
  abaAtual.current = aba
  const trocar = useRef(irPara)
  trocar.current = irPara
  useEffect(() => {
    type Gesto = { x: number; y: number; ponta: 'inicio' | 'fim' | 'meio' | null; travado: boolean | null; sinal: number; dx: number }
    let g: Gesto | null = null
    const tela = () => document.querySelector<HTMLElement>('.abas-arrastar > main')
    const vizinha = (sinal: number) => ABAS[ABAS.indexOf(abaAtual.current) + (sinal < 0 ? 1 : -1)]
    const comecar = (e: TouchEvent) => {
      g = null
      const alvo = e.target
      if (e.touches.length !== 1 || !(alvo instanceof Element) || !alvo.closest('.abas-arrastar > main') || arrastoOcupado(alvo)) return
      const t = e.touches[0]
      g = { x: t.clientX, y: t.clientY, ponta: pontaDoPainel(alvo), travado: null, sinal: 0, dx: 0 }
    }
    const mover = (e: TouchEvent) => {
      if (!g || g.travado === false) return
      const t = e.touches[0]
      const dx = t.clientX - g.x
      const dy = t.clientY - g.y
      if (g.travado === null) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
        const sinal = dx < 0 ? -1 : 1
        // No painel deslizante o arrasto primeiro troca a tela do painel; só na ponta ele troca de aba.
        g.travado = Math.abs(dx) > Math.abs(dy) * 1.5 && (!g.ponta || g.ponta === (sinal < 0 ? 'fim' : 'inicio')) && !!vizinha(sinal)
        g.sinal = sinal
        if (!g.travado) return
      }
      g.dx = g.sinal < 0 ? Math.min(0, dx) : Math.max(0, dx)
      if (e.cancelable) e.preventDefault()
      const m = tela()
      if (m) m.style.transform = `translateX(${g.dx}px)`
    }
    const soltar = () => {
      const a = g
      g = null
      if (!a || !a.travado) return
      const destino = vizinha(a.sinal)
      if (destino && Math.abs(a.dx) > 60) return trocar.current(destino, a.dx)
      const m = tela()
      if (!m) return
      m.style.transition = 'transform 0.22s ease-out'
      m.style.transform = ''
      window.setTimeout(() => (m.style.transition = ''), 240)
    }
    document.addEventListener('touchstart', comecar, { passive: true })
    document.addEventListener('touchmove', mover, { passive: false })
    document.addEventListener('touchend', soltar)
    document.addEventListener('touchcancel', soltar)
    return () => {
      document.removeEventListener('touchstart', comecar)
      document.removeEventListener('touchmove', mover)
      document.removeEventListener('touchend', soltar)
      document.removeEventListener('touchcancel', soltar)
    }
  }, [])
  // Pilha de telas abertas por cima da aba: "Voltar" retorna para a anterior.
  const [pilha, setPilha] = useState<Sobreposta[]>([])
  const [mes, setMes] = useState(mesAtual())
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState('')

  // Quando a cópia deste aparelho foi atualizada, e se a nuvem respondeu da última vez.
  const [copiaEm, setCopiaEm] = useState<string | null>(null)
  const [semNuvem, setSemNuvem] = useState(false)

  // Os mensais são esticados uma vez por abertura do aplicativo.
  const renovado = useRef(false)

  const recarregar = useCallback(async () => {
    try {
      let novos = await carregarDados()
      if (!renovado.current) {
        renovado.current = true
        try {
          if ((await renovarMensais(novos.lancamentos)) > 0) novos = await carregarDados()
        } catch {
          // Sem conexão ou sem permissão: tenta de novo na próxima carga.
          renovado.current = false
        }
      }
      setDados(novos)
      setErro('')
      setSemNuvem(false)
      // Toda vez que os dados chegam da nuvem, a cópia local é regravada.
      const salvoEm = await guardarCopia(casa.id, novos)
      if (salvoEm) setCopiaEm(salvoEm)
    } catch (e) {
      setSemNuvem(true)
      setErro(e instanceof Error ? e.message : String(e))
    }
  }, [casa.id])

  useEffect(() => {
    // Abre na hora com a cópia do aparelho e, em paralelo, busca a versão da nuvem.
    let ativo = true
    lerCopia(casa.id).then((copia) => {
      if (!ativo || !copia) return
      setDados((atual) => atual ?? copia.dados)
      setCopiaEm((atual) => atual ?? copia.salvoEm)
    })
    recarregar()
    return () => {
      ativo = false
    }
  }, [casa.id, recarregar])

  // Tempo real: qualquer mudança feita em outro aparelho recarrega os dados aqui.
  const espera = useRef<number | undefined>(undefined)
  useEffect(() => {
    const avisar = () => {
      window.clearTimeout(espera.current)
      espera.current = window.setTimeout(recarregar, 400)
    }
    const canal = supabase.channel(`casa-${casa.id}`)
    for (const tabela of ['lancamentos', 'pagamentos', 'pessoas', 'categorias', 'saldos', 'caixinhas', 'aportes'])
      canal.on('postgres_changes', { event: '*', schema: 'public', table: tabela }, avisar)
    canal.subscribe()
    // Reforço: ao voltar para o app ou recuperar a internet, confere a nuvem de novo.
    const aoVoltar = () => document.visibilityState === 'visible' && avisar()
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('online', avisar)
    return () => {
      window.clearTimeout(espera.current)
      supabase.removeChannel(canal)
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('online', avisar)
    }
  }, [casa.id, recarregar])

  const copiaTexto = copiaEm
    ? `${dataBR(copiaEm.slice(0, 10))} às ${new Date(copiaEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : null

  const abrir = (s: Sobreposta) => setPilha((p) => [...p, s])
  const voltar = () => setPilha((p) => p.slice(0, -1))

  if (!dados)
    return (
      <main className="tela centro">
        {erro ? (
          <>
            <p className="erro">Não foi possível carregar os lançamentos: {erro}</p>
            <button className="botao" onClick={recarregar}>
              Tentar de novo
            </button>
          </>
        ) : (
          <p className="suave">Carregando…</p>
        )}
      </main>
    )

  const topo = pilha[pilha.length - 1]

  if (topo?.tela === 'lancar')
    return (
      <Lancar
        key={topo.falado ? `voz-${topo.falado.frase}` : 'lancar'}
        tipoInicial={topo.tipo}
        falado={topo.falado}
        aoFalar={() => abrir({ tela: 'voz' })}
        dados={dados}
        aoFechar={voltar}
        aoSalvar={async (tipo) => {
          await recarregar()
          setPilha([])
          setAba(tipo === 'entrada' ? 'entradas' : 'saidas')
        }}
      />
    )

  if (topo?.tela === 'editar') {
    const lancamento = dados.lancamentos.find((l) => l.id === topo.id)
    if (lancamento)
      return (
        <Lancar
          key={`editar-${lancamento.id}`}
          tipoInicial={lancamento.tipo}
          editar={lancamento}
          dados={dados}
          aoFechar={voltar}
          aoSalvar={async () => {
            await recarregar()
            voltar()
          }}
        />
      )
  }

  if (topo?.tela === 'detalhe') {
    const lancamento = dados.lancamentos.find((l) => l.id === topo.id)
    if (lancamento)
      return (
        <Detalhe
          key={lancamento.id}
          lancamento={lancamento}
          aoFechar={voltar}
          aoEditar={() => abrir({ tela: 'editar', id: lancamento.id })}
          aoMudar={recarregar}
          aoExcluir={async () => {
            await recarregar()
            voltar()
          }}
        />
      )
  }

  if (topo?.tela === 'relatorio') {
    const tipo: Tipo = topo.chave.startsWith('entrada') ? 'entrada' : 'saida'
    const bloco = montarBlocos(dados.lancamentos, tipo, mes).find((b) => b.chave === topo.chave)
    if (bloco)
      return <Relatorio bloco={bloco} aoFechar={voltar} aoAbrir={(id) => abrir({ tela: 'detalhe', id })} />
  }

  if (topo?.tela === 'voz')
    return (
      <Voz
        dados={dados}
        aoFechar={voltar}
        aoEntender={(falado) => setPilha((p) => [...p.slice(0, -1), { tela: 'lancar', tipo: falado.tipo, falado }])}
      />
    )

  if (topo?.tela === 'pendentes')
    return (
      <Pendentes
        tipo={topo.tipo}
        lancamentos={dados.lancamentos}
        aoFechar={voltar}
        aoAbrir={(id) => abrir({ tela: 'detalhe', id })}
      />
    )

  if (topo?.tela === 'saldo')
    return (
      <SaldoTela
        dados={dados}
        aoFechar={voltar}
        aoSalvar={async () => {
          await recarregar()
          voltar()
        }}
      />
    )

  if (topo?.tela === 'config') return <Configuracoes aoFechar={voltar} />
  if (topo?.tela === 'caixinhas') return <Caixinhas caixinhas={dados.caixinhas ?? []} categorias={dados.categorias} aoFechar={voltar} aoMudar={recarregar} />

  const abrirDetalhe = (id: string) => abrir({ tela: 'detalhe', id })

  return (
    <div
      className="abas-arrastar"
      data-sentido={sentido ?? undefined}
    >
      {semNuvem && (
        <p className="faixa-offline">
          Sem conexão com a nuvem. Mostrando a cópia deste aparelho{copiaTexto ? `, de ${copiaTexto}` : ''}. Não lance
          nada até a conexão voltar.
        </p>
      )}
      {aba === 'inicio' && (
        <Inicio
          casa={casa}
          membros={membros}
          meuId={meuId}
          dados={dados}
          mes={mes}
          aoMudarMes={setMes}
          aoAbrirLista={(tipo) => irPara(tipo === 'entrada' ? 'entradas' : 'saidas')}
          aoAbrirLancamento={abrirDetalhe}
          aoAbrirSaldo={() => abrir({ tela: 'saldo' })}
          aoAbrirCaixinhas={() => abrir({ tela: 'caixinhas' })}
          aoAbrirConfiguracoes={() => abrir({ tela: 'config' })}
          aoMudar={recarregar}
          aoAbrirPendentes={(tipo) => abrir({ tela: 'pendentes', tipo })}
          copiaLocal={copiaTexto}
        />
      )}
      {aba === 'entradas' && <Lista tipo="entrada" lancamentos={dados.lancamentos} mes={mes} aoMudarMes={setMes} aoAbrir={abrirDetalhe} aoMudar={recarregar} />}
      {aba === 'saidas' && <Lista tipo="saida" lancamentos={dados.lancamentos} mes={mes} aoMudarMes={setMes} aoAbrir={abrirDetalhe} aoMudar={recarregar} />}
      {aba === 'ano' && <Anual lancamentos={dados.lancamentos} aoAbrir={abrirDetalhe} />}

      <nav className="barra">
        <button className={aba === 'inicio' ? 'ativa' : ''} onClick={() => irPara('inicio')}>
          Início
        </button>
        <button className={aba === 'entradas' ? 'ativa' : ''} onClick={() => irPara('entradas')}>
          Entradas
        </button>
        <button className="mais" aria-label="Novo lançamento" onClick={() => abrir({ tela: 'lancar', tipo: null })}>
          <span className="mais-circulo">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
          <span className="mais-rotulo">Lançar</span>
        </button>
        <button className={aba === 'saidas' ? 'ativa' : ''} onClick={() => irPara('saidas')}>
          Saídas
        </button>
        <button className={aba === 'ano' ? 'ativa' : ''} onClick={() => irPara('ano')}>
          Ano
        </button>
      </nav>
    </div>
  )
}
