import { describe, expect, it } from 'vitest'
import {
  add,
  allocate,
  currencyDigits,
  formatMoney,
  money,
  parseAmount,
  splitEqually,
  subtract,
  sum,
} from './money'

describe('parseAmount', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,5', 123450],
    ['80', 8000],
    ['-80', -8000],
    ['0,01', 1],
    ['R$ 2.184,30', 218430],
    [' 12 ', 1200],
  ])('parses %s as %i centavos', (text, minor) => {
    expect(parseAmount(text, 'BRL')).toEqual(money(minor, 'BRL'))
  })

  it.each(['', 'abc', '1,234,5', '12,345', '1.2.3'])('rejects %s', (text) => {
    expect(parseAmount(text, 'BRL')).toBeNull()
  })

  it('respects currencies without decimals', () => {
    expect(parseAmount('1.500', 'JPY')).toEqual(money(1500, 'JPY'))
    expect(parseAmount('1,5', 'JPY')).toBeNull()
  })
})

describe('arithmetic', () => {
  it('adds and subtracts same-currency values', () => {
    expect(add(money(150, 'BRL'), money(50, 'BRL'))).toEqual(money(200, 'BRL'))
    expect(subtract(money(150, 'BRL'), money(200, 'BRL'))).toEqual(money(-50, 'BRL'))
  })

  it('refuses to mix currencies', () => {
    expect(() => add(money(1, 'BRL'), money(1, 'USD'))).toThrow(/moedas diferentes/i)
  })

  it('sums a list, returning zero for an empty list', () => {
    expect(sum([money(1, 'BRL'), money(2, 'BRL')], 'BRL')).toEqual(money(3, 'BRL'))
    expect(sum([], 'BRL')).toEqual(money(0, 'BRL'))
  })

  it('rejects non-integer minor units', () => {
    expect(() => money(1.5, 'BRL')).toThrow()
  })
})

describe('allocate', () => {
  it('splits R$ 10,00 in 3 with the leftover on the last part', () => {
    expect(splitEqually(money(1000, 'BRL'), 3).map((m) => m.amountMinor)).toEqual([333, 333, 334])
  })

  it('always sums exactly to the total', () => {
    const parts = allocate(money(100001, 'BRL'), [6000, 4000, 1])
    expect(parts.reduce((s, p) => s + p.amountMinor, 0)).toBe(100001)
  })

  it('splits proportionally', () => {
    expect(allocate(money(100000, 'BRL'), [6, 4]).map((m) => m.amountMinor)).toEqual([60000, 40000])
  })

  it('handles negative totals', () => {
    expect(splitEqually(money(-1000, 'BRL'), 3).map((m) => m.amountMinor)).toEqual([-333, -333, -334])
  })

  it('rejects empty or zero weights', () => {
    expect(() => allocate(money(100, 'BRL'), [])).toThrow()
    expect(() => allocate(money(100, 'BRL'), [0, 0])).toThrow()
  })
})

describe('formatting', () => {
  it('formats BRL and USD in pt-BR', () => {
    expect(formatMoney(money(218430, 'BRL'))).toBe('R$ 2.184,30')
    expect(formatMoney(money(-10000, 'USD'))).toBe('-US$ 100,00')
  })

  it('knows the minor digits of each currency', () => {
    expect(currencyDigits('BRL')).toBe(2)
    expect(currencyDigits('JPY')).toBe(0)
  })
})
