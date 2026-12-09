/**
 * Example dataset for the Painel while transactions, budgets and goals do not exist yet
 * (they arrive in the next MVP phases). The UI labels every use of it as "exemplo";
 * never present these numbers as the user's own. Every total is derived from its parts,
 * so the example obeys the same arithmetic the real data will.
 */
import type { Commitment } from '@/domain/plan'

const budget = [
  { name: 'Moradia', icon: 'house', color: '#257de0', spent: 320_000, planned: 320_000 },
  { name: 'Mercado', icon: 'shopping-cart', color: '#f47230', spent: 112_000, planned: 140_000 },
  { name: 'Restaurantes', icon: 'utensils', color: '#00b894', spent: 74_200, planned: 60_000 },
  { name: 'Transporte', icon: 'bus', color: '#f2a600', spent: 31_000, planned: 45_000 },
  { name: 'Lazer', icon: 'party-popper', color: '#ee7fac', spent: 28_000, planned: 50_000 },
  { name: 'Assinaturas', icon: 'repeat', color: '#a1662f', spent: 17_640, planned: 18_000 },
  { name: 'Viagens', icon: 'plane', color: '#6b7280', spent: 86_000, planned: 120_000 },
]

const accounts = [
  { name: 'Inter corrente', balance: 1_284_300 },
  { name: 'C6 conta global (em reais)', balance: 416_900 },
  { name: 'Nubank caixinha', balance: 862_000 },
  { name: 'Carteira', balance: 38_000 },
]

const investments = 15_830_855
const debts = [
  { name: 'Fatura Inter', balance: 218_430 },
  { name: 'Financiamento do carro', balance: 3_824_000 },
]

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0)
const accountsBalanceMinor = sum(accounts.map((a) => a.balance))
const debtMinor = sum(debts.map((d) => d.balance))

export const EXAMPLE = {
  accountsBalanceMinor,
  accountsCount: accounts.length,
  investedMinor: investments,
  investedDeltaPct: 0.9,
  debtMinor,
  netWorthMinor: accountsBalanceMinor + investments - debtMinor,
  netWorthDeltaMinor: 391_200,
  spentMinor: sum(budget.map((b) => b.spent)),
  plannedMinor: sum(budget.map((b) => b.planned)),
  budget,

  /** Month-end balance in accounts, minor units. `projected` starts at the current month so the lines meet. */
  projection: [
    { month: '2026-09', actual: 2_150_000 },
    { month: '2026-10', actual: 2_386_000 },
    { month: '2026-11', actual: 2_472_000 },
    { month: '2026-12', actual: accountsBalanceMinor, projected: accountsBalanceMinor },
    { month: '2027-01', projected: 2_498_000 },
    { month: '2027-02', projected: 2_412_000 },
    { month: '2027-03', projected: 2_558_000 },
    { month: '2027-04', projected: 2_704_000 },
    { month: '2027-05', projected: 2_850_000 },
    { month: '2027-06', projected: 2_996_000 },
    { month: '2027-07', projected: 3_142_000 },
    { month: '2027-08', projected: 3_020_000 },
    { month: '2027-09', projected: 3_166_000 },
    { month: '2027-10', projected: 3_312_000 },
    { month: '2027-11', projected: 3_458_000 },
    { month: '2027-12', projected: 3_604_000 },
  ] as { month: string; actual?: number; projected?: number }[],

  recent: [
    { date: '2026-12-05', description: 'Salário', category: 'Salário', icon: 'wallet', color: '#257de0', amount: 980_000 },
    { date: '2026-12-04', description: 'Padaria Real', category: 'Mercado', icon: 'shopping-cart', color: '#f47230', amount: -4_520 },
    { date: '2026-12-03', description: 'Uber', category: 'Transporte', icon: 'bus', color: '#f2a600', amount: -2_890 },
    { date: '2026-12-03', description: 'Restaurante Mocotó', category: 'Restaurantes', icon: 'utensils', color: '#00b894', amount: -15_600 },
    { date: '2026-12-02', description: 'Pão de Açúcar', category: 'Mercado', icon: 'shopping-cart', color: '#f47230', amount: -21_240 },
  ],

  dues: [
    { date: '2026-12-10', name: 'Assinaturas', detail: '6 serviços', amount: 17_640, to: '/recorrencias' },
    { date: '2026-12-15', name: 'Fatura Inter', detail: 'Cartão de crédito', amount: 218_430, to: '/cartoes' },
    { date: '2026-12-20', name: 'Financiamento do carro', detail: 'Parcela 18 de 48', amount: 142_380, to: '/dividas' },
  ],

  /** What January already has spoken for: next invoice, rent and subscriptions, car installment. */
  commitment: (() => {
    const parts = { cards: 196_800, bills: 320_000 + 17_640, debts: 142_380 }
    const total = parts.cards + parts.bills + parts.debts
    const income = 980_000
    return { month: '2027-01', total, parts, income, incomeSource: 'planned', pct: Math.round((total / income) * 100) } as Commitment
  })(),

  goals: [
    { name: 'Reserva de emergência', saved: 1_860_000, target: 3_000_000, due: 'mar/27' },
    { name: 'Viagem ao Chile', saved: 924_000, target: 1_200_000, due: 'fev/27' },
    { name: 'Notebook novo', saved: 210_000, target: 900_000, due: 'ago/27' },
  ],
}
