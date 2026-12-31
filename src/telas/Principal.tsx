import { useCallback, useEffect, useRef, useState } from 'react'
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
import { temRetornoDoDrive } from '../retornoDrive'
import Relatorio from './Relatorio'
import SaldoTela from './SaldoTela'
import Anual from './Anual'
import Voz from './Voz'
import Pendentes from './Pendentes'
import Atrasados from './Atrasados'
import type { Entendido } from '../voz'

type Aba = 'inicio' | 'entradas' | 'saidas' | 'ano'
const ABAS: Aba[] = ['inicio', 'entradas', 'saidas', 'ano']


type Sobreposta =
  | { tela: 'lancar'; tipo: Tipo | null; falado?: Entendido }
  | { tela: 'voz' }
  | { tela: 'pendentes'; tipo: Tipo }
  | { tela: 'atrasados' }
  | { tela: 'detalhe'; id: string }
  | { tela: 'editar'; id: string }
  | { tela: 'relatorio'; chave: string }
  | { tela: 'saldo' }
  | { tela: 'caixinhas' }
  | { tela: 'config' }

type Props = { casa: Casa; membros: Membro[]; meuId: string }

export default function Principal({ casa, membros, meuId }: Props) {
  const [aba, setAba] = useState<Aba>('inicio')
  // No celular as quatro abas ficam lado a lado num trilho que desliza com o dedo, como as páginas de um livro.
  const trilho = useRef<HTMLDivElement | null>(null)
  const assentar = useRef<number | undefined>(undefined)
  const abaAtual = useRef(aba)
  abaAtual.current = aba
  const noCelular = () => window.matchMedia('(max-width: 899px)').matches
  function irPara(destino: Aba) {
    const el = trilho.current
    if (el && noCelular()) {
      const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollTo({ left: ABAS.indexOf(destino) * el.clientWidth, behavior: calmo ? 'auto' : 'smooth' })
      if (calmo) setAba(destino)
      return
    }
    setAba(destino)
    window.scrollTo(0, 0)
  }
  /** Ao montar o trilho (abrir o app ou voltar de outra tela), ele já aparece na aba certa, sem deslizar. */
  function prenderTrilho(el: HTMLDivElement | null) {
    if (el && el !== trilho.current && noCelular()) {
      // A tela de onde se voltou rolava a janela; as abas não, então a janela volta ao topo.
      window.scrollTo(0, 0)
      el.scrollLeft = ABAS.indexOf(abaAtual.current) * el.clientWidth
    }
    trilho.current = el
  }
  function aoDeslizar(el: HTMLDivElement) {
    if (!noCelular()) return
    // A aba só é trocada quando o deslize assenta, para nada ser redesenhado no meio do movimento.
    window.clearTimeout(assentar.current)
    assentar.current = window.setTimeout(() => {
      const nova = ABAS[Math.round(el.scrollLeft / Math.max(1, el.clientWidth))]
      if (nova && nova !== abaAtual.current) setAba(nova)
    }, 80)
  }
  // Girar o aparelho ou mudar o tamanho da janela: o trilho volta a ficar alinhado na aba atual.
  useEffect(() => {
    const alinhar = () => {
      const el = trilho.current
      if (el && noCelular()) el.scrollLeft = ABAS.indexOf(abaAtual.current) * el.clientWidth
    }
    window.addEventListener('resize', alinhar)
    return () => window.removeEventListener('resize', alinhar)
  }, [])
  // O quadro deslizante (situação/categoria) fica dentro da aba. Quando ele já está na ponta e o dedo
  // continua puxando para fora, o arrasto passa a mover as abas, acompanhando o dedo.
  useEffect(() => {
    type Gesto = { x: number; y: number; inicio: boolean; fim: boolean; travado: boolean | null; base: number; dx: number }
    let g: Gesto | null = null
    const comecar = (e: TouchEvent) => {
      g = null
      const fora = trilho.current
      const alvo = e.target
      if (!fora || !noCelular() || e.touches.length !== 1 || !(alvo instanceof Element)) return
      const dentro = alvo.closest('.abas-trilho .deslizar-trilho')
      if (!dentro) return
      const t = e.touches[0]
      g = {
        x: t.clientX,
        y: t.clientY,
        inicio: dentro.scrollLeft <= 4,
        fim: dentro.scrollLeft >= dentro.scrollWidth - dentro.clientWidth - 4,
        travado: null,
        base: fora.scrollLeft,
        dx: 0,
      }
    }
    // As duas páginas (a atual e a vizinha) andam juntas com o dedo; a rolagem do trilho só é acertada no fim.
    const paginas = (indice: number, dx: number) => {
      const fora = trilho.current
      if (!fora) return []
      return [fora.children[indice], fora.children[indice + (dx < 0 ? 1 : -1)]].filter(Boolean) as HTMLElement[]
    }
    const mover = (e: TouchEvent) => {
      const fora = trilho.current
      if (!g || g.travado === false || !fora) return
      const t = e.touches[0]
      const dx = t.clientX - g.x
      const dy = t.clientY - g.y
      const indice = ABAS.indexOf(abaAtual.current)
      if (g.travado === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        const paraFrente = dx < 0
        g.travado =
          Math.abs(dx) > Math.abs(dy) * 1.2 && (paraFrente ? g.fim && indice < ABAS.length - 1 : g.inicio && indice > 0)
        if (!g.travado) return
        g.base = dx < 0 ? -1 : 1
      }
      if (e.cancelable) e.preventDefault()
      // O dedo não inverte o sentido no meio do gesto: no máximo volta ao ponto de partida.
      g.dx = g.base < 0 ? Math.min(0, dx) : Math.max(0, dx)
      for (const pg of paginas(indice, g.base)) {
        pg.style.transition = 'none'
        pg.style.transform = `translateX(${g.dx}px)`
      }
    }
    const soltar = () => {
      const a = g
      const fora = trilho.current
      g = null
      if (!a || !a.travado || !fora) return
      const indice = ABAS.indexOf(abaAtual.current)
      const troca = Math.abs(a.dx) > 45
      const destino = indice + (a.base < 0 ? 1 : -1)
      const movidas = paginas(indice, a.base)
      const alvo = troca ? (a.base < 0 ? -fora.clientWidth : fora.clientWidth) : 0
      for (const pg of movidas) {
        pg.style.transition = 'transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)'
        pg.style.transform = `translateX(${alvo}px)`
      }
      window.setTimeout(() => {
        for (const pg of movidas) {
          pg.style.transition = ''
          pg.style.transform = ''
        }
        if (troca && ABAS[destino]) {
          fora.scrollLeft = destino * fora.clientWidth
          setAba(ABAS[destino])
        }
      }, 310)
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
  // Quem volta do Google depois de autorizar o backup cai direto em Configurações, onde a ligação é concluída.
  const [pilha, setPilha] = useState<Sobreposta[]>(() => (temRetornoDoDrive() ? [{ tela: 'config' }] : []))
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

  if (topo?.tela === 'atrasados')
    return (
      <Atrasados
        lancamentos={dados.lancamentos}
        aoFechar={voltar}
        aoAbrir={(id) => abrir({ tela: 'detalhe', id })}
        aoMudar={recarregar}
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

  if (topo?.tela === 'config') return <Configuracoes casa={casa} membros={membros} dados={dados} aoMudar={recarregar} aoFechar={voltar} />
  if (topo?.tela === 'caixinhas') return <Caixinhas caixinhas={dados.caixinhas ?? []} categorias={dados.categorias} aoFechar={voltar} aoMudar={recarregar} />

  const abrirDetalhe = (id: string) => abrir({ tela: 'detalhe', id })

  return (
    <div className="abas-arrastar">
      {semNuvem && (
        <p className="faixa-offline">
          Sem conexão com a nuvem. Mostrando a cópia deste aparelho{copiaTexto ? `, de ${copiaTexto}` : ''}. Não lance
          nada até a conexão voltar.
        </p>
      )}
      <div className="abas-trilho" ref={prenderTrilho} onScroll={(e) => aoDeslizar(e.currentTarget)}>
        <div className="aba-pagina" data-ativa={aba === 'inicio'} inert={aba !== 'inicio'}>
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
            aoAbrirAtrasados={() => abrir({ tela: 'atrasados' })}
            copiaLocal={copiaTexto}
          />
        </div>
        <div className="aba-pagina" data-ativa={aba === 'entradas'} inert={aba !== 'entradas'}>
          <Lista tipo="entrada" lancamentos={dados.lancamentos} mes={mes} aoMudarMes={setMes} aoAbrir={abrirDetalhe} aoMudar={recarregar} />
        </div>
        <div className="aba-pagina" data-ativa={aba === 'saidas'} inert={aba !== 'saidas'}>
          <Lista tipo="saida" lancamentos={dados.lancamentos} mes={mes} aoMudarMes={setMes} aoAbrir={abrirDetalhe} aoMudar={recarregar} />
        </div>
        <div className="aba-pagina" data-ativa={aba === 'ano'} inert={aba !== 'ano'}>
          <Anual lancamentos={dados.lancamentos} aoAbrir={abrirDetalhe} />
        </div>
      </div>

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
