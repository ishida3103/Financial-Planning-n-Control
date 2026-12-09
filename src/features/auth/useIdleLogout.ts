import { useEffect } from 'react'
import { signOut } from './auth-store'

export const IDLE_LIMIT_MS = 15 * 60 * 1000
const EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
const KEY = 'fpc:last-activity'

/**
 * Signs out after 15 minutes without interaction (financial data on an unattended screen).
 * Activity is shared between tabs through localStorage, so one busy tab keeps the others alive.
 */
export function useIdleLogout(enabled: boolean, limit = IDLE_LIMIT_MS) {
  useEffect(() => {
    if (!enabled) return
    let last = Date.now()
    const mark = () => {
      const now = Date.now()
      if (now - last < 5_000) return
      last = now
      window.localStorage.setItem(KEY, String(now))
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) last = Math.max(last, Number(e.newValue))
    }
    window.localStorage.setItem(KEY, String(last))
    for (const ev of EVENTS) window.addEventListener(ev, mark, { passive: true })
    window.addEventListener('storage', onStorage)
    const timer = window.setInterval(() => {
      const shared = Number(window.localStorage.getItem(KEY) ?? last)
      if (Date.now() - Math.max(last, shared) > limit) void signOut()
    }, 30_000)
    return () => {
      for (const ev of EVENTS) window.removeEventListener(ev, mark)
      window.removeEventListener('storage', onStorage)
      window.clearInterval(timer)
    }
  }, [enabled, limit])
}
