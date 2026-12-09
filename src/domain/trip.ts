/**
 * Trip totals: planned spending (gastos planejados) versus real lançamentos.
 * All values are in the trip currency; a lançamento without a rate comes as `value: null`.
 */
export interface TripPlanItem {
  id: string
  amount_minor: number
  transaction_ids: readonly string[]
}

export interface TripTxValue {
  id: string
  value: number | null
}

export interface TripItemState {
  /** At least one linked lançamento still exists. */
  done: boolean
  /** Sum of the linked lançamentos in the trip currency (null when none could be converted). */
  actual: number | null
}

export interface TripTotals {
  /** Sum of every real lançamento of the trip (planned or not). */
  spent: number
  /** Lançamentos left out of `spent` for lack of a rate. */
  missing: number
  /** Sum of every planned item. */
  planned: number
  /** Planned items not yet efetivados. */
  pending: number
  /** Real spending that did not come from a planned item. */
  unplanned: number
  /** What is left of the budget after the real spending and the pending plan. */
  left: number
  items: Map<string, TripItemState>
}

export function tripTotals(budgetMinor: number, items: readonly TripPlanItem[], txs: readonly TripTxValue[]): TripTotals {
  const byId = new Map(txs.map((t) => [t.id, t.value]))
  let spent = 0
  let missing = 0
  for (const t of txs) {
    if (t.value === null) missing++
    else spent += t.value
  }

  const linked = new Set<string>()
  const states = new Map<string, TripItemState>()
  let planned = 0
  let pending = 0
  for (const item of items) {
    planned += item.amount_minor
    const ids = item.transaction_ids.filter((id) => byId.has(id))
    if (ids.length === 0) {
      pending += item.amount_minor
      states.set(item.id, { done: false, actual: null })
      continue
    }
    let actual: number | null = null
    for (const id of ids) {
      linked.add(id)
      const v = byId.get(id)
      if (v != null) actual = (actual ?? 0) + v
    }
    states.set(item.id, { done: true, actual })
  }

  let fromPlan = 0
  for (const id of linked) fromPlan += byId.get(id) ?? 0

  return { spent, missing, planned, pending, unplanned: spent - fromPlan, left: budgetMinor - spent - pending, items: states }
}
