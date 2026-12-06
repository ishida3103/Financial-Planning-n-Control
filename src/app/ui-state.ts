import { addMonths, format, parseISO } from 'date-fns'
import { create } from 'zustand'

/** UI-only state: the month being viewed. Not persisted on purpose (opens on the current month). */
interface UiState {
  month: string // YYYY-MM
  shiftMonth: (delta: number) => void
  setMonth: (month: string) => void
}

export const useUi = create<UiState>()((set, get) => ({
  month: format(new Date(), 'yyyy-MM'),
  shiftMonth: (delta) => set({ month: format(addMonths(parseISO(`${get().month}-01`), delta), 'yyyy-MM') }),
  setMonth: (month) => set({ month }),
}))
