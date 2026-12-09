import { create } from 'zustand'

/**
 * Light/dark theme. The choice is a UI preference (no financial data), kept in localStorage under
 * THEME_KEY so public/theme-init.js can apply it before the first paint (the CSP forbids inline scripts).
 */
export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_KEY = 'trilha:theme'

const media = () => window.matchMedia?.('(prefers-color-scheme: dark)')

function readPreference(): ThemePreference {
  try {
    const v = window.localStorage.getItem(THEME_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

function resolve(pref: ThemePreference): ResolvedTheme {
  if (pref !== 'system') return pref
  return media()?.matches ? 'dark' : 'light'
}

function apply(theme: ResolvedTheme) {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
}

interface ThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (pref: ThemePreference) => void
  toggle: () => void
}

export const useTheme = create<ThemeState>()((set, get) => {
  const preference = readPreference()
  const resolved = resolve(preference)
  apply(resolved)

  // Follow the OS while the preference is "system".
  media()?.addEventListener?.('change', () => {
    if (get().preference !== 'system') return
    const next = resolve('system')
    apply(next)
    set({ resolved: next })
  })

  return {
    preference,
    resolved,
    setPreference: (pref) => {
      try {
        if (pref === 'system') window.localStorage.removeItem(THEME_KEY)
        else window.localStorage.setItem(THEME_KEY, pref)
      } catch {
        /* storage unavailable: the choice still applies to this visit */
      }
      const next = resolve(pref)
      apply(next)
      set({ preference: pref, resolved: next })
    },
    toggle: () => get().setPreference(get().resolved === 'dark' ? 'light' : 'dark'),
  }
})
