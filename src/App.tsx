import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, mensagemDeErro, pegarConvite, type Casa, type Membro } from './supabase'
import Login from './telas/Login'
import CriarCasa from './telas/CriarCasa'
import Principal from './telas/Principal'

/** Casa da última abertura, guardada no aparelho: o app abre direto nela e confere com a nuvem em seguida. */
const CHAVE_CASA = 'nosso-mes:casa'
type CasaGuardada = { userId: string; casa: Casa; membros: Membro[] }

function lerCasaGuardada(): CasaGuardada | null {
  try {
    const c = JSON.parse(localStorage.getItem(CHAVE_CASA) ?? 'null')
    return c && c.userId && c.casa?.id && Array.isArray(c.membros) ? c : null
  } catch {
    return null
  }
}

type Estado =
  | { fase: 'carregando' }
  | { fase: 'erro'; mensagem: string }
  | { fase: 'sem-casa'; erroConvite?: string }
  | { fase: 'pronto'; casa: Casa; membros: Membro[] }

export default function App() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [guardada, setGuardada] = useState<CasaGuardada | null>(lerCasaGuardada)
  const [estado, setEstado] = useState<Estado>(() =>
    guardada ? { fase: 'pronto', casa: guardada.casa, membros: guardada.membros } : { fase: 'carregando' },
  )

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => {
      setSessao(s)
      if (!s) {
        // Saiu da conta: a casa guardada não vale mais.
        localStorage.removeItem(CHAVE_CASA)
        setGuardada(null)
        setEstado({ fase: 'carregando' })
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = sessao?.user.id

  const carregarCasa = useCallback(async () => {
    // Com a casa já na tela, a conferência com a nuvem acontece sem voltar para "Carregando".
    setEstado((atual) => (atual.fase === 'pronto' ? atual : { fase: 'carregando' }))
    // Quem veio da tela "Tenho um convite" entra na casa antes de carregar.
    let erroConvite: string | undefined
    const convite = pegarConvite()
    if (convite) {
      const { error } = await supabase.rpc('entrar_na_casa', { p_codigo: convite.codigo, p_meu_nome: convite.nome })
      if (error) erroConvite = mensagemDeErro(error)
    }
    const [{ data: casas, error }, { data: membros, error: erroMembros }] = await Promise.all([
      supabase.from('casas').select('id, nome, codigo_convite'),
      supabase.from('membros').select('user_id, nome').order('entrou_em'),
    ])
    // Sem resposta da nuvem, quem já tem a casa na tela continua nela (o app funciona com a cópia do aparelho).
    const falha = error ?? erroMembros
    if (falha) return setEstado((atual) => (atual.fase === 'pronto' ? atual : { fase: 'erro', mensagem: falha.message }))
    if (!casas || casas.length === 0) {
      localStorage.removeItem(CHAVE_CASA)
      return setEstado({ fase: 'sem-casa', erroConvite })
    }
    const { data: quem } = await supabase.auth.getSession()
    if (quem.session)
      localStorage.setItem(CHAVE_CASA, JSON.stringify({ userId: quem.session.user.id, casa: casas[0], membros: membros ?? [] }))
    setEstado((atual) => {
      // Nada mudou: mantém o mesmo objeto, para a tela não ser refeita.
      if (atual.fase === 'pronto' && JSON.stringify([atual.casa, atual.membros]) === JSON.stringify([casas[0], membros ?? []])) return atual
      return { fase: 'pronto', casa: casas[0], membros: membros ?? [] }
    })
  }, [])

  useEffect(() => {
    if (userId) carregarCasa()
  }, [userId, carregarCasa])

  // Enquanto a sessão é conferida, quem já usou o app neste aparelho entra direto na casa guardada.
  if (sessao === undefined) {
    if (guardada) return <Principal casa={guardada.casa} membros={guardada.membros} meuId={guardada.userId} />
    return <Aguarde />
  }
  if (sessao === null) return <Login />
  if (estado.fase === 'carregando') return <Aguarde />
  if (estado.fase === 'erro')
    return (
      <main className="tela centro">
        <p className="erro">Não foi possível carregar os dados: {estado.mensagem}</p>
        <button className="botao" onClick={carregarCasa}>
          Tentar de novo
        </button>
        <button className="botao secundario" onClick={() => supabase.auth.signOut()}>
          Sair
        </button>
      </main>
    )
  if (estado.fase === 'sem-casa') return <CriarCasa aoConcluir={carregarCasa} erroConvite={estado.erroConvite} />
  return <Principal casa={estado.casa} membros={estado.membros} meuId={sessao.user.id} />
}

function Aguarde() {
  return (
    <main className="tela centro">
      <p className="suave">Carregando…</p>
    </main>
  )
}
