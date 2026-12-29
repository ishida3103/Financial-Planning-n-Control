import { describe, expect, it } from 'vitest'
import { schedule, debtStatus } from './debt'
import { parseRate, rateFor, toBrlMinor } from './fx'
import { accountBalance, cardUsedLimit, goalBalance, goalMonthlyNeeded, invoiceDueDate, invoiceMonthFor, invoiceSummary, isPendingCardCharge, openInvoices, splitInstallments } from './ledger'
import { missingOccurrences, monthlyEquivalent, occurrences } from './recurrence'

const base = {
  status: 'done' as const,
  card_id: null,
  invoice_month: null,
  to_account_id: null,
  to_amount_minor: null,
  to_card_id: null,
  to_goal_id: null,
  from_goal_id: null,
}
const inter = { id: 'inter', opening_balance_minor: 100_000, opening_date: '2026-12-01' }

describe('RF-01 / RF-08 — saldos', () => {
  it('um gasto realizado de R$ 50 reduz o saldo de R$ 1.000 para R$ 950', () => {
    const txs = [{ ...base, kind: 'expense' as const, date: '2026-12-02', amount_minor: 5_000, account_id: 'inter' }]
    expect(accountBalance(inter, txs)).toBe(95_000)
  })
  it('lançamento previsto não mexe no saldo', () => {
    const txs = [{ ...base, status: 'planned' as const, kind: 'expense' as const, date: '2026-12-02', amount_minor: 5_000, account_id: 'inter' }]
    expect(accountBalance(inter, txs)).toBe(100_000)
  })
  it('transferência de R$ 200 de A (R$ 500) para B (R$ 0) deixa 300 e 200', () => {
    const a = { id: 'a', opening_balance_minor: 50_000, opening_date: '2026-12-01' }
    const b = { id: 'b', opening_balance_minor: 0, opening_date: '2026-12-01' }
    const txs = [{ ...base, kind: 'transfer' as const, date: '2026-12-03', amount_minor: 20_000, account_id: 'a', to_account_id: 'b' }]
    expect(accountBalance(a, txs)).toBe(30_000)
    expect(accountBalance(b, txs)).toBe(20_000)
  })
  it('compra no cartão não sai da conta; o pagamento da fatura sai', () => {
    const txs = [
      { ...base, kind: 'expense' as const, date: '2026-12-02', amount_minor: 10_000, account_id: null, card_id: 'c', invoice_month: '2026-12' },
      { ...base, kind: 'transfer' as const, date: '2026-12-15', amount_minor: 10_000, account_id: 'inter', to_card_id: 'c', invoice_month: '2026-12' },
    ]
    expect(accountBalance(inter, txs)).toBe(90_000)
    expect(invoiceSummary('c', '2026-12', txs)).toEqual({ purchases: 10_000, paid: 10_000, open: 0 })
    expect(cardUsedLimit('c', txs)).toBe(0)
  })
})

describe('compra no cartão pendente até a fatura ser paga', () => {
  const purchase = { ...base, kind: 'expense' as const, date: '2026-12-02', amount_minor: 10_000, account_id: null, card_id: 'c', invoice_month: '2026-12' }
  const pay = (minor: number, status: 'done' | 'planned' = 'done') => ({
    ...base,
    status,
    kind: 'transfer' as const,
    date: '2026-12-15',
    amount_minor: minor,
    account_id: 'inter',
    to_card_id: 'c',
    invoice_month: '2026-12',
  })

  it('fica pendente com a fatura em aberto, e o saldo da conta não muda', () => {
    const txs = [purchase]
    expect(isPendingCardCharge(purchase, openInvoices(txs))).toBe(true)
    expect(accountBalance(inter, txs)).toBe(100_000)
  })
  it('continua pendente com pagamento parcial ou só previsto', () => {
    expect(isPendingCardCharge(purchase, openInvoices([purchase, pay(4_000)]))).toBe(true)
    expect(isPendingCardCharge(purchase, openInvoices([purchase, pay(10_000, 'planned')]))).toBe(true)
  })
  it('deixa de ser pendente quando a fatura é paga inteira', () => {
    expect(isPendingCardCharge(purchase, openInvoices([purchase, pay(10_000)]))).toBe(false)
  })
  it('só vale para compra realizada no cartão', () => {
    const open = openInvoices([purchase])
    expect(isPendingCardCharge({ ...purchase, status: 'planned' }, open)).toBe(false)
    expect(isPendingCardCharge({ ...purchase, card_id: null, invoice_month: null }, open)).toBe(false)
  })
})

