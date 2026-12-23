import { useState, type FormEvent } from 'react'
import { supabase, mensagemDeErro, guardarConvite, pegarConvite } from '../supabase'

type Modo = 'entrar' | 'criar' | 'convite'

export default function Login() {
  const [modo, setModo] = useState<Modo>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [codigo, setCodigo] = useState('')
  const [nome, setNome] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  function trocar(novo: Modo) {
    setModo(novo)
    setErro('')
    setAviso('')
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setAviso('')
    setOcupado(true)
    if (modo === 'convite') {
      // Cria a conta e já entra na casa: o App usa o código guardado assim que a sessão começa.
      guardarConvite(codigo, nome)
      const { data, error } = await supabase.auth.signUp({ email, password: senha })
      if (error || !data.session) {
        pegarConvite() // descarta: sem sessão, o convite não pode ficar guardado
        setErro(error ? mensagemDeErro(error) : 'Não foi possível entrar agora. Tente de novo em instantes.')
      }
    } else if (modo === 'entrar') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
      if (error) setErro(mensagemDeErro(error))
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password: senha })
      if (error) setErro(mensagemDeErro(error))
      else if (!data.session) {
        setAviso('Conta criada. Abra o link de confirmação que enviamos para o seu e-mail e depois entre aqui.')
        setModo('entrar')
      }
    }
    setOcupado(false)
  }

  return (
    <main className="tela centro">
      <header className="marca">
        <h1>Nosso Mês</h1>
        <p>O dinheiro da casa organizado, sem complicação.</p>
      </header>

      <form className="cartao" onSubmit={enviar}>
        {modo === 'convite' ? (
          <>
            <h2>Entrar com convite</h2>
            <p className="suave">
              Digite o código que a outra pessoa da casa vê no aplicativo dela e crie o seu e-mail e senha de acesso.
            </p>
            <label>
              Código de convite
              <input
                required
                className="codigo"
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={8}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
              />
            </label>
            <label>
              Seu nome
              <input required autoComplete="given-name" value={nome} onChange={(e) => setNome(e.target.value)} />
            </label>
            <label>
              Seu e-mail
              <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>
              Crie uma senha (mínimo 6 caracteres)
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            <h2>{modo === 'entrar' ? 'Entrar' : 'Criar conta'}</h2>
            <label>
              E-mail
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Senha
              <input
                type="password"
                autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
                required
                minLength={6}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </label>
          </>
        )}
        {erro && <p className="erro">{erro}</p>}
        {aviso && <p className="aviso">{aviso}</p>}
        <button className="botao" disabled={ocupado}>
          {ocupado ? 'Aguarde…' : modo === 'convite' ? 'Entrar na casa' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
      </form>

      {modo !== 'convite' && (
        <button className="botao secundario" onClick={() => trocar('convite')}>
          Tenho um convite
        </button>
      )}
      {modo === 'convite' ? (
        <button className="botao-texto" onClick={() => trocar('entrar')}>
          Voltar para o login com e-mail
        </button>
      ) : (
        <button className="botao-texto" onClick={() => trocar(modo === 'entrar' ? 'criar' : 'entrar')}>
          {modo === 'entrar' ? 'Ainda não tenho conta' : 'Já tenho conta'}
        </button>
      )}
    </main>
  )
}
