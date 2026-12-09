import { addDays, addMonths, addWeeks, addYears, format, getDate, parseISO } from 'date-fns'
import { dayOfMonth, toMonth } from './dates'
import { invoiceMonthFor } from './ledger'
import type { Card, Recurrence, Transaction } from './schemas'

type Rule = Pick<Recurrence, 'frequency' | 'start_date' | 'end_date'>

/** Dates of a recurrence between `from` and `to` (inclusive). Monthly rules keep the start day, clamped per month. */
export function occurrences(rule: Rule, from: string, to: string): string[] {
  const out: string[] = []
  const start = parseISO(rule.start_date)
  const last = rule.end_date && rule.end_date < to ? rule.end_date : to
  const startDay = getDate(start)
  for (let i = 0; i < 5000; i++) {
    let date: string
    if (rule.frequency === 'monthly') date = dayOfMonth(toMonth(format(addMonths(start, i), 'yyyy-MM-dd')), startDay)
    else if (rule.frequency === 'yearly') date = format(addYears(start, i), 'yyyy-MM-dd')
    else if (rule.frequency === 'weekly') date = format(addWeeks(start, i), 'yyyy-MM-dd')
    else date = format(addDays(start, i), 'yyyy-MM-dd')
    if (date > last) break
    if (date >= from) out.push(date)
  }
  return out
}

/** Monthly cost of a rule, for subscription totals (RF-55). */
export function monthlyEquivalent(rule: Pick<Recurrence, 'frequency' | 'amount_minor'>): number {
  switch (rule.frequency) {
    case 'daily':
      return Math.round((rule.amount_minor * 365) / 12)
    case 'weekly':
      return Math.round((rule.amount_minor * 52) / 12)
    case 'monthly':
      return rule.amount_minor
    case 'yearly':
      return Math.round(rule.amount_minor / 12)
  }
}

type PlannedFields = Pick<
  Transaction,
  'kind' | 'description' | 'amount_minor' | 'currency' | 'account_id' | 'card_id' | 'invoice_month' | 'category_id' | 'group_id'
>

/** Fields a planned lançamento of `rule` on `date` must carry; card charges land on the invoice by closing day. */
export function plannedFields(
  rule: Pick<Recurrence, 'kind' | 'description' | 'amount_minor' | 'currency' | 'account_id' | 'card_id' | 'category_id' | 'group_id'>,
  card: Pick<Card, 'id' | 'closing_day'> | undefined,
  date: string,
): PlannedFields {
  return {
    kind: rule.kind,
    description: rule.description,
    amount_minor: rule.amount_minor,
    currency: rule.currency,
    account_id: card ? null : rule.account_id,
    card_id: card ? card.id : null,
    invoice_month: card ? invoiceMonthFor(card, date) : null,
    category_id: rule.category_id,
    group_id: rule.group_id,
  }
}

/**
 * Planned lançamentos (from `from` on) that no longer match their rule, e.g. after the rule moved from an
 * account to a card or changed value: returns the patch that realigns each one. Done rows are history and stay.
 */
export function plannedDrift(
  rules: readonly (Parameters<typeof plannedFields>[0] & Pick<Recurrence, 'id'>)[],
  cards: readonly Pick<Card, 'id' | 'closing_day'>[],
  txs: readonly (Pick<Transaction, 'id' | 'status' | 'date' | 'recurrence_id'> & PlannedFields)[],
  from: string,
): { id: string; patch: PlannedFields }[] {
  const out: { id: string; patch: PlannedFields }[] = []
  for (const t of txs) {
    if (t.status !== 'planned' || !t.recurrence_id || t.date < from) continue
    const rule = rules.find((r) => r.id === t.recurrence_id)
    if (!rule) continue
    const want = plannedFields(rule, cards.find((c) => c.id === rule.card_id), t.date)
    if ((Object.keys(want) as (keyof PlannedFields)[]).some((k) => (t[k] ?? null) !== want[k])) out.push({ id: t.id, patch: want })
  }
  return out
}

/**
 * Occurrences that still need a planned lançamento (RF-54): idempotent, keyed by recurrence id + date,
 * so opening the app twice never duplicates.
 */
export function missingOccurrences(
  rule: Rule & Pick<Recurrence, 'id' | 'active'> & { skipped_dates?: readonly string[] },
  existing: readonly { recurrence_id: string | null; date: string }[],
  from: string,
  to: string,
): string[] {
  if (!rule.active) return []
  const have = new Set([...existing.filter((t) => t.recurrence_id === rule.id).map((t) => t.date), ...(rule.skipped_dates ?? [])])
  return occurrences(rule, from, to).filter((d) => !have.has(d))
}
