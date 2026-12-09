/** Password and error rules for the login screens (pure, unit-tested). */

export const MIN_PASSWORD = 12
const COMMON = ['123456', 'password', 'senha', 'qwerty', 'abc123', '111111', 'iloveyou', 'admin', 'trilha', 'brasil']

/** NIST 800-63B style: length over composition rules; refuse obvious and personal passwords. */
export function passwordProblem(password: string, email = ''): string | null {
  if (password.length < MIN_PASSWORD) return `Use pelo menos ${MIN_PASSWORD} caracteres.`
  if (password.length > 72) return 'Use no máximo 72 caracteres.'
  const lower = password.toLowerCase()
  if (new Set(lower).size < 5) return 'Senha muito repetitiva. Misture mais caracteres.'
  if (COMMON.some((c) => lower.includes(c))) return 'Essa senha contém uma sequência muito comum. Escolha outra.'
  const user = email.split('@')[0]?.toLowerCase()
  if (user && user.length >= 4 && lower.includes(user)) return 'Não use seu e-mail na senha.'
  return null
}

/** Supabase Auth errors in Portuguese. Login failures never say whether the e-mail exists. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number }): string {
  const code = error.code ?? ''
  const msg = error.message ?? ''
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos.'
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.'
  if (code === 'mfa_verification_failed' || /invalid totp|invalid code/i.test(msg)) return 'Código incorreto ou expirado. Use o código atual do aplicativo.'
  if (code === 'weak_password' || /weak|pwned/i.test(msg)) return 'Senha fraca ou já vazada em outros sites. Escolha outra.'
  if (code === 'same_password') return 'A nova senha precisa ser diferente da atual.'
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || error.status === 429)
    return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
  if (code === 'user_already_exists') return 'Não foi possível criar a conta com esses dados.'
  if (/invalid api key|no api key/i.test(msg) || code === 'invalid_api_key')
    return 'O app está com a chave do Supabase errada. Avise quem administra o Trilha (variável VITE_SUPABASE_ANON_KEY).'
  if (code === 'signup_disabled') return 'O cadastro de novas contas está desativado.'
  if (code === 'email_address_invalid') return 'Este e-mail não é aceito. Use outro endereço.'
  if (/error sending .*email/i.test(msg)) return 'Não conseguimos enviar o e-mail agora. Tente de novo em alguns minutos.'
  if (/fetch|network/i.test(msg)) return 'Sem conexão com o servidor. Tente de novo.'
  return 'Não foi possível concluir. Tente de novo em instantes.'
}
