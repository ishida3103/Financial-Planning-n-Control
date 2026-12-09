import { describe, expect, it } from 'vitest'
import { looksLikeServiceRole } from '@/data/backend'
import { authErrorMessage, passwordProblem } from './auth-rules'

describe('passwordProblem', () => {
  it('requires 12+ characters and refuses weak patterns', () => {
    expect(passwordProblem('curta1!')).toMatch(/12/)
    expect(passwordProblem('aaaaaaaaaaaaaa')).toMatch(/repetitiva/)
    expect(passwordProblem('minhasenha123456')).toMatch(/comum/)
    expect(passwordProblem('lucas.ishida-2026x', 'lucas.ishida@ex.com')).toMatch(/e-mail/)
    expect(passwordProblem('cavalo correto bateria grampo')).toBeNull()
  })
})

describe('authErrorMessage', () => {
  it('never reveals whether the e-mail exists', () => {
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe('E-mail ou senha incorretos.')
    expect(authErrorMessage({ code: 'user_already_exists' })).not.toMatch(/existe|cadastrad/)
  })
  it('explains rate limits', () => {
    expect(authErrorMessage({ status: 429 })).toMatch(/Muitas tentativas/)
  })
})

describe('looksLikeSupabaseKey', () => {
  it('rejects placeholders and accepts real key shapes', async () => {
    const { looksLikeSupabaseKey } = await import('@/data/backend')
    expect(looksLikeSupabaseKey('anon/publishable')).toBe(false)
    expect(looksLikeSupabaseKey('')).toBe(false)
    expect(looksLikeSupabaseKey('sb_publishable_AbCdEf0123456789xyz')).toBe(true)
    expect(looksLikeSupabaseKey('eyJhbGciOi.eyJyb2xlIjoiYW5vbiJ9.c2ln')).toBe(true)
  })
  it('explains an invalid key instead of a generic error', () => {
    expect(authErrorMessage({ message: 'Invalid API key', status: 401 })).toMatch(/chave do Supabase/)
  })
})

describe('looksLikeServiceRole', () => {
  const jwt = (role: string) => `x.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.y`
  it('catches the secret key in both formats', () => {
    expect(looksLikeServiceRole(jwt('service_role'))).toBe(true)
    expect(looksLikeServiceRole('sb_secret_abc')).toBe(true)
  })
  it('accepts anon / publishable keys', () => {
    expect(looksLikeServiceRole(jwt('anon'))).toBe(false)
    expect(looksLikeServiceRole('sb_publishable_abc')).toBe(false)
  })
})
