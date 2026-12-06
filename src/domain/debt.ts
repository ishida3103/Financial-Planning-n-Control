import { addMonths, format, parseISO } from 'date-fns'
import type { Debt } from './schemas'

export interface Installment {
  number: number
  due_date: string
  payment_minor: number
  interest_minor: number
  amortization_minor: number
  balance_after_minor: number
}

type Terms = Pick<Debt, 'principal_minor' | 'monthly_rate_ppm' | 'installments' | 'system' | 'first_due_date' | 'extra_payments'>

const roundHalfUp = (x: number) => Math.round(x)

/**
 * Amortization schedule (RF-48). Price: fixed payment PMT = P·i / (1 − (1+i)^−n). SAC: fixed amortization.
 * Extra payments (RF-49) reduce the balance on their date and the remaining installments are recomputed
 * for the same remaining term (smaller installments). The last installment absorbs rounding so the
 * final balance is exactly zero.
 */
export function schedule(debt: Terms): Installment[] {
  const i = debt.monthly_rate_ppm / 1_000_000
  const extras = [...debt.extra_payments].sort((a, b) => a.date.localeCompare(b.date))
  const rows: Installment[] = []
  let balance = debt.principal_minor
  let payment = 0
  let amortizationSac = 0
  const recompute = (remaining: number) => {
    if (debt.system === 'price') payment = i === 0 ? balance / remaining : (balance * i) / (1 - Math.pow(1 + i, -remaining))
    else amortizationSac = balance / remaining
  }
  recompute(debt.installments)
  let extraIndex = 0
  for (let n = 1; n <= debt.installments && balance > 0; n++) {
    const due = format(addMonths(parseISO(debt.first_due_date), n - 1), 'yyyy-MM-dd')
    let changed = false
    while (extraIndex < extras.length && extras[extraIndex].date <= due) {
      balance = Math.max(0, balance - extras[extraIndex].amount_minor)
      extraIndex++
      changed = true
    }
    if (balance === 0) break
    if (changed) recompute(debt.installments - n + 1)
    const interest = roundHalfUp(balance * i)
    let amortization = debt.system === 'price' ? roundHalfUp(payment) - interest : roundHalfUp(amortizationSac)
    if (n === debt.installments || amortization > balance) amortization = balance
    balance -= amortization
    rows.push({
      number: n,
      due_date: due,
      payment_minor: amortization + interest,
      interest_minor: interest,
      amortization_minor: amortization,
      balance_after_minor: balance,
    })
  }
  return rows
}

/**
 * Position (RF-49): `paidCount` installments registered as paid. Installments due before `today`
 * and not paid are overdue.
 */
export function debtStatus(debt: Terms, paidCount: number, today: string) {
  const rows = schedule(debt)
  const paid = rows.slice(0, paidCount)
  const remaining = rows.slice(paidCount)
  const extras = debt.extra_payments.reduce((s, e) => s + e.amount_minor, 0)
  const balance = remaining.length ? remaining[0].balance_after_minor + remaining[0].amortization_minor : 0
  return {
    rows,
    paidCount: paid.length,
    remainingCount: remaining.length,
    overdueCount: remaining.filter((r) => r.due_date < today).length,
    balance_minor: balance,
    left_to_pay_minor: remaining.reduce((s, r) => s + r.payment_minor, 0),
    paid_minor: paid.reduce((s, r) => s + r.payment_minor, 0) + extras,
    next: remaining[0] ?? null,
  }
}

/** Installments paid: those paid before Trilha plus realized lançamentos linked to the debt. */
export function debtPaidCount(debt: Pick<Debt, 'id' | 'paid_before' | 'installments'>, txs: readonly { debt_id: string | null; status: string }[]): number {
  return Math.min(debt.installments, debt.paid_before + txs.filter((t) => t.debt_id === debt.id && t.status === 'done').length)
}
