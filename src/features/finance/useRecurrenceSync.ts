import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { repositories } from '@/data'
import { useCollection } from '@/data/hooks'
import { currentMonth, monthStart, shiftMonth } from '@/domain/dates'
import { invoiceMonthFor } from '@/domain/ledger'
import { missingOccurrences } from '@/domain/recurrence'
import type { Transaction } from '@/domain/schemas'

/**
 * Creates the planned lançamentos of every active recurrence from the start of the current month
 * to the end of the next one (RF-54). Idempotent: keyed by recurrence id + date.
 */
export function useRecurrenceSync() {
  const { data: rules } = useCollection('recurrences')
  const { data: txs } = useCollection('transactions')
  const { data: cards } = useCollection('cards')
  const running = useRef(false)
  const client = useQueryClient()

  useEffect(() => {
    if (!rules || !txs || !cards || running.current) return
    const from = monthStart(currentMonth())
    const to = `${shiftMonth(currentMonth(), 1)}-31`
    const inputs: Partial<Transaction>[] = []
    for (const r of rules) {
      const start = r.start_date > from ? r.start_date : from
      for (const date of missingOccurrences(r, txs, start, to)) {
        const card = cards.find((c) => c.id === r.card_id)
        inputs.push({
          kind: r.kind,
          status: 'planned',
          date,
          description: r.description,
          amount_minor: r.amount_minor,
          currency: r.currency,
          account_id: card ? null : r.account_id,
          card_id: card ? card.id : null,
          invoice_month: card ? invoiceMonthFor(card, date) : null,
          category_id: r.category_id,
          recurrence_id: r.id,
          group_id: r.group_id,
        })
      }
    }
    if (!inputs.length) return
    running.current = true
    repositories.transactions
      .createMany(inputs as never)
      .then(() => client.invalidateQueries({ queryKey: ['transactions'] }))
      .finally(() => {
        running.current = false
      })
  }, [rules, txs, cards, client])
}
