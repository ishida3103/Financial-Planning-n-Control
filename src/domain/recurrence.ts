import { addDays, addMonths, addWeeks, addYears, format, getDate, parseISO } from 'date-fns'
import { dayOfMonth, toMonth } from './dates'
import type { Recurrence } from './schemas'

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
