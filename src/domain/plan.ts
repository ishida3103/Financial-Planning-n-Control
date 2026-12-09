import { monthsBetween, shiftMonth, toMonth } from './dates'
import { debtPaidCount, debtStatus } from './debt'
import { invoiceMonthFor, invoiceSummary } from './ledger'
import type { MonthInputs } from './projection'
import { occurrences } from './recurrence'
import type { Budget, Card, Category, Debt, Recurrence, Transaction } from './schemas'

type Tx = Pick<
  Transaction,
  'kind' | 'status' | 'date' | 'amount_minor' | 'currency' | 'card_id' | 'invoice_month' | 'account_id' | 'category_id' | 'recurrence_id' | 'debt_id' | 'to_card_id' | 'fx_to_brl_micros' | 'to_account_id' | 'to_goal_id' | 'from_goal_id' | 'to_amount_minor'
>

export interface PlanData {
  today: string
  transactions: readonly Tx[]
  recurrences: readonly Recurrence[]
  cards: readonly Card[]
  debts: readonly Debt[]
  budgets: readonly Budget[]
  categories: readonly Pick<Category, 'id' | 'parent_id' | 'kind'>[]
  /** Converts to BRL minor; null when there is no rate. */
  toBrl: (minor: number, currency: string, date?: string) => number | null
  txBrl: (t: Tx) => number
}

/** Month a lançamento belongs to for budgets and reports: card purchases count in their invoice month. */
export const effectiveMonth = (t: Pick<Tx, 'card_id' | 'invoice_month' | 'date'>) => (t.card_id && t.invoice_month ? t.invoice_month : toMonth(t.date))

/** Subcategories roll up into their parent (budgets are set on top-level categories). */
export function rootCategory(categories: PlanData['categories'], id: string | null): string | null {
  if (!id) return null
  const c = categories.find((x) => x.id === id)
  return c?.parent_id ?? c?.id ?? null
}

export interface CategoryFlow {
  done: number
  planned: number
}

/** Expense (or income) per top-level category in a month, split into realized and planned (RF-15). */
export function flowByCategory(data: PlanData, month: string, kind: 'expense' | 'income' = 'expense'): Map<string | null, CategoryFlow> {
  const out = new Map<string | null, CategoryFlow>()
  for (const t of data.transactions) {
    if (t.kind !== kind || effectiveMonth(t) !== month) continue
    const key = rootCategory(data.categories, t.category_id)
    const cur = out.get(key) ?? { done: 0, planned: 0 }
    cur[t.status === 'done' ? 'done' : 'planned'] += data.txBrl(t)
    out.set(key, cur)
  }
  return out
}

export function budgetsOf(budgets: readonly Budget[], month: string): Map<string, number> {
  return new Map(budgets.filter((b) => b.month === month).map((b) => [b.category_id, b.planned_minor]))
}

/** Budget used for projecting a month: its own, or the latest earlier month that has one (a plan repeats until changed). */
export function effectiveBudget(budgets: readonly Budget[], month: string): Map<string, number> {
  const own = budgetsOf(budgets, month)
  if (own.size) return own
  const earlier = budgets.filter((b) => b.month < month).map((b) => b.month).sort()
  return earlier.length ? budgetsOf(budgets, earlier[earlier.length - 1]) : own
}

/** Rule occurrences that have no lançamento yet (the sync only materializes two months ahead). */
function pendingOccurrences(data: PlanData, rule: Recurrence, from: string, to: string): string[] {
  if (!rule.active) return []
  const have = new Set([...data.transactions.filter((t) => t.recurrence_id === rule.id).map((t) => t.date), ...rule.skipped_dates])
  return occurrences(rule, from, to).filter((d) => !have.has(d))
}

/**
 * Known money for each month from `firstMonth` (normally the current one) on, in BRL minor units (RF-32):
 * planned lançamentos, recurrences not materialized yet, open card invoices due that month, unpaid debt
 * installments and the budget (carried forward from the last month that has one). In the current month, the budget only counts what is still left to spend
 * and overdue installments/invoices are due now.
 */
