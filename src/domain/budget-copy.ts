import { monthsBetween, shiftMonth } from './dates'
import type { Budget } from './schemas'

export type CopySpan = 'next' | 'next3' | 'next6' | 'year'

/** Months a budget is copied to, after `month`: the next 1, 3 or 6, or the rest of `month`'s year (empty in December). */
export function copyTargets(month: string, span: CopySpan): string[] {
  const first = shiftMonth(month, 1)
  if (span === 'year') {
    const end = `${month.slice(0, 4)}-12`
    return first > end ? [] : monthsBetween(first, end)
  }
  const count = span === 'next' ? 1 : span === 'next3' ? 3 : 6
  return monthsBetween(first, shiftMonth(month, count))
}

/**
 * Copies every category budget of `source` onto each target month. Targets end up equal to the source:
 * their previous values are replaced, and categories without a budget in the source are cleared.
 */
export function planBudgetCopy(
  budgets: readonly Pick<Budget, 'id' | 'month' | 'category_id' | 'planned_minor'>[],
  source: string,
  targets: readonly string[],
): { remove: string[]; create: Pick<Budget, 'month' | 'category_id' | 'planned_minor'>[] } {
  const from = budgets.filter((b) => b.month === source && b.planned_minor > 0)
  const into = new Set(targets.filter((m) => m !== source))
  return {
    remove: budgets.filter((b) => into.has(b.month)).map((b) => b.id),
    create: [...into].flatMap((month) => from.map((b) => ({ month, category_id: b.category_id, planned_minor: b.planned_minor }))),
  }
}