describe('RF-46 — faturas e parcelas', () => {
  const card = { closing_day: 5, due_day: 12 }
  it('compra no dia 6 com fechamento no dia 5 cai na fatura do mês seguinte', () => {
    expect(invoiceMonthFor(card, '2026-12-06')).toBe('2027-01')
    expect(invoiceMonthFor(card, '2026-12-05')).toBe('2026-12')
  })
  it('R$ 300 em 3x viram 3 parcelas de R$ 100 em faturas seguidas', () => {
    expect(splitInstallments(30_000, 3, '2027-01')).toEqual([
      { number: 1, amount_minor: 10_000, invoice_month: '2027-01' },
      { number: 2, amount_minor: 10_000, invoice_month: '2027-02' },
      { number: 3, amount_minor: 10_000, invoice_month: '2027-03' },
    ])
  })
  it('centavo que sobra vai para a última parcela', () => {
    expect(splitInstallments(10_000, 3, '2027-01').map((p) => p.amount_minor)).toEqual([3_333, 3_333, 3_334])
  })
  it('vencimento antes do fechamento cai no mês seguinte', () => {
    expect(invoiceDueDate({ closing_day: 5, due_day: 12 }, '2027-01')).toBe('2027-01-12')
    expect(invoiceDueDate({ closing_day: 28, due_day: 5 }, '2027-01')).toBe('2027-02-05')
  })
  it('fechamento no dia 31 vira o último dia de fevereiro', () => {
    expect(invoiceMonthFor({ closing_day: 31 }, '2027-02-28')).toBe('2027-02')
    expect(invoiceMonthFor({ closing_day: 31 }, '2027-03-01')).toBe('2027-03')
  })
})

describe('RF-48 / RF-49 — financiamentos', () => {
  const loan = {
    principal_minor: 1_000_000,
    monthly_rate_ppm: 10_000,
    installments: 12,
    system: 'price' as const,
    first_due_date: '2027-01-10',
    extra_payments: [],
  }
  it('Price: R$ 10.000 a 1% a.m. em 12x dá parcelas de R$ 888,49 e saldo final zero', () => {
    const rows = schedule(loan)
    expect(rows).toHaveLength(12)
    for (const r of rows.slice(0, 11)) expect(r.payment_minor).toBe(88_849)
    expect(Math.abs(rows[11].payment_minor - 88_849)).toBeLessThanOrEqual(2)
    expect(rows[11].balance_after_minor).toBe(0)
    expect(rows.reduce((s, r) => s + r.amortization_minor, 0)).toBe(1_000_000)
  })
  it('SAC: amortização constante e juros decrescentes', () => {
    const rows = schedule({ ...loan, system: 'sac' })
    expect(rows[0].amortization_minor).toBe(83_333)
    expect(rows[0].interest_minor).toBe(10_000)
    expect(rows[1].payment_minor).toBeLessThan(rows[0].payment_minor)
    expect(rows[11].balance_after_minor).toBe(0)
  })
  it('amortização extra reduz as parcelas seguintes e quita o saldo', () => {
    const rows = schedule({ ...loan, extra_payments: [{ date: '2027-03-01', amount_minor: 300_000 }] })
    expect(rows[2].payment_minor).toBeLessThan(88_849)
    expect(rows.at(-1)!.balance_after_minor).toBe(0)
  })
  it('status mostra pagas, restantes e quanto falta', () => {
    const s = debtStatus(loan, 3, '2027-05-15')
    expect(s.paidCount).toBe(3)
    expect(s.remainingCount).toBe(9)
    expect(s.next?.number).toBe(4)
    expect(s.overdueCount).toBe(2) // parcelas 4 (10/04) e 5 (10/05)
    expect(s.left_to_pay_minor).toBeGreaterThan(s.balance_minor)
  })
})

