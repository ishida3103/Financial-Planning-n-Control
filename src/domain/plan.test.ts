import { describe, expect, it } from 'vitest'
import { commitmentOf, flowByCategory, monthInputs, type PlanData } from './plan'
import type { Budget, Card, Recurrence, Transaction } from './schemas'

const base = { id: '', owner_id: 'p', created_at: '', updated_at: '' }
const tx = (t: Partial<Transaction>): Transaction =>
  ({
    ...base,
    id: crypto.randomUUID(),
    kind: 'expense',
    status: 'done',
    date: '2027-01-10',
    description: 'x',
    amount_minor: 10_000,
    currency: 'BRL',
    fx_to_brl_micros: null,
    account_id: 'acc',
    card_id: null,
    invoice_month: null,
    to_account_id: null,
    to_amount_minor: null,
    to_card_id: null,
    to_goal_id: null,
    from_goal_id: null,
    category_id: null,
    installment: null,
    recurrence_id: null,
    debt_id: null,
    trip_id: null,
    group_id: null,
    import_id: null,
    notes: '',
    ...t,
  }) as Transaction

const card: Card = { ...base, id: 'card', name: 'C', institution: undefined, currency: 'BRL', limit_minor: 1_000_000, closing_day: 5, due_day: 12, payment_account_id: 'acc', archived: false } as Card
const rule: Recurrence = {
  ...base,
  id: 'r1',
  kind: 'income',
  description: 'Salário',
  amount_minor: 800_000,
  currency: 'BRL',
  account_id: 'acc',
  card_id: null,
  category_id: null,
  frequency: 'monthly',
  start_date: '2026-06-05',
  end_date: null,
  is_subscription: false,
  group_id: null,
  active: true,
  skipped_dates: [],
} as Recurrence

const data = (over: Partial<PlanData>): PlanData => ({
  today: '2027-01-08',
  transactions: [],
  recurrences: [],
  cards: [],
  debts: [],
  budgets: [],
  categories: [
    { id: 'food', parent_id: null, kind: 'expense' },
    { id: 'food-out', parent_id: 'food', kind: 'expense' },
  ],
  toBrl: (m) => m,
  txBrl: (t) => t.amount_minor,
  ...over,
})

describe('RF-15 — planejado x real por categoria', () => {
  it('soma subcategoria na categoria-mãe e separa realizado de previsto; cartão conta no mês da fatura', () => {
    const d = data({
      transactions: [
        tx({ category_id: 'food', amount_minor: 30_000 }),
        tx({ category_id: 'food-out', amount_minor: 5_000, status: 'planned' }),
        tx({ category_id: 'food', amount_minor: 7_000, card_id: 'card', account_id: null, date: '2026-12-20', invoice_month: '2027-01' }),
        tx({ category_id: 'food', amount_minor: 99_000, date: '2027-02-01' }),
      ],
    })
    expect(flowByCategory(d, '2027-01').get('food')).toEqual({ done: 37_000, planned: 5_000 })
  })
})

describe('RF-32 — entradas da projeção', () => {
  it('recorrência que ainda não virou lançamento entra nos meses seguintes; a já criada não duplica', () => {
    const d = data({
      recurrences: [rule],
      transactions: [tx({ kind: 'income', status: 'done', date: '2027-01-05', amount_minor: 800_000, recurrence_id: 'r1' })],
    })
    const m = monthInputs(d, 3)
    expect(m.map((x) => x.income)).toEqual([0, 800_000, 800_000])
  })
  it('fatura aberta entra no mês da fatura; parcela paga não', () => {
    const d = data({
      cards: [card],
      transactions: [
        tx({ card_id: 'card', account_id: null, invoice_month: '2027-02', amount_minor: 40_000 }),
        tx({ card_id: 'card', account_id: null, invoice_month: '2027-03', amount_minor: 40_000 }),
        tx({ kind: 'transfer', to_card_id: 'card', invoice_month: '2027-02', amount_minor: 40_000 }),
      ],
    })
    expect(monthInputs(d, 3).map((x) => x.committed)).toEqual([0, 0, 40_000])
  })
  it('no mês atual o orçamento só conta o que falta gastar', () => {
    const budgets = [
      { ...base, id: 'b1', month: '2027-01', category_id: 'food', planned_minor: 100_000 },
      { ...base, id: 'b2', month: '2027-02', category_id: 'food', planned_minor: 100_000 },
    ] as Budget[]
    const d = data({ budgets, transactions: [tx({ category_id: 'food', amount_minor: 70_000 })] })
    expect(monthInputs(d, 2).map((x) => x.budget)).toEqual([30_000, 100_000])
  })
  it('mês sem orçamento repete o último definido', () => {
    const budgets = [{ ...base, id: 'b1', month: '2027-01', category_id: 'food', planned_minor: 100_000 }] as Budget[]
    expect(monthInputs(data({ budgets }), 3).map((x) => x.budget)).toEqual([100_000, 100_000, 100_000])
  })
  it('comprometido do próximo mês: fatura, conta fixa e recorrência no cartão, em % da renda prevista', () => {
    const d = data({
      cards: [card],
      recurrences: [rule, { ...rule, id: 'r2', kind: 'expense', description: 'Streaming', amount_minor: 5_000, account_id: null, card_id: 'card', start_date: '2027-01-10' }],
      transactions: [
        tx({ card_id: 'card', account_id: null, invoice_month: '2027-02', amount_minor: 40_000 }),
        tx({ status: 'planned', date: '2027-02-15', amount_minor: 150_000 }),
      ],
    })
    // dia 10 passa do fechamento (5): o streaming de 10/01 cai na fatura de fevereiro
    const c = commitmentOf(monthInputs(d, 2)[1], 0)
    expect(c.month).toBe('2027-02')
    expect(c.parts).toEqual({ cards: 45_000, bills: 150_000, debts: 0 })
    expect(c.total).toBe(195_000)
    expect(c.incomeSource).toBe('planned')
    expect(c.income).toBe(800_000)
    expect(c.pct).toBe(24)
  })
  it('sem renda prevista usa a renda do perfil; sem nenhuma, não há porcentagem', () => {
    const m = { month: '2027-02', income: 0, committed: 50_000, budget: 0 }
    expect(commitmentOf(m, 1_000_000)).toMatchObject({ incomeSource: 'profile', income: 1_000_000, pct: 5 })
    expect(commitmentOf(m, 0)).toMatchObject({ incomeSource: 'none', pct: null })
  })
  it('lançamento previsto atrasado cai no mês atual', () => {
    const d = data({ transactions: [tx({ status: 'planned', date: '2026-12-20', amount_minor: 15_000 })] })
    expect(monthInputs(d, 1)[0].committed).toBe(15_000)
  })
})
