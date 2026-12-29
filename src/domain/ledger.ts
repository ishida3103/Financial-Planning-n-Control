import { dayOfMonth, shiftMonth, toMonth } from './dates'
import { allocate, money } from './money'
import type { Account, Card, Goal, Transaction } from './schemas'

type Tx = Pick<
  Transaction,
  | 'kind'
  | 'status'
  | 'date'
  | 'amount_minor'
  | 'account_id'
  | 'card_id'
  | 'invoice_month'
  | 'to_account_id'
  | 'to_amount_minor'
  | 'to_card_id'
  | 'to_goal_id'
  | 'from_goal_id'
>

/**
 * Invoice a card purchase belongs to (RF-46). The invoice is named after the month it closes:
 * a purchase on or before the closing day joins this month's invoice, after it the next one.
 */
export function invoiceMonthFor(card: Pick<Card, 'closing_day'>, purchaseDate: string): string {
  const month = toMonth(purchaseDate)
  const closing = dayOfMonth(month, card.closing_day)
  return purchaseDate <= closing ? month : shiftMonth(month, 1)
}

/** Due date of an invoice: due day in the closing month, or the next month when due ≤ closing. */
export function invoiceDueDate(card: Pick<Card, 'closing_day' | 'due_day'>, invoiceMonth: string): string {
  const dueMonth = card.due_day > card.closing_day ? invoiceMonth : shiftMonth(invoiceMonth, 1)
  return dayOfMonth(dueMonth, card.due_day)
}

export function invoiceClosingDate(card: Pick<Card, 'closing_day'>, invoiceMonth: string): string {
  return dayOfMonth(invoiceMonth, card.closing_day)
}

/** Splits a purchase in installments: equal parts, the cent leftover on the last one; one per invoice. */
export function splitInstallments(
  totalMinor: number,
  count: number,
  firstInvoiceMonth: string,
): { number: number; amount_minor: number; invoice_month: string }[] {
  const parts = allocate(money(totalMinor, 'BRL'), Array.from({ length: count }, () => 1))
  return parts.map((p, i) => ({ number: i + 1, amount_minor: p.amountMinor, invoice_month: shiftMonth(firstInvoiceMonth, i) }))
}

const counts = (t: Tx, upTo?: string) => t.status === 'done' && (!upTo || t.date <= upTo)

/** Account balance = opening + incomes − expenses ± transfers (RF-01, RF-08). Planned rows don't move money. */
export function accountBalance(account: Pick<Account, 'id' | 'opening_balance_minor' | 'opening_date'>, txs: readonly Tx[], upTo?: string): number {
  let balance = account.opening_balance_minor
  for (const t of txs) {
    if (!counts(t, upTo) || t.date < account.opening_date) continue
    if (t.kind === 'income' && t.account_id === account.id) balance += t.amount_minor
    if (t.kind === 'expense' && t.account_id === account.id && !t.card_id) balance -= t.amount_minor
    if (t.kind === 'transfer') {
      if (t.account_id === account.id) balance -= t.amount_minor
      if (t.to_account_id === account.id) balance += t.to_amount_minor ?? t.amount_minor
    }
  }
  return balance
}

/** Card invoice: purchases on that invoice (planned installments included) and payments made to the card. */
export function invoiceSummary(cardId: string, invoiceMonth: string, txs: readonly Tx[]) {
  let purchases = 0
  for (const t of txs) if (t.kind === 'expense' && t.card_id === cardId && t.invoice_month === invoiceMonth) purchases += t.amount_minor
  let paid = 0
  for (const t of txs)
    if (t.kind === 'transfer' && t.status === 'done' && t.to_card_id === cardId && t.invoice_month === invoiceMonth) paid += t.to_amount_minor ?? t.amount_minor
  return { purchases, paid, open: purchases - paid }
}

const invoiceKey = (cardId: string, invoiceMonth: string) => `${cardId}:${invoiceMonth}`

/** Invoices (`card:month`) with something left to pay: purchases minus payments made to that invoice. */
export function openInvoices(txs: readonly Tx[]): Set<string> {
  const left = new Map<string, number>()
  const add = (key: string, minor: number) => left.set(key, (left.get(key) ?? 0) + minor)
  for (const t of txs) {
    if (t.kind === 'expense' && t.card_id && t.invoice_month) add(invoiceKey(t.card_id, t.invoice_month), t.amount_minor)
    if (t.kind === 'transfer' && t.status === 'done' && t.to_card_id && t.invoice_month)
      add(invoiceKey(t.to_card_id, t.invoice_month), -(t.to_amount_minor ?? t.amount_minor))
  }
  return new Set([...left].filter(([, minor]) => minor > 0).map(([key]) => key))
}

/**
 * A card purchase already made whose invoice is still open (unpaid or partly paid): "pendente".
 * It is spending of its invoice month, but no money has left an account yet — that happens with the payment.
 */
export function isPendingCardCharge(t: Pick<Tx, 'kind' | 'status' | 'card_id' | 'invoice_month'>, open: ReadonlySet<string>): boolean {
  return t.kind === 'expense' && t.status === 'done' && !!t.card_id && !!t.invoice_month && open.has(invoiceKey(t.card_id, t.invoice_month))
}

/** Limit in use = every purchase not yet paid, across all invoices (RF-47). */
export function cardUsedLimit(cardId: string, txs: readonly Tx[]): number {
  let used = 0
  for (const t of txs) {
    if (t.kind === 'expense' && t.card_id === cardId) used += t.amount_minor
    if (t.kind === 'transfer' && t.status === 'done' && t.to_card_id === cardId) used -= t.to_amount_minor ?? t.amount_minor
  }
  return Math.max(0, used)
}

/** Piggy bank balance: deposits (transfers into the goal) minus withdrawals. */
export function goalBalance(goal: Pick<Goal, 'id'>, txs: readonly Tx[]): number {
  let balance = 0
  for (const t of txs) {
    if (t.kind !== 'transfer' || t.status !== 'done') continue
    if (t.to_goal_id === goal.id) balance += t.amount_minor
    if (t.from_goal_id === goal.id) balance -= t.amount_minor
  }
  return balance
}

/** Monthly amount still needed to reach the goal by its due date (RF-44). */
export function goalMonthlyNeeded(target: number, saved: number, today: string, dueDate: string | null): number | null {
  if (!dueDate) return null
  const remaining = target - saved
  if (remaining <= 0) return 0
  const months = (Number(dueDate.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(dueDate.slice(5, 7)) - Number(today.slice(5, 7))
  return Math.ceil(remaining / Math.max(1, months))
}
