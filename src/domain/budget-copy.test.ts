import { describe, expect, it } from 'vitest'
import { copyTargets, planBudgetCopy } from './budget-copy'

describe('orçamento — copiar valores para os meses seguintes', () => {
  it('próximo mês, próximos 3 e 6 meses, atravessando o ano', () => {
    expect(copyTargets('2026-12', 'next')).toEqual(['2027-01'])
    expect(copyTargets('2026-11', 'next3')).toEqual(['2026-12', '2027-01', '2027-02'])
    expect(copyTargets('2026-12', 'next6')).toEqual(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'])
  })

  it('o ano atual vai até dezembro do ano do mês; em dezembro não sobra mês', () => {
    expect(copyTargets('2027-09', 'year')).toEqual(['2027-10', '2027-11', '2027-12'])
    expect(copyTargets('2026-12', 'year')).toEqual([])
  })

  it('substitui os valores dos meses de destino e limpa categorias sem orçamento na origem', () => {
    const budgets = [
      { id: 's1', month: '2027-01', category_id: 'mercado', planned_minor: 150_000 },
      { id: 's2', month: '2027-01', category_id: 'lazer', planned_minor: 50_000 },
      { id: 't1', month: '2027-02', category_id: 'mercado', planned_minor: 90_000 },
      { id: 't2', month: '2027-02', category_id: 'viagens', planned_minor: 30_000 },
      { id: 'x', month: '2027-04', category_id: 'mercado', planned_minor: 10_000 },
    ]
    const plan = planBudgetCopy(budgets, '2027-01', ['2027-02', '2027-03'])
    expect(plan.remove).toEqual(['t1', 't2'])
    expect(plan.create).toEqual([
      { month: '2027-02', category_id: 'mercado', planned_minor: 150_000 },
      { month: '2027-02', category_id: 'lazer', planned_minor: 50_000 },
      { month: '2027-03', category_id: 'mercado', planned_minor: 150_000 },
      { month: '2027-03', category_id: 'lazer', planned_minor: 50_000 },
    ])
  })
})
