import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, mensagemDeErro, pegarConvite, type Casa, type Membro } from './supabase'
import Login from './telas/Login'
import CriarCasa from './telas/CriarCasa'
import Principal from './telas/Principal'

type Estado =
  | { fase: 'carregando' }
  | { fase: 'erro'; mensagem: string }
  | { fase: 'sem-casa'; erroConvite?: string }
  | { fase: 'pronto'; casa: Casa; membros: Membro[] }

export default function App() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evento, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = sessao?.user.id

  const carregarCasa = useCallback(async () => {
    setEstado({ fase: 'carregando' })
    // Quem veio da tela "Tenho um convite" entra na casa antes de carregar.
    let erroConvite: string | undefined
    const convite = pegarConvite()
    if (convite) {
      const { error } = await supabase.rpc('entrar_na_casa', { p_codigo: convite.codigo, p_meu_nome: convite.nome })
      if (error) erroConvite = mensagemDeErro(error)
    }
    const { data: casas, error } = await supabase.from('casas').select('id, nome, codigo_convite')
    if (error) return setEstado({ fase: 'erro', mensagem: error.message })
    if (!casas || casas.length === 0) return setEstado({ fase: 'sem-casa', erroConvite })
    const { data: membros, error: erroMembros } = await supabase
      .from('membros')
      .select('user_id, nome')
      .order('entrou_em')
    if (erroMembros) return setEstado({ fase: 'erro', mensagem: erroMembros.message })
    setEstado({ fase: 'pronto', casa: casas[0], membros: membros ?? [] })
  }, [])

  useEffect(() => {
    if (userId) carregarCasa()
  }, [userId, carregarCasa])

  if (sessao === undefined) return <Aguarde />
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
