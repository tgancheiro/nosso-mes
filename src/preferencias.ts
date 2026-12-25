/** Preferências guardadas neste aparelho (cada pessoa escolhe as suas no próprio celular). */

export type TelaInicial = 'a' | 'b' | 'c' | 'd'

export const TELAS_INICIAIS: { id: TelaInicial; nome: string; resumo: string }[] = [
  { id: 'a', nome: 'Resumo do mês', resumo: 'A tela padrão: sobra prevista, barras de entradas e saídas e o que precisa de atenção.' },
  { id: 'b', nome: 'Duas colunas', resumo: 'A receber e a pagar lado a lado, e o que vence nos próximos 7 dias.' },
  { id: 'c', nome: 'Agenda', resumo: 'Lista por prazo (atrasados, hoje, esta semana), marcando como pago direto dali.' },
  { id: 'd', nome: 'Minimalista', resumo: 'Um número em destaque e linhas simples, sem barras nem cores fortes.' },
]

const CHAVE = 'nosso-mes:tela-inicial'

export function lerTelaInicial(): TelaInicial {
  const v = localStorage.getItem(CHAVE)
  return v === 'b' || v === 'c' || v === 'd' ? v : 'a'
}

export function guardarTelaInicial(tela: TelaInicial) {
  localStorage.setItem(CHAVE, tela)
}
