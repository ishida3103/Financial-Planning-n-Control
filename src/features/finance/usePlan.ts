import { useMemo } from 'react'
import { useCollection } from '@/data/hooks'
import type { PlanData } from '@/domain/plan'
import { useFinance } from './useFinance'

/** Finance data plus budgets, shaped for the pure planning functions in `domain/plan`. */
export function usePlan() {
  const f = useFinance()
  const budgets = useCollection('budgets')
  const data = useMemo<PlanData>(
    () => ({
      today: f.today,
      transactions: f.transactions,
      recurrences: f.recurrences,
      cards: f.cards,
      debts: f.debts,
      budgets: budgets.data ?? [],
      categories: f.categories,
      toBrl: (m, c, d) => f.toBrl(m, c, d),
      txBrl: (t) => f.txBrl(t as never),
    }),
    [f, budgets.data],
  )
  return { f, data, budgets: budgets.data ?? [], ready: f.ready && budgets.isSuccess }
}
