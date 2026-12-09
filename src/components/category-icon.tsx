import {
  Baby,
  Banknote,
  Beer,
  Bike,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Car,
  Coffee,
  Coins,
  CreditCard,
  Dog,
  Droplet,
  Dumbbell,
  Film,
  Flame,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  Hammer,
  HandCoins,
  HandHeart,
  HeartPulse,
  Hotel,
  House,
  Landmark,
  Laptop,
  Luggage,
  Music,
  Package,
  PartyPopper,
  PiggyBank,
  Pill,
  Pizza,
  Plane,
  Plus,
  Receipt,
  Repeat,
  Scissors,
  Shield,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sparkles,
  Stethoscope,
  Store,
  Tag,
  TrainFront,
  TrendingUp,
  Tv,
  Users,
  Utensils,
  Wallet,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'

/**
 * Icons offered when creating a category, grouped by theme in the picker order.
 * Keys are stored on the category, so existing keys must never be renamed or removed.
 */
export const CATEGORY_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  // Originais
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
  // Moradia e contas da casa
  'building-2': { icon: Building2, label: 'Condomínio' },
  zap: { icon: Zap, label: 'Luz' },
  droplet: { icon: Droplet, label: 'Água' },
  flame: { icon: Flame, label: 'Gás' },
  wifi: { icon: Wifi, label: 'Internet' },
  smartphone: { icon: Smartphone, label: 'Celular' },
  sofa: { icon: Sofa, label: 'Móveis' },
  wrench: { icon: Wrench, label: 'Manutenção' },
  hammer: { icon: Hammer, label: 'Reforma' },
  // Transporte
  car: { icon: Car, label: 'Carro' },
  fuel: { icon: Fuel, label: 'Combustível' },
  'train-front': { icon: TrainFront, label: 'Metrô e trem' },
  bike: { icon: Bike, label: 'Bicicleta' },
  // Alimentação
  coffee: { icon: Coffee, label: 'Café' },
  pizza: { icon: Pizza, label: 'Lanches' },
  beer: { icon: Beer, label: 'Bebidas' },
  // Compras e cuidados pessoais
  'shopping-bag': { icon: ShoppingBag, label: 'Compras' },
  store: { icon: Store, label: 'Loja' },
  package: { icon: Package, label: 'Compras online' },
  shirt: { icon: Shirt, label: 'Roupas' },
  scissors: { icon: Scissors, label: 'Cabelo e beleza' },
  sparkles: { icon: Sparkles, label: 'Cuidados pessoais' },
  gift: { icon: Gift, label: 'Presentes' },
  // Saúde e bem-estar
  pill: { icon: Pill, label: 'Farmácia' },
  stethoscope: { icon: Stethoscope, label: 'Médico' },
  dumbbell: { icon: Dumbbell, label: 'Academia' },
  // Família e pets
  users: { icon: Users, label: 'Família' },
  baby: { icon: Baby, label: 'Filhos' },
  dog: { icon: Dog, label: 'Pet' },
  // Lazer
  tv: { icon: Tv, label: 'Streaming' },
  film: { icon: Film, label: 'Cinema' },
  music: { icon: Music, label: 'Música' },
  'gamepad-2': { icon: Gamepad2, label: 'Jogos' },
  'book-open': { icon: BookOpen, label: 'Livros' },
  laptop: { icon: Laptop, label: 'Tecnologia' },
  // Viagem
  luggage: { icon: Luggage, label: 'Bagagem' },
  hotel: { icon: Hotel, label: 'Hospedagem' },
  // Dinheiro e trabalho
  briefcase: { icon: Briefcase, label: 'Trabalho' },
  banknote: { icon: Banknote, label: 'Dinheiro' },
  coins: { icon: Coins, label: 'Moedas' },
  'piggy-bank': { icon: PiggyBank, label: 'Poupança' },
  'credit-card': { icon: CreditCard, label: 'Cartão' },
  'hand-coins': { icon: HandCoins, label: 'Empréstimo' },
  receipt: { icon: Receipt, label: 'Contas e boletos' },
  landmark: { icon: Landmark, label: 'Impostos e banco' },
  shield: { icon: Shield, label: 'Seguro' },
  'hand-heart': { icon: HandHeart, label: 'Doações' },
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
      style={{ backgroundColor: `color-mix(in srgb, ${color} 16%, var(--tile-base))`, color }}
    >
      <Icon className={glyph} strokeWidth={2.25} style={{ color: `color-mix(in srgb, ${color} 75%, var(--glyph-mix))` }} />
    </span>
  )
}
