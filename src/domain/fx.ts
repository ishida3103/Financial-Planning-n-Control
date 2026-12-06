import type { FxRate } from './schemas'
import { currencyDigits } from './money'

export const MICROS = 1_000_000

/**
 * Converts an amount in `currency` to BRL minor units (RF-58).
 * `brlMicros` is the BRL value of 1 unit of the currency ×1e6 (R$ 5,00 → 5_000_000).
 */
export function toBrlMinor(amountMinor: number, currency: string, brlMicros: number | null): number | null {
  if (currency === 'BRL') return amountMinor
  if (!brlMicros) return null
  const units = amountMinor / 10 ** currencyDigits(currency)
  return Math.round((units * brlMicros) / MICROS * 100)
}

/** Most recent quote on or before `date` (falls back to the oldest one after, then null). */
export function rateFor(rates: readonly Pick<FxRate, 'currency' | 'date' | 'brl_micros'>[], currency: string, date: string): number | null {
  if (currency === 'BRL') return MICROS
  const own = rates.filter((r) => r.currency === currency).sort((a, b) => a.date.localeCompare(b.date))
  if (!own.length) return null
  const before = own.filter((r) => r.date <= date)
  return (before.length ? before[before.length - 1] : own[0]).brl_micros
}

/** pt-BR text "5,1234" → micros. */
export function parseRate(text: string): number | null {
  const m = /^\s*(\d+)(?:,(\d{1,6}))?\s*$/.exec(text.replace(/^R\$\s*/, ''))
  if (!m) return null
  const value = Number(m[1]) * MICROS + Number((m[2] ?? '').padEnd(6, '0'))
  return value > 0 ? value : null
}

export const formatRate = (micros: number) =>
  (micros / MICROS).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
