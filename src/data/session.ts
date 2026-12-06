import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * Simulated session for the MVP (ADR-07): the active profile chosen in the switcher.
 * In v1 this comes from Supabase Auth instead.
 */
interface SessionState {
  activeProfileId: string | null
  setActiveProfile: (id: string | null) => void
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      activeProfileId: null,
      setActiveProfile: (id) => set({ activeProfileId: id }),
    }),
    { name: 'fpc:session' },
  ),
)

export const getActiveProfileId = () => useSession.getState().activeProfileId
