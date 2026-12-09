import { invoiceClosingDate, invoiceMonthFor } from './ledger'
import { missingOccurrences } from './recurrence'
import type { Card, Recurrence } from './schemas'

export interface ProjectedCharge {
  recurrence_id: string
  date: string
  invoice_month: string
  description: string
  amount_minor: number
  currency: string
  category_id: string | null
}

type Rule = Pick<
  Recurrence,
  'id' | 'kind' | 'description' | 'amount_minor' | 'currency' | 'card_id' | 'category_id' | 'frequency' | 'start_date' | 'end_date' | 'active'
> & { skipped_dates?: readonly string[] }

/**
 * Card charges of recurrences that have no lançamento yet (the sync only materializes two months
 * ahead), from `from` up to the closing of invoice `lastInvoice`. Each lands on the invoice its date
 * falls in, by the card's closing day. Rules without an end date fill every invoice of the horizon.
 */
export function projectedCardCharges(
  card: Pick<Card, 'id' | 'closing_day'>,
  rules: readonly Rule[],
  existing: readonly { recurrence_id: string | null; date: string }[],
  from: string,
  lastInvoice: string,
): ProjectedCharge[] {
  const to = invoiceClosingDate(card, lastInvoice)
  const out: ProjectedCharge[] = []
  for (const r of rules) {
    if (r.kind !== 'expense' || r.card_id !== card.id) continue
    for (const date of missingOccurrences(r, existing, from, to)) {
      out.push({
        recurrence_id: r.id,
        date,
        invoice_month: invoiceMonthFor(card, date),
        description: r.description,
        amount_minor: r.amount_minor,
        currency: r.currency,
        category_id: r.category_id,
      })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}
