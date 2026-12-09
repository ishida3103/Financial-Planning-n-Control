import { describe, expect, it } from 'vitest'
import { tripTotals } from './trip'

describe('tripTotals', () => {
  it('counts pending planned items against the budget without calling them spent', () => {
    const t = tripTotals(100_000, [{ id: 'hotel', amount_minor: 40_000, transaction_ids: [] }], [])
    expect(t.spent).toBe(0)
    expect(t.planned).toBe(40_000)
    expect(t.pending).toBe(40_000)
    expect(t.left).toBe(60_000)
    expect(t.items.get('hotel')).toEqual({ done: false, actual: null })
  })

  it('an efetivado item uses the real value, not the planned one', () => {
    const t = tripTotals(
      100_000,
      [
        { id: 'hotel', amount_minor: 40_000, transaction_ids: ['tx1'] },
        { id: 'passeio', amount_minor: 10_000, transaction_ids: [] },
      ],
      [
        { id: 'tx1', value: 45_000 },
        { id: 'tx2', value: 5_000 },
      ],
    )
    expect(t.spent).toBe(50_000)
    expect(t.pending).toBe(10_000)
    expect(t.unplanned).toBe(5_000)
    expect(t.left).toBe(40_000)
    expect(t.items.get('hotel')).toEqual({ done: true, actual: 45_000 })
  })

  it('sums installments and returns to pending when the lançamentos are gone', () => {
    const items = [{ id: 'voo', amount_minor: 30_000, transaction_ids: ['p1', 'p2'] }]
    expect(tripTotals(0, items, [{ id: 'p1', value: 15_000 }, { id: 'p2', value: 15_000 }]).items.get('voo')).toEqual({ done: true, actual: 30_000 })
    const gone = tripTotals(0, items, [])
    expect(gone.items.get('voo')?.done).toBe(false)
    expect(gone.pending).toBe(30_000)
  })

  it('leaves lançamentos without a rate out of the totals', () => {
    const t = tripTotals(0, [{ id: 'a', amount_minor: 1, transaction_ids: ['x'] }], [{ id: 'x', value: null }])
    expect(t.missing).toBe(1)
    expect(t.spent).toBe(0)
    expect(t.items.get('a')).toEqual({ done: true, actual: null })
  })
})
