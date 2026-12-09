import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigError } from '../backend'

let client: SupabaseClient | null = null

/** Single browser client. PKCE flow for e-mail links (confirmation, password reset). */
export function supabase(): SupabaseClient {
  if (client) return client
  const error = supabaseConfigError()
  if (error) throw new Error(error)
  client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  })
  return client
}
