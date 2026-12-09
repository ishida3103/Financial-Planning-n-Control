/**
 * Where data lives (System-Design §8.2, ADR-02):
 * - `supabase` (default): Postgres with RLS, login with mandatory MFA. Needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.
 * - `local`: the browser's localStorage with simulated profiles. Only for tests and offline development; set
 *   VITE_DATA_BACKEND=local explicitly. There is no silent fallback: a build without the Supabase keys shows a
 *   configuration error instead of quietly keeping financial data in the browser.
 */
export type Backend = 'supabase' | 'local'

export const BACKEND: Backend = import.meta.env.VITE_DATA_BACKEND === 'local' ? 'local' : 'supabase'

export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? ''
export const SUPABASE_ANON_KEY: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''

/** The anon key is public by design (RLS protects the data); the service_role key must never reach the front. */
export function supabaseConfigError(): string | null {
  if (BACKEND !== 'supabase') return null
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL)) return 'VITE_SUPABASE_URL ausente ou inválida.'
  if (!SUPABASE_ANON_KEY) return 'VITE_SUPABASE_ANON_KEY ausente.'
  if (!looksLikeSupabaseKey(SUPABASE_ANON_KEY))
    return 'VITE_SUPABASE_ANON_KEY não parece uma chave do Supabase. Cole a "Publishable key" (sb_publishable_…) ou a "anon public" (eyJ…) de Project Settings → API Keys.'
  if (looksLikeServiceRole(SUPABASE_ANON_KEY)) return 'A chave configurada é a service_role. Use a chave anon/publishable; a service_role nunca pode ir para o navegador.'
  return null
}

/** Shape of a real key: new publishable/secret keys, or a legacy three-part JWT. */
export function looksLikeSupabaseKey(key: string): boolean {
  return /^sb_(publishable|secret)_[A-Za-z0-9_-]{10,}$/.test(key) || /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)
}

/** Legacy JWT keys carry the role in the payload; new-style secret keys start with `sb_secret_`. */
export function looksLikeServiceRole(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  const payload = key.split('.')[1]
  if (!payload) return false
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: string }
    return json.role === 'service_role'
  } catch {
    return false
  }
}
