import { createClient } from '@supabase/supabase-js'

// Endereço e chave pública do projeto. A chave pública é feita para ficar
// dentro do aplicativo: quem protege os dados são as regras do banco (RLS).
const SUPABASE_URL = 'https://yjqhdczrgsvecbdaoars.supabase.co'
const SUPABASE_CHAVE_PUBLICA = 'sb_publishable_YFCOkSDOv5daugfguex6Iw_8izDqm3h'

export const supabase = createClient(SUPABASE_URL, SUPABASE_CHAVE_PUBLICA)

export type Casa = { id: string; nome: string; codigo_convite: string }
export type Membro = { user_id: string; nome: string }

/**
 * Convite digitado na tela de login. Fica guardado só até a conta sem e-mail
 * ser criada; o App então usa o código para entrar na casa.
 */
let convitePendente: { codigo: string; nome: string } | null = null

export function guardarConvite(codigo: string, nome: string) {
  convitePendente = { codigo, nome }
}

export function pegarConvite() {
  const c = convitePendente
  convitePendente = null
  return c
}

/** Traduz as mensagens de erro mais comuns do Supabase. */
export function mensagemDeErro(erro: { message: string }): string {
  const m = erro.message
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/Email not confirmed/i.test(m)) return 'Confirme o seu e-mail pelo link que enviamos antes de entrar.'
  if (/already registered|already been registered/i.test(m)) return 'Este e-mail já tem conta. Use "Entrar".'
  if (/Password should be at least/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (/Anonymous sign-ins are disabled/i.test(m))
    return 'A entrada por convite ainda não foi ligada no Supabase.'
  if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Espere alguns minutos e tente de novo.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com a internet.'
  return m
}
