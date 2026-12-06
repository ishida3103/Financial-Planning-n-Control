import {
  ArrowLeftRight,
  BarChart3,
  CreditCard,
  Gift,
  Landmark,
  LayoutDashboard,
  LineChart,
  PiggyBank,
  Plane,
  Repeat,
  Settings,
  Tags,
  Target,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** MVP phase that delivers the screen (PRD §14); 0 = available now. */
  phase: number
  feature: string
}

export const NAV_GROUPS: { title: string | null; items: NavItem[] }[] = [
  { title: null, items: [{ to: '/', label: 'Painel', icon: LayoutDashboard, phase: 0, feature: 'F-07' }] },
  {
    title: 'Dia a dia',
    items: [
      { to: '/lancamentos', label: 'Lançamentos', icon: ArrowLeftRight, phase: 1, feature: 'F-01' },
      { to: '/contas', label: 'Contas', icon: Wallet, phase: 0, feature: 'F-09' },
      { to: '/cartoes', label: 'Cartões', icon: CreditCard, phase: 1, feature: 'F-11' },
      { to: '/recorrencias', label: 'Recorrências', icon: Repeat, phase: 1, feature: 'F-15' },
      { to: '/categorias', label: 'Categorias', icon: Tags, phase: 0, feature: 'F-08' },
    ],
  },
  {
    title: 'Planejamento',
    items: [
      { to: '/orcamento', label: 'Orçamento', icon: Target, phase: 2, feature: 'F-03' },
      { to: '/desejos', label: 'Desejos e cenários', icon: Gift, phase: 2, feature: 'F-04 · F-06' },
      { to: '/relatorios', label: 'Relatórios', icon: BarChart3, phase: 2, feature: 'F-03' },
    ],
  },
  {
    title: 'Patrimônio',
    items: [
      { to: '/investimentos', label: 'Investimentos', icon: LineChart, phase: 3, feature: 'F-02' },
      { to: '/metas', label: 'Cofrinhos e metas', icon: PiggyBank, phase: 3, feature: 'F-10' },
      { to: '/dividas', label: 'Financiamentos', icon: Landmark, phase: 3, feature: 'F-12' },
    ],
  },
  {
    title: 'Juntos',
    items: [
      { to: '/grupos', label: 'Grupos', icon: Users, phase: 4, feature: 'F-05' },
      { to: '/viagens', label: 'Viagens', icon: Plane, phase: 4, feature: 'F-13' },
    ],
  },
]

export const SETTINGS_ITEM: NavItem = {
  to: '/configuracoes',
  label: 'Configurações',
  icon: Settings,
  phase: 0,
  feature: 'F-18 · F-20',
}

export const ALL_NAV_ITEMS = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM]
