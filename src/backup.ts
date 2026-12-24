import type { Casa, Membro } from './supabase'
import { falta, totalPago, type Dados } from './dados'
import { hoje } from './formato'

function baixar(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Cópia completa dos dados da casa, num arquivo que serve para restaurar tudo. */
export function baixarBackup(casa: Casa, membros: Membro[], dados: Dados): number {
  const copia = {
    aplicativo: 'Nosso Mês',
    versao: 1,
    geradoEm: new Date().toISOString(),
    casa: { nome: casa.nome },
    membros: membros.map((m) => m.nome),
    pessoas: dados.pessoas,
    categorias: dados.categorias,
    saldos: dados.saldos,
    lancamentos: dados.lancamentos,
    caixinhas: dados.caixinhas ?? [],
  }
  const texto = JSON.stringify(copia)
  baixar(`nosso-mes-backup-${hoje()}.json`, texto, 'application/json')
  return texto.length
}

/** Planilha simples (abre no Excel) com um lançamento por linha. */
export function baixarPlanilha(dados: Dados) {
  const celula = (v: string | number) => {
    const t = typeof v === 'number' ? v.toFixed(2).replace('.', ',') : v
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const linhas = [['Tipo', 'Data', 'Vencimento', 'Pessoa', 'Categoria', 'Descrição', 'Valor', 'Pago', 'Falta', 'Observação']]
  const ordenados = [...dados.lancamentos].sort((a, b) => (a.vencimento ?? a.data).localeCompare(b.vencimento ?? b.data))
  for (const l of ordenados)
    linhas.push([
      l.tipo === 'entrada' ? 'Entrada' : 'Saída',
      l.data,
      l.vencimento ?? '',
      l.pessoa?.nome ?? '',
      l.categoria?.nome ?? '',
      l.descricao,
      celula(l.valor),
      celula(totalPago(l)),
      celula(falta(l)),
      l.observacao,
    ].map((c) => celula(c)))
  // O "\ufeff" no começo faz o Excel reconhecer os acentos.
  baixar(`nosso-mes-lancamentos-${hoje()}.csv`, '\ufeff' + linhas.map((l) => l.join(';')).join('\r\n'), 'text/csv;charset=utf-8')
}
