import { useEffect, useRef, useState } from 'react'
import type { Casa, Membro } from '../supabase'
import type { Dados } from '../dados'
import { baixarBackup } from '../backup'
import { pegarRetornoDoDrive } from '../retornoDrive'
import { Popup, perguntar } from './Popup'
import {
  backupAgora,
  baixarDoDrive,
  concluirDrive,
  conectarDrive,
  desconectarDrive,
  estadoDoDrive,
  listarBackups,
  prepararCopia,
  restaurarCopia,
  type ArquivoNoDrive,
  type CopiaPronta,
  type EstadoDoDrive,
} from '../backupDrive'

type Props = { casa: Casa; membros: Membro[]; dados: Dados; aoMudar: () => Promise<void> | void }

const quando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'data não informada'

/** Nome do arquivo no Drive em palavras: "nosso-mes-2026-12-31.json" vira "31/12/2026". */
function nomeLegivel(a: ArquivoNoDrive): string {
  const m = /^nosso-mes-(\d{4})-(\d{2})-(\d{2})(?:-(\d{2})(\d{2})-(.+))?\.json$/.exec(a.nome)
  if (!m) return a.nome
  const dia = `${m[3]}/${m[2]}/${m[1]}`
  if (!m[4]) return `${dia} · backup do dia`
  return `${dia} às ${m[4]}:${m[5]} · ${m[6] === 'antes-de-restaurar' ? 'feito antes de uma restauração' : m[6]}`
}

