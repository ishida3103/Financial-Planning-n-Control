/**
 * Colors for charts and data marks, as CSS custom properties from src/index.css.
 * SVG presentation attributes, inline styles and color-mix() all accept var(),
 * so charts follow the design tokens instead of repeating hex values.
 */
export const CAT = {
  1: 'var(--cat-1)',
  2: 'var(--cat-2)',
  3: 'var(--cat-3)',
  4: 'var(--cat-4)',
  5: 'var(--cat-5)',
  6: 'var(--cat-6)',
  7: 'var(--cat-7)',
  other: 'var(--cat-other)',
} as const

export const CHART = {
  /** Single-entity series (balance): Ledger Green. */
  series: 'var(--primary)',
  gridline: 'var(--chart-gridline)',
  reference: 'var(--chart-reference)',
  tick: 'var(--muted-foreground)',
  label: 'var(--foreground)',
  surface: 'var(--card)',
  cursorFill: 'var(--muted)',
} as const

/** 135° red hatch for spending over the plan (paired with a sentence, never alone). */
export const OVERSPEND_HATCH = 'repeating-linear-gradient(135deg, var(--negative) 0 5px, var(--hatch-light) 5px 8px)'
