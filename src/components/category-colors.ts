/**
 * Categorical palette (dataviz reference order without red and green, which are reserved
 * for overspend and positive values; validated on white).
 * Slots are assigned to categories in this order and never cycled; light slots
 * sit below 3:1 on white, so a category color is always shown next to its name.
 */
export const CATEGORY_PALETTE = [
  { slot: 1, hex: '#257de0', name: 'Azul' },
  { slot: 2, hex: '#f47230', name: 'Laranja' },
  { slot: 3, hex: '#00b894', name: 'Água' },
  { slot: 4, hex: '#f2a600', name: 'Amarelo' },
  { slot: 5, hex: '#ee7fac', name: 'Rosa' },
  { slot: 6, hex: '#6a4ce2', name: 'Violeta' },
  { slot: 7, hex: '#a1662f', name: 'Caramelo' },
  { slot: 8, hex: '#6b7280', name: 'Cinza (outros)' },
] as const
