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
