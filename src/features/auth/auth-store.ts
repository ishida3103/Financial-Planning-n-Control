import type { Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { supabase } from '@/data/supabase/client'
import { useSession } from '@/data/session'

/**
 * Login state in the cloud version (ADR-14). The app only opens at `ready`: password checked AND a TOTP code
 * verified in this session (aal2). The database enforces the same rule, so skipping this screen gains nothing.
 */
export type AuthStatus =
  | 'loading'
  | 'signedOut'
  | 'enroll' // password ok, no authenticator registered yet
  | 'challenge' // password ok, authenticator registered, code still missing
  | 'ready'

interface AuthState {
  status: AuthStatus
  session: Session | null
  /** Arrived through a password-reset link: ask for the new password right after MFA. */
  recovering: boolean
  setRecovering: (v: boolean) => void
}

export const useAuth = create<AuthState>()((set) => ({
  status: 'loading',
  session: null,
  recovering: false,
  setRecovering: (recovering) => set({ recovering }),
}))

async function evaluate(session: Session | null) {
  if (!session) {
    useSession.getState().setActiveProfile(null)
    useAuth.setState({ status: 'signedOut', session: null })
    return
  }
  const { data, error } = await supabase().auth.mfa.getAuthenticatorAssuranceLevel()
  if (error) {
    useAuth.setState({ status: 'signedOut', session: null })
    return
  }
  if (data.currentLevel === 'aal2') {
    useSession.getState().setActiveProfile(session.user.id)
    useAuth.setState({ status: 'ready', session })
    return
  }
  useSession.getState().setActiveProfile(null)
  useAuth.setState({ status: data.nextLevel === 'aal2' ? 'challenge' : 'enroll', session })
}

let started = false
/** Subscribes once to Supabase Auth; every change re-evaluates the assurance level. */
export function startAuth() {
  if (started) return
  started = true
  // Never keep a profile id from an older (local-mode) session around.
  useSession.getState().setActiveProfile(null)
  supabase().auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') useAuth.setState({ recovering: true })
    // Supabase recommends not awaiting other auth calls inside the callback.
    setTimeout(() => void evaluate(session), 0)
  })
}

/** Re-reads the level after enrolling or verifying a factor (the session gets a new token). */
export async function refreshAuth() {
  const { data } = await supabase().auth.getSession()
  await evaluate(data.session)
}

export async function signOut() {
  await supabase().auth.signOut({ scope: 'local' })
  useSession.getState().setActiveProfile(null)
  // Nothing financial survives the session in memory or in the query cache.
  window.location.assign('/app/')
}
