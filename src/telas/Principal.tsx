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
import Relatorio from './Relatorio'
import SaldoTela from './SaldoTela'
import Anual from './Anual'
import Voz from './Voz'
import Pendentes from './Pendentes'
import type { Entendido } from '../voz'

type Aba = 'inicio' | 'entradas' | 'saidas' | 'ano'
const ABAS: Aba[] = ['inicio', 'entradas', 'saidas', 'ano']

/** Onde o dedo encostou, para saber se o gesto foi um arrasto para o lado. */
let toque: { x: number; y: number; quando: number; ponta: 'inicio' | 'fim' | 'meio' | null } | null = null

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
  function irPara(destino: Aba) {
    if (destino === aba) return
    setSentido(ABAS.indexOf(destino) > ABAS.indexOf(aba) ? 'frente' : 'tras')
    window.clearTimeout(fimDoEfeito.current)
    fimDoEfeito.current = window.setTimeout(() => setSentido(null), 500)
    setAba(destino)
    window.scrollTo(0, 0)
  }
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

  // Arrastar o dedo para o lado troca de aba: para a esquerda avança, para a direita volta.
  function aoSoltar(e: React.TouchEvent) {
    const inicio = toque
    toque = null
    if (!inicio) return
    const fim = e.changedTouches[0]
    const dx = fim.clientX - inicio.x
    const dy = fim.clientY - inicio.y
    if (Date.now() - inicio.quando > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return
    // No painel deslizante o arrasto primeiro troca a tela do painel; só na ponta ele troca de aba.
    if (inicio.ponta && inicio.ponta !== (dx < 0 ? 'fim' : 'inicio')) return
    const destino = ABAS[ABAS.indexOf(aba) + (dx < 0 ? 1 : -1)]
    if (destino) irPara(destino)
  }

  return (
    <div
      className="abas-arrastar"
      data-sentido={sentido ?? undefined}
      onTouchStart={(e) => {
        const t = e.touches[0]
        toque = e.touches.length === 1 && !arrastoOcupado(e.target) ? { x: t.clientX, y: t.clientY, quando: Date.now(), ponta: pontaDoPainel(e.target) } : null
      }}
      onTouchEnd={aoSoltar}
      onTouchCancel={() => (toque = null)}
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
