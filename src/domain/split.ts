import { allocate, type Money } from './money'

export const FULL_SHARE_BPS = 10_000

export interface MemberShare {
  id: string
  share: Money
}

/** Shares are basis points (1% = 100 bps) and must add up to exactly 100%. */
export function validateShares(bps: readonly number[]): boolean {
  return (
    bps.length > 0 &&
    bps.every((b) => Number.isInteger(b) && b >= 0) &&
    bps.reduce((a, b) => a + b, 0) === FULL_SHARE_BPS
  )
}

/** Proportional to each member's income; equal parts when nobody has income registered. */
export function splitByIncome(
  total: Money,
  members: readonly { id: string; incomeMinor: number }[],
): MemberShare[] {
  const incomes = members.map((m) => Math.max(0, m.incomeMinor))
  const weights = incomes.some((i) => i > 0) ? incomes : incomes.map(() => 1)
  return allocate(total, weights).map((share, i) => ({ id: members[i].id, share }))
}

/** Custom percentage per member (group split rule "custom"). */
export function splitByShares(
  total: Money,
  members: readonly { id: string; shareBps: number }[],
): MemberShare[] {
  if (!validateShares(members.map((m) => m.shareBps))) {
    throw new RangeError('As partes do grupo precisam somar exatamente 100%.')
  }
  return allocate(
    total,
    members.map((m) => m.shareBps),
  ).map((share, i) => ({ id: members[i].id, share }))
}

/**
 * Settle-up (acerto de contas): who pays whom so everyone ends up paying exactly their share.
 * `balances` = paid − share per member (positive = should receive). Greedy: biggest debtor pays biggest creditor,
 * which keeps the number of transfers at most n − 1.
 */
export function settle(balances: ReadonlyMap<string, number>): { from: string; to: string; amount_minor: number }[] {
  const debtors = [...balances].filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }))
  const creditors = [...balances].filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }))
  debtors.sort((a, b) => b.v - a.v)
  creditors.sort((a, b) => b.v - a.v)
  const out: { from: string; to: string; amount_minor: number }[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v)
    if (amount > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount_minor: amount })
    debtors[i].v -= amount
    creditors[j].v -= amount
    if (debtors[i].v === 0) i++
    if (creditors[j].v === 0) j++
  }
  return out
}
