import { differenceInCalendarDays, parseISO } from 'date-fns'
import type { Asset, AssetTrade } from './schemas'

export const QTY = 100_000_000 // quantity ×1e8
export const PRICE = 10_000 // price in minor units ×1e4

export interface Position {
  quantity_e8: number
  /** Money put in minus money taken out at average cost (minor units). */
  invested_minor: number
  current_minor: number
  income_minor: number
  realized_minor: number
}

export interface Indexes {
  /** Annual CDI, ppm (10,65% a.a. → 106_500). */
  cdi_annual_ppm: number
  /** Annual IPCA, ppm. */
  ipca_annual_ppm: number
  /** Annual Selic (meta), ppm. */
  selic_annual_ppm: number
}

/** Compound an amount for `days` calendar days at an annual rate, using business-day basis 252 (≈ days × 252/365). */
export function compound(amountMinor: number, annualRate: number, days: number): number {
  if (days <= 0) return amountMinor
  const businessDays = (days * 252) / 365
  return Math.round(amountMinor * Math.pow(1 + annualRate, businessDays / 252))
}

/** Annual rate of a fixed-income asset (RF-28): % do CDI, prefixado, IPCA + spread or Selic + spread (Tesouro Selic). */
export function fixedIncomeRate(asset: Pick<Asset, 'fixed_index' | 'fixed_rate_ppm'>, idx: Indexes): number {
  const rate = (asset.fixed_rate_ppm ?? 0) / 1_000_000
  switch (asset.fixed_index) {
    case 'cdi':
      return (idx.cdi_annual_ppm / 1_000_000) * rate
    case 'pre':
      return rate
    case 'ipca':
      return (1 + idx.ipca_annual_ppm / 1_000_000) * (1 + rate) - 1
    case 'selic':
      return (1 + idx.selic_annual_ppm / 1_000_000) * (1 + rate) - 1
    default:
      return 0
  }
}

/**
 * Position of an asset at `today` (RF-13). Market assets: quantity × last price, average-cost basis.
 * Fixed income: each buy compounds from its date; sells reduce the balance at current value.
 */
export function position(asset: Asset, trades: readonly AssetTrade[], today: string, idx: Indexes): Position {
  const own = trades.filter((t) => t.asset_id === asset.id && t.date <= today).sort((a, b) => a.date.localeCompare(b.date))
  let quantity = 0
  let invested = 0
  let income = 0
  let realized = 0
  if (asset.asset_class === 'fixed_income') {
    const rate = fixedIncomeRate(asset, idx)
    let value = 0
    let last = own[0]?.date ?? today
    for (const t of own) {
      value = compound(value, rate, differenceInCalendarDays(parseISO(t.date), parseISO(last)))
      last = t.date
      if (t.kind === 'buy') {
        value += t.amount_minor
        invested += t.amount_minor
      } else if (t.kind === 'sell') {
        const share = value > 0 ? Math.min(1, t.amount_minor / value) : 0
        const cost = Math.round(invested * share)
        realized += t.amount_minor - cost
        invested -= cost
        value -= t.amount_minor
      } else income += t.amount_minor
    }
    value = compound(value, rate, differenceInCalendarDays(parseISO(today), parseISO(last)))
    return { quantity_e8: 0, invested_minor: invested, current_minor: Math.max(0, value), income_minor: income, realized_minor: realized }
  }
  for (const t of own) {
    if (t.kind === 'buy') {
      quantity += t.quantity_e8
      invested += t.amount_minor
    } else if (t.kind === 'sell') {
      const cost = quantity > 0 ? Math.round((invested * t.quantity_e8) / quantity) : 0
      realized += t.amount_minor - cost
      invested -= cost
      quantity -= t.quantity_e8
    } else income += t.amount_minor
  }
  const current = asset.price_micros === null ? invested : Math.round((quantity / QTY) * (asset.price_micros / PRICE))
  return { quantity_e8: quantity, invested_minor: invested, current_minor: current, income_minor: income, realized_minor: realized }
}

/** Return = (current + income + realized − invested) / invested. */
export function returnRate(p: Position): number | null {
  if (p.invested_minor <= 0) return null
  return (p.current_minor + p.income_minor + p.realized_minor - p.invested_minor) / p.invested_minor
}

/** CDI accumulated over a period, for comparison (RF-30). */
export function cdiOver(days: number, idx: Indexes): number {
  return Math.pow(1 + idx.cdi_annual_ppm / 1_000_000, (days * 252) / 365 / 252) - 1
}

export const ASSET_CLASS_LABEL: Record<Asset['asset_class'], string> = {
  fixed_income: 'Renda fixa',
  stock: 'Ações',
  reit: 'FIIs',
  etf: 'ETFs',
  bdr: 'BDRs',
  crypto: 'Cripto',
  fund: 'Fundos',
  international: 'Internacional',
}

/** "10,5" → quantity_e8; accepts up to 8 decimals. */
export function parseQuantity(text: string): number | null {
  const m = /^\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,8}))?\s*$/.exec(text)
  if (!m) return null
  return Number(m[1].replace(/\./g, '')) * QTY + Number((m[2] ?? '').padEnd(8, '0'))
}

export const formatQuantity = (q: number) => (q / QTY).toLocaleString('pt-BR', { maximumFractionDigits: 8 })