describe('RF-53 / RF-54 / RF-55 — recorrências', () => {
  const rule = { id: 'r', active: true, frequency: 'monthly' as const, start_date: '2026-10-10', end_date: null }
  it('assinatura mensal no dia 10 gera um lançamento por mês', () => {
    expect(occurrences(rule, '2026-12-01', '2027-02-28')).toEqual(['2026-12-10', '2027-01-10', '2027-02-10'])
  })
  it('abrir o app duas vezes no mesmo mês não duplica', () => {
    const first = missingOccurrences(rule, [], '2026-12-01', '2026-12-31')
    expect(first).toEqual(['2026-12-10'])
    const second = missingOccurrences(rule, first.map((date) => ({ recurrence_id: 'r', date })), '2026-12-01', '2026-12-31')
    expect(second).toEqual([])
  })
  it('dia 31 respeita meses curtos e a data de fim', () => {
    const r = { ...rule, start_date: '2027-01-31', end_date: '2027-03-31' }
    expect(occurrences(r, '2027-01-01', '2027-12-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
  })
  it('custo mensal equivalente', () => {
    expect(monthlyEquivalent({ frequency: 'yearly', amount_minor: 120_000 })).toBe(10_000)
    expect(monthlyEquivalent({ frequency: 'monthly', amount_minor: 3_990 })).toBe(3_990)
  })
})

describe('RF-58 — câmbio', () => {
  it('US$ 100 a R$ 5,00 = R$ 500', () => {
    expect(toBrlMinor(10_000, 'USD', 5_000_000)).toBe(50_000)
    expect(toBrlMinor(10_000, 'BRL', null)).toBe(10_000)
    expect(toBrlMinor(10_000, 'USD', null)).toBeNull()
  })
  it('iene sem casas decimais', () => {
    expect(toBrlMinor(1_000, 'JPY', 35_000)).toBe(3_500)
  })
  it('usa a cotação mais recente até a data', () => {
    const rates = [
      { currency: 'USD', date: '2026-12-01', brl_micros: 5_000_000 },
      { currency: 'USD', date: '2026-12-10', brl_micros: 5_200_000 },
    ]
    expect(rateFor(rates, 'USD', '2026-12-05')).toBe(5_000_000)
    expect(rateFor(rates, 'USD', '2026-12-31')).toBe(5_200_000)
    expect(rateFor(rates, 'EUR', '2026-12-31')).toBeNull()
  })
  it('lê cotação em pt-BR', () => {
    expect(parseRate('5,1234')).toBe(5_123_400)
    expect(parseRate('abc')).toBeNull()
    expect(parseRate('512.300,00')).toBe(512_300_000_000)
    expect(parseRate('0')).toBe(0)
    expect(parseRate('12.30')).toBeNull()
  })
})

describe('RF-44 — cofrinhos', () => {
  it('saldo e valor mensal necessário', () => {
    const txs = [
      { ...base, kind: 'transfer' as const, date: '2026-12-01', amount_minor: 50_000, account_id: 'inter', to_goal_id: 'g' },
      { ...base, kind: 'transfer' as const, date: '2026-12-02', amount_minor: 10_000, account_id: null, from_goal_id: 'g', to_account_id: 'inter' },
    ]
    expect(goalBalance({ id: 'g' }, txs)).toBe(40_000)
    expect(goalMonthlyNeeded(160_000, 40_000, '2026-12-06', '2027-06-30')).toBe(20_000)
    expect(goalMonthlyNeeded(10_000, 40_000, '2026-12-06', '2027-06-30')).toBe(0)
  })
})
