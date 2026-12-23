import { useState, type FormEvent } from 'react'
import { supabase, mensagemDeErro } from '../supabase'

type Modo = 'entrar' | 'criar'

/** Todo mundo entra com e-mail e senha. O convite é pedido depois, na tela de escolher a casa. */
export default function Login() {
  const [modo, setModo] = useState<Modo>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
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
    if (modo === 'entrar') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
      if (error) setErro(mensagemDeErro(error))
    } else {
      const { data, error } = await supabase.auth.signUp({ email, password: senha })
      if (error) setErro(mensagemDeErro(error))
      else if (!data.session) {
        // O Supabase não avisa quando o e-mail já tem conta: tenta entrar com a senha informada.
        const entrada = await supabase.auth.signInWithPassword({ email, password: senha })
        if (entrada.error) {
          setAviso('Este e-mail já tem conta. Entre com a senha que você criou.')
          setModo('entrar')
        }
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

      <div className="abas">
        <button className={modo === 'entrar' ? 'ativa' : ''} onClick={() => trocar('entrar')}>
          Já tenho conta
        </button>
        <button className={modo === 'criar' ? 'ativa' : ''} onClick={() => trocar('criar')}>
          Criar conta
        </button>
      </div>

      <form className="cartao" onSubmit={enviar}>
        <h2>{modo === 'entrar' ? 'Entrar' : 'Criar conta'}</h2>
        {modo === 'criar' && (
          <p className="suave">
            Crie a sua conta com e-mail e senha. Na tela seguinte você escolhe entre criar uma casa nova ou entrar numa
            casa com o código de convite.
          </p>
        )}
        <label>
          E-mail
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          {modo === 'entrar' ? 'Senha' : 'Crie uma senha (mínimo 6 caracteres)'}
          <input
            type="password"
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </label>
        {erro && <p className="erro">{erro}</p>}
        {aviso && <p className="aviso">{aviso}</p>}
        <button className="botao" disabled={ocupado}>
          {ocupado ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
      </form>
    </main>
  )
}
