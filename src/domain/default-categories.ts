import type { CategoryKind } from './schemas'

/**
 * Starter categories (pt-BR) created with each new profile.
 * Colors follow the validated categorical order (see components/category-colors.ts), assigned in order per kind.
 * Only 7 distinct hues exist: further categories take the neutral "outros" gray, and charts fold
 * everything past the 7 largest into "Outros" (dataviz rule: never generate an 8th hue).
 */
export const DEFAULT_CATEGORIES: { name: string; kind: CategoryKind; color: string; icon: string }[] = [
  { name: 'Moradia', kind: 'expense', color: '#257de0', icon: 'house' },
  { name: 'Mercado', kind: 'expense', color: '#f47230', icon: 'shopping-cart' },
  { name: 'Restaurantes', kind: 'expense', color: '#00b894', icon: 'utensils' },
  { name: 'Transporte', kind: 'expense', color: '#f2a600', icon: 'bus' },
  { name: 'Lazer', kind: 'expense', color: '#ee7fac', icon: 'party-popper' },
  { name: 'Saúde', kind: 'expense', color: '#6a4ce2', icon: 'heart-pulse' },
  { name: 'Assinaturas', kind: 'expense', color: '#a1662f', icon: 'repeat' },
  { name: 'Viagens', kind: 'expense', color: '#6b7280', icon: 'plane' },
  { name: 'Educação', kind: 'expense', color: '#6b7280', icon: 'graduation-cap' },
  { name: 'Salário', kind: 'income', color: '#257de0', icon: 'wallet' },
  { name: 'Rendimentos', kind: 'income', color: '#f47230', icon: 'trending-up' },
  { name: 'Outros ganhos', kind: 'income', color: '#6b7280', icon: 'plus' },
]
