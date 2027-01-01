import { useEffect, useState } from 'react'
import SeletorHorario from './SeletorHorario'
import BackupDrive from './BackupDrive'
import { perguntar } from './Popup'
import type { Casa, Membro } from '../supabase'
import type { Dados } from '../dados'
import { guardarTelaInicial, lerTelaInicial, TELAS_INICIAIS } from '../preferencias'
import {
  aparelho,
  desligarAvisos,
  estadoDosAvisos,
  instalado,
  ligarAvisos,
  mudarHorarioDosAvisos,
  testarAvisos,
  type EstadoDosAvisos,
} from '../avisos'

/** Passo a passo para quando o aparelho ainda não consegue (ou não deixa) receber avisos. */
export function ComoLiberar({ situacao }: { situacao: 'sem-suporte' | 'bloqueado' }) {
  const onde = aparelho()
  if (situacao === 'sem-suporte' && onde === 'iphone' && !instalado())
    return (
      <div className="passos">
        <p>No iPhone, as notificações só funcionam com o app instalado na Tela de Início:</p>
        <ol>
          <li>Abra este endereço no <strong>Safari</strong>.</li>
          <li>Toque no botão <strong>Compartilhar</strong> (o quadrado com a seta para cima).</li>
          <li>Escolha <strong>Adicionar à Tela de Início</strong>.</li>
          <li>Abra o Nosso Mês pelo ícone novo e volte aqui em Configurações.</li>
        </ol>
        <p className="suave">É preciso iOS 16.4 ou mais novo.</p>
      </div>
    )
  if (situacao === 'sem-suporte')
    return (
      <div className="passos">
        <p>Este navegador não recebe notificações.</p>
        <p className="suave">
          {onde === 'iphone'
            ? 'Atualize o iPhone para o iOS 16.4 ou mais novo (Ajustes › Geral › Atualização de Software).'
            : 'Abra o app pelo Chrome ou instale-o na tela inicial e tente de novo.'}
        </p>
      </div>
    )
  return (
    <div className="passos">
      <p>As notificações do Nosso Mês estão bloqueadas neste aparelho. Para liberar:</p>
      {onde === 'iphone' && (
        <ol>
          <li>Abra os <strong>Ajustes</strong> do iPhone.</li>
          <li>Toque em <strong>Notificações</strong>.</li>
          <li>Procure <strong>Nosso Mês</strong> na lista de apps.</li>
          <li>Ligue <strong>Permitir Notificações</strong>.</li>
          <li>Volte ao app e toque em "Já liberei".</li>
        </ol>
      )}
      {onde === 'android' && (
        <ol>
          <li>Toque e segure o ícone do <strong>Nosso Mês</strong> (ou do Chrome) na tela inicial.</li>
          <li>Toque em <strong>Informações do app</strong> (o "i").</li>
          <li>Entre em <strong>Notificações</strong> e ligue.</li>
          <li>
            Se abriu pelo Chrome: toque no cadeado ao lado do endereço, depois em <strong>Permissões</strong> ›{' '}
            <strong>Notificações</strong> › <strong>Permitir</strong>.
          </li>
          <li>Volte ao app e toque em "Já liberei".</li>
        </ol>
      )}
      {onde === 'computador' && (
        <ol>
          <li>Clique no cadeado (ou no ícone ao lado do endereço) na barra do navegador.</li>
          <li>Em <strong>Notificações</strong>, escolha <strong>Permitir</strong>.</li>
          <li>Recarregue a página e toque em "Já liberei".</li>
        </ol>
      )}
      <p className="suave">
        Um app aberto pelo navegador não consegue abrir sozinho os ajustes do aparelho, por isso este caminho é manual.
      </p>
    </div>
  )
}

type Props = { casa: Casa; membros: Membro[]; dados: Dados; aoMudar: () => Promise<void> | void; aoFechar: () => void }

