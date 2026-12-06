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

/** pt-BR text "5,1234", "512.300,00" or "0" → micros. Zero is valid (a 0% rate); callers needing a positive value check it. */
export function parseRate(text: string): number | null {
  const m = /^\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,6}))?\s*$/.exec(text.replace(/^R\$\s*/, ''))
  if (!m) return null
  return Number(m[1].replace(/\./g, '')) * MICROS + Number((m[2] ?? '').padEnd(6, '0'))
}

export const formatRate = (micros: number) =>
  (micros / MICROS).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
