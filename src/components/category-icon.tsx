import {
  Bus,
  GraduationCap,
  HeartPulse,
  House,
  PartyPopper,
  Plane,
  Plus,
  Repeat,
  ShoppingCart,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export const CATEGORY_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  house: { icon: House, label: 'Casa' },
  'shopping-cart': { icon: ShoppingCart, label: 'Carrinho' },
  utensils: { icon: Utensils, label: 'Talheres' },
  bus: { icon: Bus, label: 'Ônibus' },
  'party-popper': { icon: PartyPopper, label: 'Festa' },
  'heart-pulse': { icon: HeartPulse, label: 'Saúde' },
  repeat: { icon: Repeat, label: 'Recorrente' },
  plane: { icon: Plane, label: 'Avião' },
  'graduation-cap': { icon: GraduationCap, label: 'Estudo' },
  wallet: { icon: Wallet, label: 'Carteira' },
  'trending-up': { icon: TrendingUp, label: 'Rendimento' },
  plus: { icon: Plus, label: 'Mais' },
  tag: { icon: Tag, label: 'Etiqueta' },
}

/** Category mark: the color carries identity, the icon and the name carry meaning (never color alone). */
export function CategoryIcon({ icon, color, size = 'md' }: { icon: string; color: string; size?: 'sm' | 'md' }) {
  const Icon = CATEGORY_ICONS[icon]?.icon ?? Tag
  const box = size === 'sm' ? 'size-6' : 'size-8'
  const glyph = size === 'sm' ? 'size-3.5' : 'size-4'
  return (
    <span
      aria-hidden
      className={`${box} inline-flex shrink-0 items-center justify-center rounded-full`}
      style={{ backgroundColor: `color-mix(in srgb, ${color} 16%, white)`, color }}
    >
      <Icon className={glyph} strokeWidth={2.25} style={{ color: `color-mix(in srgb, ${color} 75%, black)` }} />
    </span>
  )
}
