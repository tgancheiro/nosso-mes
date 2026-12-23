import { useCallback, useEffect, useState } from 'react'
import type { Casa, Membro } from '../supabase'
import { carregarDados, dataDeReferencia, falta, type Dados, type Tipo } from '../dados'
import { mesAtual, montarBlocos } from '../painel'
import Inicio from './Inicio'
import Lancar from './Lancar'
import Lista from './Lista'
import Detalhe from './Detalhe'
import Relatorio from './Relatorio'
import SaldoTela from './SaldoTela'
import Anual from './Anual'
import Voz from './Voz'
import type { Entendido } from '../voz'

type Aba = 'inicio' | 'entradas' | 'saidas' | 'ano'
type Sobreposta =
  | { tela: 'lancar'; tipo: Tipo | null; falado?: Entendido }
  | { tela: 'voz' }
  | { tela: 'detalhe'; id: string }
  | { tela: 'editar'; id: string }
  | { tela: 'relatorio'; chave: string }
  | { tela: 'saldo' }

type Props = { casa: Casa; membros: Membro[]; meuId: string }

export default function Principal({ casa, membros, meuId }: Props) {
  const [aba, setAba] = useState<Aba>('inicio')
  // Pilha de telas abertas por cima da aba: "Voltar" retorna para a anterior.
  const [pilha, setPilha] = useState<Sobreposta[]>([])
  const [mes, setMes] = useState(mesAtual())
  const [dados, setDados] = useState<Dados | null>(null)
  const [erro, setErro] = useState('')

  const recarregar = useCallback(async () => {
    try {
      setDados(await carregarDados())
      setErro('')
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    recarregar()
  }, [recarregar])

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

  const abrirDetalhe = (id: string) => abrir({ tela: 'detalhe', id })

  // As listas mostram o ano corrente e tudo o que ainda está em aberto; anos anteriores ficam na aba Ano.
  const anoAtual = mesAtual().slice(0, 4)
  const doAno = dados.lancamentos.filter((l) => falta(l) > 0 || dataDeReferencia(l).startsWith(anoAtual))

  return (
    <>
      {aba === 'inicio' && (
        <Inicio
          casa={casa}
          membros={membros}
          meuId={meuId}
          dados={dados}
          mes={mes}
          aoMudarMes={setMes}
          aoLancar={(tipo) => abrir({ tela: 'lancar', tipo })}
          aoFalar={() => abrir({ tela: 'voz' })}
          aoAbrirBloco={(chave) => abrir({ tela: 'relatorio', chave })}
          aoAbrirSaldo={() => abrir({ tela: 'saldo' })}
        />
      )}
      {aba === 'entradas' && <Lista tipo="entrada" lancamentos={doAno} aoAbrir={abrirDetalhe} />}
      {aba === 'saidas' && <Lista tipo="saida" lancamentos={doAno} aoAbrir={abrirDetalhe} />}
      {aba === 'ano' && <Anual lancamentos={dados.lancamentos} aoAbrir={abrirDetalhe} />}

      <nav className="barra">
        <button className={aba === 'inicio' ? 'ativa' : ''} onClick={() => setAba('inicio')}>
          Início
        </button>
        <button className={aba === 'entradas' ? 'ativa' : ''} onClick={() => setAba('entradas')}>
          Entradas
        </button>
        <button className="mais" aria-label="Novo lançamento" onClick={() => abrir({ tela: 'lancar', tipo: null })}>
          <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button className={aba === 'saidas' ? 'ativa' : ''} onClick={() => setAba('saidas')}>
          Saídas
        </button>
        <button className={aba === 'ano' ? 'ativa' : ''} onClick={() => setAba('ano')}>
          Ano
        </button>
      </nav>
    </>
  )
}