export default function Configuracoes({ casa, membros, dados, aoMudar, aoFechar }: Props) {
  const [estado, setEstado] = useState<EstadoDosAvisos | null>(null)
  const [horario, setHorario] = useState('18:00')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [recado, setRecado] = useState('')
  const [atualizando, setAtualizando] = useState(false)
  const [tela, setTela] = useState(lerTelaInicial)

  async function atualizar() {
    const e = await estadoDosAvisos()
    setEstado(e)
    setHorario(e.horario)
  }

  useEffect(() => {
    atualizar().catch(() => setEstado({ situacao: 'sem-suporte', horario: '18:00' }))
  }, [])

  async function executar(acao: () => Promise<void>, depois = '') {
    setErro('')
    setRecado('')
    setOcupado(true)
    try {
      await acao()
      await atualizar()
      setRecado(depois)
    } catch (e) {
      await atualizar().catch(() => {})
      const m = e instanceof Error ? e.message : String(e)
      if (m !== 'bloqueado') setErro(m)
    } finally {
      setOcupado(false)
    }
  }

  const ligado = estado?.situacao === 'ligado'

  /** Apaga os arquivos do app guardados no aparelho e recarrega, para pegar a versão mais nova. Os dados não são tocados. */
  async function atualizarApp() {
    setAtualizando(true)
    try {
      const registro = await navigator.serviceWorker?.getRegistration()
      await registro?.update().catch(() => {})
      if ('caches' in window) for (const nome of await caches.keys()) await caches.delete(nome)
    } finally {
      // Volta ao topo antes de recarregar, para a tela nova não herdar a rolagem desta.
      window.scrollTo(0, 0)
      location.reload()
    }
  }

  return (
    <main className="tela">
      <header className="topo">
        <h1>Configurações</h1>
        <button className="botao-texto" onClick={aoFechar}>
          ← Voltar
        </button>
      </header>

      <section className="cartao">
        <h2>Tela inicial</h2>
        <p className="suave">Escolha como a tela de início aparece neste aparelho. Dá para trocar quando quiser.</p>
        <div className="escolha-tela" role="radiogroup" aria-label="Tela inicial">
          {TELAS_INICIAIS.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={tela === t.id}
              className={tela === t.id ? 'ativa' : ''}
              onClick={() => {
                guardarTelaInicial(t.id)
                setTela(t.id)
              }}
            >
              <strong>
                {t.nome}
                {t.id === 'a' && <small> · padrão</small>}
              </strong>
              <span>{t.resumo}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="cartao">
        <h2>Receber notificações</h2>
        <p className="suave">
          Todo dia, no horário que você escolher, o celular avisa quais contas vencem no dia seguinte e o que você tem a
          receber. Vale para este aparelho; cada pessoa liga no seu.
        </p>

        {estado === null && <p className="suave">Verificando…</p>}

        {estado && (estado.situacao === 'ligado' || estado.situacao === 'desligado') && (
          <>
            <div className="grupo">
              <span className="rotulo">Horário do aviso</span>
              <SeletorHorario
                valor={horario}
                desabilitado={ocupado}
                aoMudar={async (novo) => {
                  if (!ligado) return setHorario(novo)
                  const anterior = horario
                  setHorario(novo)
                  if (
                    await perguntar(
                      `Mudar o horário do aviso para ${novo}?\n\nA partir de agora a notificação diária deste aparelho chega às ${novo}, e não mais às ${anterior}.`,
                      'Sim, mudar',
                    )
                  )
                    executar(() => mudarHorarioDosAvisos(novo), `Horário alterado para ${novo}.`)
                  else setHorario(anterior)
                }}
              />
            </div>
            <p className={ligado ? 'config-situacao ligado' : 'config-situacao'}>
              {ligado ? `Ligadas neste aparelho · aviso às ${estado.horario}` : 'Desligadas neste aparelho'}
            </p>
            {ligado ? (
              <>
                <button
                  className="botao secundario"
                  disabled={ocupado}
                  onClick={async () => {
                    if (await perguntar('Enviar um aviso de teste?\n\nUma notificação de teste chega neste aparelho em alguns segundos. Nada é alterado nos seus dados.', 'Sim, enviar'))
                      executar(testarAvisos, 'Teste enviado. A notificação deve chegar em alguns segundos.')
                  }}
                >
                  Enviar um aviso de teste
                </button>
                <button className="botao-texto perigo" disabled={ocupado} onClick={async () => {
                  if (await perguntar('Desligar as notificações?\n\nEste aparelho deixa de receber o aviso diário das contas que vencem no dia seguinte. Os outros aparelhos da casa não mudam, e dá para ligar de novo quando quiser.', 'Sim, desligar'))
                    executar(desligarAvisos, 'Notificações desligadas.')
                }}>
                  Desligar notificações
                </button>
              </>
            ) : (
              <button
                className="botao"
                disabled={ocupado}
                onClick={async () => {
                  if (await perguntar(`Ligar as notificações?\n\nTodo dia às ${horario} este aparelho vai receber um aviso com as contas que vencem no dia seguinte. O celular pode pedir a sua permissão em seguida.`, 'Sim, ligar'))
                    executar(() => ligarAvisos(horario), 'Notificações ligadas. Toque em "Enviar um aviso de teste" para conferir.')
                }}
              >
                {ocupado ? 'Ligando…' : 'Ligar notificações'}
              </button>
            )}
          </>
        )}

        {estado && (estado.situacao === 'sem-suporte' || estado.situacao === 'bloqueado') && (
          <>
            <ComoLiberar situacao={estado.situacao} />
            <button className="botao secundario" disabled={ocupado} onClick={() => executar(async () => {})}>
              Já liberei, verificar de novo
            </button>
          </>
        )}

        {recado && <p className="config-recado">{recado}</p>}
        {erro && <p className="erro">{erro}</p>}
      </section>
      <BackupDrive casa={casa} membros={membros} dados={dados} aoMudar={aoMudar} />

      <section className="cartao">
        <h2>Versão do aplicativo</h2>
        <p className="suave">
          Esta versão é de <strong>{new Date(__VERSAO__).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</strong>.
          Se uma novidade não apareceu, toque no botão para buscar a versão mais nova.
        </p>
        <button className="botao secundario" disabled={atualizando} onClick={async () => {
          if (await perguntar('Atualizar o aplicativo?\n\nO aplicativo busca a versão mais nova e abre de novo. Seus dados não são alterados, mas algo que esteja sendo digitado e ainda não foi salvo se perde.', 'Sim, atualizar'))
            atualizarApp()
        }}>
          {atualizando ? 'Atualizando…' : 'Atualizar o aplicativo'}
        </button>
      </section>
    </main>
  )
}
