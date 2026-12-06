import { describe, expect, it } from 'vitest'
import { money } from './money'
import { splitByIncome, splitByShares, validateShares } from './split'

describe('splitByIncome (RF-35)', () => {
  it('splits R$ 1.000 between incomes of 6.000 and 4.000 as 600 / 400', () => {
    const result = splitByIncome(money(100000, 'BRL'), [
      { id: 'a', incomeMinor: 600000 },
      { id: 'b', incomeMinor: 400000 },
    ])
    expect(result).toEqual([
      { id: 'a', share: money(60000, 'BRL') },
      { id: 'b', share: money(40000, 'BRL') },
    ])
  })

  it('falls back to equal parts when nobody has income registered', () => {
    const result = splitByIncome(money(1000, 'BRL'), [
      { id: 'a', incomeMinor: 0 },
      { id: 'b', incomeMinor: 0 },
    ])
    expect(result.map((r) => r.share.amountMinor)).toEqual([500, 500])
  })
})

describe('splitByShares', () => {
  it('uses custom basis points', () => {
    const result = splitByShares(money(1000, 'BRL'), [
      { id: 'a', shareBps: 7000 },
      { id: 'b', shareBps: 3000 },
    ])
    expect(result.map((r) => r.share.amountMinor)).toEqual([700, 300])
  })

  it('refuses shares that do not add up to 100%', () => {
    expect(() =>
      splitByShares(money(1000, 'BRL'), [
        { id: 'a', shareBps: 7000 },
        { id: 'b', shareBps: 2000 },
      ]),
    ).toThrow(/100%/)
  })
})

describe('validateShares', () => {
  it('accepts exactly 10.000 bps and rejects the rest', () => {
    expect(validateShares([5000, 5000])).toBe(true)
    expect(validateShares([5000, 4999])).toBe(false)
    expect(validateShares([12000, -2000])).toBe(false)
  })
})

describe('RF-36 — acerto de contas do grupo', () => {
  it('quem pagou mais recebe a diferença dos outros', async () => {
    const { settle } = await import('./split')
    // A pagou 300, B 0, C 0; cada um deve 100
    const t = settle(new Map([['A', 200_00], ['B', -100_00], ['C', -100_00]]))
    expect(t).toEqual([
      { from: 'B', to: 'A', amount_minor: 100_00 },
      { from: 'C', to: 'A', amount_minor: 100_00 },
    ])
  })
  it('contas quites não geram transferências', async () => {
    const { settle } = await import('./split')
    expect(settle(new Map([['A', 0], ['B', 0]]))).toEqual([])
  })
})
