import { shiftMonth } from './dates'
import { allocate, money } from './money'
import type { ScenarioAdjustment } from './schemas'

/** Known money for one future month, in BRL minor units (all positive). */
export interface MonthInputs {
  month: string
  /** Recurring and planned incomes. */
  income: number
  /** Committed expenses: recurring, planned, card installments and debt installments. */
  committed: number
  /** Where `committed` comes from: card invoices, bills paid from accounts (planned and recurring) and debt installments. */
  parts?: { cards: number; bills: number; debts: number }
  /** Budget planned for the month (0 when none): spending is at least the budget. */
  budget: number
}

export interface ProjectedMonth {
  month: string
  income: number
  expense: number
  scenario: number
  net: number
  balance: number
}

/**
 * 12-month balance projection (RF-32). Expense = max(budget, committed): the budget already covers
 * recurring spending in its categories, so committed only adds when it exceeds what was planned.
 * Scenario deltas (RF-17, RF-18) are applied on top and never touch real data (RF-33).
 */
export function project(startBalance: number, inputs: readonly MonthInputs[], scenarioDeltas: ReadonlyMap<string, number> = new Map()): ProjectedMonth[] {
  let balance = startBalance
  return inputs.map((m) => {
    const expense = Math.max(m.budget, m.committed)
    const scenario = scenarioDeltas.get(m.month) ?? 0
    const net = m.income - expense + scenario
    balance += net
    return { month: m.month, income: m.income, expense, scenario, net, balance }
  })
}

/** Turns scenario adjustments into signed monthly deltas (BRL minor). Wish items are split like installments. */
export function scenarioDeltas(
  adjustments: readonly ScenarioAdjustment[],
  wishPriceBrl: (itemId: string) => number | null,
): Map<string, number> {
  const out = new Map<string, number>()
  const add = (month: string, delta: number) => out.set(month, (out.get(month) ?? 0) + delta)
  for (const a of adjustments) {
    if (a.type === 'wish') {
      const price = wishPriceBrl(a.item_id)
      if (price === null) continue
      const parts = allocate(money(price, 'BRL'), Array.from({ length: a.installments }, () => 1))
      parts.forEach((p, i) => add(shiftMonth(a.start_month, i), -p.amountMinor))
    } else {
      const months = a.months ?? 120
      for (let i = 0; i < months; i++) add(shiftMonth(a.start_month, i), a.monthly_delta_minor)
    }
  }
  return out
}