/** Configurações: backup automático no Google Drive e restauração de um backup. */
export default function BackupDrive({ casa, membros, dados, aoMudar }: Props) {
  const [estado, setEstado] = useState<EstadoDoDrive | null>(null)
  const [indisponivel, setIndisponivel] = useState(false)
  const [ocupado, setOcupado] = useState('')
  const [erro, setErro] = useState('')
  const [recado, setRecado] = useState('')
  const [arquivos, setArquivos] = useState<ArquivoNoDrive[] | null>(null)
  const arquivoLocal = useRef<HTMLInputElement | null>(null)
  const concluido = useRef(false)

  async function executar(rotulo: string, acao: () => Promise<string | void>) {
    setErro('')
    setRecado('')
    setOcupado(rotulo)
    try {
      setRecado((await acao()) ?? '')
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e))
    } finally {
      setOcupado('')
    }
  }

  useEffect(() => {
    // Em desenvolvimento o React monta duas vezes; o código do Google só pode ser usado uma.
    if (concluido.current) return
    concluido.current = true
    const volta = pegarRetornoDoDrive()
    if (volta?.erro) setErro('A autorização do Google Drive foi cancelada.')
    if (volta?.codigo)
      executar('Concluindo a ligação com o Google Drive…', async () => {
        setEstado(await concluirDrive(volta.codigo, volta.estado))
        return 'Google Drive conectado. O primeiro backup já foi gravado.'
      })
    else
      estadoDoDrive()
        .then(setEstado)
        .catch(() => setIndisponivel(true))
  }, [])

  /** Antes de trocar os dados, guarda o estado atual: no Drive se estiver conectado, senão num arquivo baixado. */
  async function restaurar(copia: CopiaPronta) {
    const n = copia.tabelas.lancamentos.length
    const sim = await perguntar(
      `Restaurar o backup de ${quando(copia.geradoEm)}${copia.casa ? `, da casa "${copia.casa}"` : ''}, com ${n} lançamentos?\n\n` +
        `Todos os dados atuais desta casa (${dados.lancamentos.length} lançamentos, caixinhas, metas e saldos) serão substituídos pelos do backup. ` +
        (estado?.conectado
          ? 'Antes disso, uma cópia do estado atual é gravada no Google Drive.'
          : 'Antes disso, uma cópia do estado atual é baixada neste aparelho.'),
      'Sim, restaurar',
    )
    if (!sim) return
    await executar('Restaurando…', async () => {
      if (estado?.conectado) await backupAgora('antes-de-restaurar')
      else baixarBackup(casa, membros, dados)
      const r = await restaurarCopia(copia)
      setArquivos(null)
      await aoMudar()
      return `Backup restaurado: ${r.lancamentos} lançamentos e ${r.pagamentos} pagamentos.`
    })
  }

  async function lerArquivoLocal(arquivo: File | undefined) {
    if (!arquivo) return
    try {
      await restaurar(prepararCopia(JSON.parse(await arquivo.text())))
    } catch (e) {
      setErro(e instanceof SyntaxError ? 'Este arquivo não é um backup do Nosso Mês.' : e instanceof Error ? e.message : String(e))
    } finally {
      if (arquivoLocal.current) arquivoLocal.current.value = ''
    }
  }

  const travado = ocupado !== ''

  async function confirmarConexao() {
    const sim = await perguntar(
      'Conectar ao Google Drive?\n\nVocê vai sair do aplicativo por um instante para escolher a conta Google e dar a permissão. ' +
        'Depois disso, uma cópia dos dados desta casa passa a ser gravada sozinha numa pasta desse Drive, de hora em hora, sempre que algo mudar. ' +
        'Nada é apagado nem alterado no aplicativo.',
      'Sim, conectar',
    )
    if (sim) executar('Abrindo o Google…', conectarDrive)
  }

  return (
    <section className="cartao">
      <h2>Backup no Google Drive</h2>
      <p className="suave">
        De hora em hora, sempre que algo mudou, uma cópia completa dos dados da casa é gravada sozinha numa pasta do seu
        Google Drive. Ficam guardados os backups dos últimos 30 dias em que houve alteração.
      </p>

      {estado === null && !indisponivel && !travado && <p className="suave">Verificando…</p>}
      {(indisponivel || (estado && !estado.configurado)) && (
        <p className="config-situacao">O backup no Google Drive ainda não está disponível no servidor.</p>
      )}

      {estado?.configurado && !estado.conectado && (
        <>
          <p className="config-situacao">Desligado nesta casa</p>
          <button className="botao" disabled={travado} onClick={confirmarConexao}>
            Conectar ao Google Drive
          </button>
          <p className="suave">
            O Google vai pedir a sua conta e uma permissão. O app enxerga só os arquivos que ele mesmo grava, não o resto
            do seu Drive. Basta uma pessoa da casa conectar, uma única vez; prefira fazer pelo computador.
          </p>
        </>
      )}

      {estado?.conectado && (
        <>
          <p className={estado.erro ? 'config-situacao' : 'config-situacao ligado'}>
            {estado.erro
              ? `Com problema: ${estado.erro}`
              : `Ligado${estado.conta ? ` na conta ${estado.conta}` : ''} · último backup em ${quando(estado.ultimoBackup)}`}
          </p>
          {estado.erro && (
            <button className="botao" disabled={travado} onClick={confirmarConexao}>
              Conectar de novo
            </button>
          )}
          <button
            className="botao secundario"
            disabled={travado}
            onClick={async () => {
              const sim = await perguntar(
                'Fazer um backup agora?\n\nOs dados da casa, como estão neste momento, são gravados no Google Drive. ' +
                  'Se já existe um backup de hoje, ele é substituído por este; os backups dos outros dias não mudam. Nada é alterado no aplicativo.',
                'Sim, gravar',
              )
              if (sim)
                executar('Gravando no Drive…', async () => {
                  setEstado(await backupAgora())
                  return 'Backup gravado no Google Drive agora.'
                })
            }}
          >
            Fazer backup agora
          </button>
          <button
            className="botao secundario"
            disabled={travado}
            onClick={() => executar('Buscando os backups…', async () => setArquivos(await listarBackups()))}
          >
            Restaurar um backup do Drive
          </button>
        </>
      )}

      <button className="botao secundario" disabled={travado} onClick={() => arquivoLocal.current?.click()}>
        Restaurar de um arquivo deste aparelho
      </button>
      <input
        ref={arquivoLocal}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => lerArquivoLocal(e.target.files?.[0])}
      />

      {estado?.conectado && (
        <button
          className="botao-texto perigo"
          disabled={travado}
          onClick={async () => {
            if (await perguntar('Desligar o backup no Google Drive?\n\nOs arquivos já gravados continuam no seu Drive, mas novas cópias deixam de ser feitas.', 'Sim, desligar'))
              executar('Desligando…', async () => {
                setEstado(await desconectarDrive())
                return 'Backup no Google Drive desligado.'
              })
          }}
        >
          Desligar o backup no Drive
        </button>
      )}

      {ocupado && <p className="suave">{ocupado}</p>}
      {recado && <p className="config-recado">{recado}</p>}
      {erro && <p className="erro">{erro}</p>}

      {arquivos && (
        <Popup titulo="Backups no Google Drive" aoFechar={() => setArquivos(null)} classe="popup-backups">
          <h2>Backups no Google Drive</h2>
          {arquivos.length === 0 && <p className="suave">Nenhum backup gravado ainda.</p>}
          <ul className="lista-backups">
            {arquivos.map((a) => (
              <li key={a.id}>
                <span>
                  <strong>{nomeLegivel(a)}</strong>
                  <small className="suave">
                    gravado em {quando(a.quando)} · {Math.max(1, Math.round(a.tamanho / 1024))} KB
                  </small>
                </span>
                <button
                  className="botao secundario compacto"
                  disabled={travado}
                  onClick={() => {
                    setArquivos(null)
                    executar('Buscando o backup…', async () => {
                      const copia = prepararCopia(await baixarDoDrive(a.id))
                      // A pergunta abre depois que esta etapa termina.
                      setTimeout(() => restaurar(copia), 0)
                    })
                  }}
                >
                  Restaurar
                </button>
              </li>
            ))}
          </ul>
          <button className="botao secundario" onClick={() => setArquivos(null)}>
            Fechar
          </button>
        </Popup>
      )}
    </section>
  )
}
