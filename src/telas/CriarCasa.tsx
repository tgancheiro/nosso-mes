import { useState, type FormEvent } from 'react'
import { supabase, mensagemDeErro } from '../supabase'

type Props = { aoConcluir: () => void; erroConvite?: string }

export default function CriarCasa({ aoConcluir, erroConvite }: Props) {
  const [modo, setModo] = useState<'escolher' | 'criar' | 'entrar'>(erroConvite ? 'entrar' : 'escolher')
  const [meuNome, setMeuNome] = useState('')
  const [nomeCasa, setNomeCasa] = useState('Nossa casa')
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState(erroConvite ?? '')

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setOcupado(true)
    const { error } =
      modo === 'criar'
        ? await supabase.rpc('criar_casa', { p_nome: nomeCasa, p_meu_nome: meuNome })
        : await supabase.rpc('entrar_na_casa', { p_codigo: codigo, p_meu_nome: meuNome })
    setOcupado(false)
    if (error) setErro(mensagemDeErro(error))
    else aoConcluir()
  }

  if (modo === 'escolher')
    return (
      <main className="tela centro">
        <header className="marca">
          <h1>Nosso Mês</h1>
          <p>Conta criada. Agora escolha como você vai usar o aplicativo.</p>
        </header>
        <button className="escolha" onClick={() => setModo('entrar')}>
          <strong>Tenho um convite</strong>
          <span>Alguém da minha casa já usa o aplicativo e me passou um código.</span>
        </button>
        <button className="escolha" onClick={() => setModo('criar')}>
          <strong>Criar uma casa nova</strong>
          <span>Vou começar do zero, com os meus próprios lançamentos.</span>
        </button>
        <button className="botao-texto" onClick={() => supabase.auth.signOut()}>
          Sair
        </button>
      </main>
    )

  return (
    <main className="tela centro">
      <header className="marca">
        <h1>Nosso Mês</h1>
        <p>Falta só ligar a sua conta a uma casa.</p>
      </header>

      <form className="cartao" onSubmit={enviar}>
        <h2>{modo === 'criar' ? 'Criar uma casa nova' : 'Entrar com convite'}</h2>
        <label>
          Seu nome
          <input required value={meuNome} onChange={(e) => setMeuNome(e.target.value)} />
        </label>
        {modo === 'criar' ? (
          <label>
            Nome da casa
            <input required value={nomeCasa} onChange={(e) => setNomeCasa(e.target.value)} />
          </label>
        ) : (
          <label>
            Código de convite
            <input
              required
              className="codigo"
              autoCapitalize="characters"
              maxLength={8}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            />
          </label>
        )}
        {erro && <p className="erro">{erro}</p>}
        <button className="botao" disabled={ocupado}>
          {ocupado ? 'Aguarde…' : modo === 'criar' ? 'Criar a casa' : 'Entrar na casa'}
        </button>
      </form>

      <button className="botao-texto" onClick={() => { setErro(''); setModo('escolher') }}>
        ← Voltar
      </button>
    </main>
  )
}