export function monthInputs(data: PlanData, count = 12): MonthInputs[] {
  const first = toMonth(data.today)
  const months = monthsBetween(first, shiftMonth(first, count - 1))
  const result = new Map(months.map((m) => [m, { month: m, income: 0, committed: 0, budget: 0, parts: { cards: 0, bills: 0, debts: 0 } }]))
  const at = (m: string) => result.get(m < first ? first : m)
  const last = months[months.length - 1]
  const commit = (slot: { committed: number; parts: Record<'cards' | 'bills' | 'debts', number> }, part: 'cards' | 'bills' | 'debts', brl: number) => {
    slot.committed += brl
    slot.parts[part] += brl
  }

  for (const t of data.transactions) {
    if (t.status !== 'planned' || t.card_id || t.kind === 'transfer') continue
    const slot = at(toMonth(t.date))
    if (!slot) continue
    if (t.kind === 'income') slot.income += data.txBrl(t)
    else commit(slot, 'bills', data.txBrl(t))
  }

  for (const r of data.recurrences) {
    const card = r.card_id ? data.cards.find((c) => c.id === r.card_id) : undefined
    for (const date of pendingOccurrences(data, r, data.today, `${last}-31`)) {
      const slot = at(card ? invoiceMonthFor(card, date) : toMonth(date))
      const brl = data.toBrl(r.amount_minor, r.currency, date)
      if (!slot || brl === null) continue
      if (r.kind === 'income') slot.income += brl
      else commit(slot, card ? 'cards' : 'bills', brl)
    }
  }

  for (const card of data.cards) {
    const invoices = new Set(data.transactions.filter((t) => t.card_id === card.id && t.invoice_month).map((t) => t.invoice_month!))
    for (const m of invoices) {
      if (m > last) continue
      const open = invoiceSummary(card.id, m, data.transactions).open
      const brl = open > 0 ? data.toBrl(open, card.currency) : 0
      const slot = at(m)
      if (slot && brl) commit(slot, 'cards', brl)
    }
  }

  for (const d of data.debts) {
    const paid = debtPaidCount(d, data.transactions)
    const { rows } = debtStatus(d, paid, data.today)
    for (const row of rows.slice(paid)) {
      const slot = at(toMonth(row.due_date))
      const brl = data.toBrl(row.payment_minor, d.currency)
      if (slot && brl !== null) commit(slot, 'debts', brl)
    }
  }

  for (const m of months) {
    const slot = result.get(m)!
    const planned = effectiveBudget(data.budgets, m)
    if (m !== first) {
      slot.budget = [...planned.values()].reduce((s, v) => s + v, 0)
      continue
    }
    const spent = flowByCategory(data, m)
    for (const [cat, value] of planned) slot.budget += Math.max(0, value - (spent.get(cat)?.done ?? 0))
  }
  return months.map((m) => result.get(m)!)
}

export interface Commitment {
  month: string
  /** Committed spending of the month (BRL minor): card invoices, bills and debt installments. */
  total: number
  parts: { cards: number; bills: number; debts: number }
  /** Income the month expects; falls back to the profile's monthly income when nothing is planned. */
  income: number
  incomeSource: 'planned' | 'profile' | 'none'
  /** Share of the income already committed, in whole percent; null without income. */
  pct: number | null
}

/** How much of a month's income is already spoken for (Painel). */
export function commitmentOf(inputs: MonthInputs, profileIncome: number): Commitment {
  const parts = inputs.parts ?? { cards: 0, bills: 0, debts: inputs.committed }
  const incomeSource = inputs.income > 0 ? 'planned' : profileIncome > 0 ? 'profile' : 'none'
  const income = incomeSource === 'planned' ? inputs.income : incomeSource === 'profile' ? profileIncome : 0
  return { month: inputs.month, total: inputs.committed, parts, income, incomeSource, pct: income > 0 ? Math.round((inputs.committed / income) * 100) : null }
}
