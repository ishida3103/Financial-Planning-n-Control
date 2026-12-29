import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { repositories } from '@/data'
import { useCollection } from '@/data/hooks'
import { currentMonth, monthStart, shiftMonth } from '@/domain/dates'
import { missingOccurrences, plannedDrift, plannedFields } from '@/domain/recurrence'
import type { Transaction } from '@/domain/schemas'

/** Unique key of a recurrence's lançamento (constraint `transactions_recurrence_occurrence_key`). */
export const RECURRENCE_OCCURRENCE_KEY = ['recurrence_id', 'date'] as const

/**
 * Creates the planned lançamentos of every active recurrence from the start of the current month
 * to the end of the next one (RF-54). Idempotent: keyed by recurrence id + date.
 * Planned rows already created follow later edits of their rule (e.g. moved from an account to a card).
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
      const card = cards.find((c) => c.id === r.card_id)
      for (const date of missingOccurrences(r, txs, start, to)) {
        inputs.push({ ...plannedFields(r, card, date), status: 'planned', date, recurrence_id: r.id })
      }
    }
    const drift = plannedDrift(rules, cards, txs, from)
    if (!inputs.length && !drift.length) return
    running.current = true
    Promise.all([
      // Another tab or device may have created the same occurrence meanwhile: the unique key skips it.
      inputs.length ? repositories.transactions.createMany(inputs as never, { ignoreConflictsOn: RECURRENCE_OCCURRENCE_KEY }) : null,
      ...drift.map((d) => repositories.transactions.update(d.id, d.patch)),
    ])
      .then(() => client.invalidateQueries({ queryKey: ['transactions'] }))
      .finally(() => {
        running.current = false
      })
  }, [rules, txs, cards, client])
}
