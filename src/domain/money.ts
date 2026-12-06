/**
 * Exact money: integer amounts in the currency's minor unit (ADR-04).
 * Never do arithmetic on floats; convert at the UI boundary only.
 */
export interface Money {
  readonly amountMinor: number
  readonly currency: string
}

export function money(amountMinor: number, currency: string): Money {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError(`Valor inválido: ${amountMinor} não é um inteiro em unidades mínimas.`)
  }
  return { amountMinor, currency: currency.toUpperCase() }
}

const digitsCache = new Map<string, number>()

/** Number of minor-unit digits of a currency (BRL 2, JPY 0). */
export function currencyDigits(currency: string): number {
  const code = currency.toUpperCase()
  let digits = digitsCache.get(code)
  if (digits === undefined) {
    digits = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions()
      .maximumFractionDigits ?? 2
    digitsCache.set(code, digits)
  }
  return digits
}

const PT_BR_AMOUNT = /^(-)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?$/

/**
 * Parses a pt-BR amount ("1.234,56", "-80", "R$ 12,5") into exact minor units.
 * Returns null instead of rounding when the text has more decimals than the currency allows.
 */
export function parseAmount(text: string, currency: string): Money | null {
  const cleaned = text.replace(/[^\d.,-]/g, '')
  const match = PT_BR_AMOUNT.exec(cleaned)
  if (!match) return null
  const [, sign, intPart, fraction = ''] = match
  const digits = currencyDigits(currency)
  if (fraction.length > digits) return null
  const minorText = intPart.replace(/\./g, '') + fraction.padEnd(digits, '0')
  const value = Number(minorText)
  if (!Number.isSafeInteger(value)) return null
  return money(sign ? -value : value, currency)
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new TypeError(`Moedas diferentes: ${a.currency} e ${b.currency}. Converta antes de somar.`)
  }
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b)
  return money(a.amountMinor + b.amountMinor, a.currency)
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b)
  return money(a.amountMinor - b.amountMinor, a.currency)
}

export function negate(a: Money): Money {
  return money(-a.amountMinor, a.currency)
}

export function sum(values: readonly Money[], currency: string): Money {
  return values.reduce((acc, v) => add(acc, v), money(0, currency))
}

/**
 * Splits a total by weights. Every part is truncated toward zero and the
 * leftover goes to the last part, so the parts always add up to the total.
 */
export function allocate(total: Money, weights: readonly number[]): Money[] {
  if (weights.length === 0) throw new RangeError('Informe ao menos uma parte.')
  if (weights.some((w) => w < 0 || !Number.isFinite(w))) throw new RangeError('Pesos devem ser positivos.')
  const scale = 1_000_000
  const big = weights.map((w) => BigInt(Math.round(w * scale)))
  const totalWeight = big.reduce((a, b) => a + b, 0n)
  if (totalWeight === 0n) throw new RangeError('A soma dos pesos não pode ser zero.')
  const amount = BigInt(total.amountMinor)
  const parts = big.slice(0, -1).map((w) => (amount * w) / totalWeight)
  const allocated = parts.reduce((a, b) => a + b, 0n)
  parts.push(amount - allocated)
  return parts.map((p) => money(Number(p), total.currency))
}

export function splitEqually(total: Money, count: number): Money[] {
  if (!Number.isInteger(count) || count < 1) throw new RangeError('Número de partes inválido.')
  return allocate(total, Array.from({ length: count }, () => 1))
}

const formatters = new Map<string, Intl.NumberFormat>()

export function formatMoney(value: Money, locale = 'pt-BR'): string {
  const key = `${locale}|${value.currency}`
  let fmt = formatters.get(key)
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, { style: 'currency', currency: value.currency })
    formatters.set(key, fmt)
  }
  return fmt.format(value.amountMinor / 10 ** currencyDigits(value.currency))
}

/** Converts minor units to a plain decimal string for form inputs ("1234,56"). */
export function toInputString(value: Money): string {
  const digits = currencyDigits(value.currency)
  const negative = value.amountMinor < 0
  const abs = Math.abs(value.amountMinor).toString().padStart(digits + 1, '0')
  const intPart = digits ? abs.slice(0, -digits) : abs
  const frac = digits ? `,${abs.slice(-digits)}` : ''
  return `${negative ? '-' : ''}${intPart}${frac}`
}
