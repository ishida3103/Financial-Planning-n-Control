import { describe, expect, it } from 'vitest'
import { projectedCardCharges } from './card-forecast'
import { plannedDrift } from './recurrence'

const card = { id: 'c', closing_day: 5 }
const rule = {
  id: 'r',
  kind: 'expense' as const,
  description: 'Streaming',
  amount_minor: 3_990,
  currency: 'BRL',
  card_id: 'c',
  category_id: null,
  frequency: 'monthly' as const,
  start_date: '2026-10-10',
  end_date: null,
  active: true,
  skipped_dates: [] as string[],
}

describe('recorrências no cartão — faturas futuras', () => {
  it('sem data fim, aparece em toda fatura do horizonte, respeitando o fechamento', () => {
    // compra dia 10 com fechamento dia 5 → cai na fatura do mês seguinte
    const rows = projectedCardCharges(card, [rule], [], '2026-12-09', '2027-04')
    expect(rows.map((r) => [r.date, r.invoice_month])).toEqual([
      ['2026-12-10', '2027-01'],
      ['2027-01-10', '2027-02'],
      ['2027-02-10', '2027-03'],
      ['2027-03-10', '2027-04'],
    ])
    expect(rows.every((r) => r.amount_minor === 3_990)).toBe(true)
  })

  it('compra no dia do fechamento fica na fatura do próprio mês', () => {
    const rows = projectedCardCharges(card, [{ ...rule, start_date: '2026-10-05' }], [], '2026-12-01', '2027-01')
    expect(rows.map((r) => r.invoice_month)).toEqual(['2026-12', '2027-01'])
  })

  it('não duplica lançamentos já criados nem datas puladas, e respeita data fim', () => {
    const existing = [{ recurrence_id: 'r', date: '2026-12-10' }]
    const r = { ...rule, skipped_dates: ['2027-01-10'], end_date: '2027-02-28' }
    const rows = projectedCardCharges(card, [r], existing, '2026-12-01', '2027-12')
    expect(rows.map((x) => x.date)).toEqual(['2027-02-10'])
  })

  it('previstos criados na conta passam para o cartão quando a regra muda; realizados ficam', () => {
    const tx = (id: string, date: string, status: 'planned' | 'done') => ({
      id,
      status,
      date,
      recurrence_id: 'r',
      kind: 'expense' as const,
      description: 'Streaming',
      amount_minor: 3_990,
      currency: 'BRL',
      account_id: 'a',
      card_id: null,
      invoice_month: null,
      category_id: null,
      group_id: null,
    })
    const r = { ...rule, account_id: null, group_id: null }
    const drift = plannedDrift([r], [card], [tx('old', '2026-11-10', 'planned'), tx('done', '2026-12-01', 'done'), tx('dec', '2026-12-10', 'planned'), tx('jan', '2027-01-10', 'planned')], '2026-12-01')
    expect(drift.map((d) => [d.id, d.patch.card_id, d.patch.account_id, d.patch.invoice_month])).toEqual([
      ['dec', 'c', null, '2027-01'],
      ['jan', 'c', null, '2027-02'],
    ])
    // já alinhados: nada a fazer
    const aligned = drift.map((d) => ({ ...tx(d.id, d.id === 'dec' ? '2026-12-10' : '2027-01-10', 'planned'), ...d.patch }))
    expect(plannedDrift([r], [card], aligned, '2026-12-01')).toEqual([])
  })

  it('ignora regras de outro cartão, inativas ou de receita', () => {
    const rules = [
      { ...rule, card_id: 'outro' },
      { ...rule, active: false },
      { ...rule, kind: 'income' as const },
    ]
    expect(projectedCardCharges(card, rules, [], '2026-12-01', '2027-12')).toEqual([])
  })
})
