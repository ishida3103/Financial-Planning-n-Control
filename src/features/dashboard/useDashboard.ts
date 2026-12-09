import { endOfMonth, format, parseISO } from 'date-fns'
import { useMemo } from 'react'
import { shiftMonth, toMonth } from '@/domain/dates'
import { accountBalance, invoiceDueDate, invoiceSummary } from '@/domain/ledger'
import { budgetsOf, commitmentOf, flowByCategory, monthInputs } from '@/domain/plan'
import { useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { project } from '@/domain/projection'
import { usePlan } from '@/features/finance/usePlan'
import { usePortfolio } from '@/features/finance/usePortfolio'
import { brl } from '@/lib/format'
import { EXAMPLE } from './example-data'
import { CAT } from '@/components/chart-tokens'

export type DashboardModel = Omit<typeof EXAMPLE, 'investedDeltaPct' | 'netWorthDeltaMinor'> & {
  isExample: boolean
  todayMonth: string
  netWorthFoot: string
  investedFoot: string
  debtNote: string
}

const monthEnd = (m: string) => format(endOfMonth(parseISO(`${m}-01`)), 'yyyy-MM-dd')

/** Painel numbers for the viewed month, from the active profile's data; the labeled example until there is any. */
export function useDashboard(month: string): DashboardModel & { ready: boolean } {
  const { f, data, budgets, ready } = usePlan()
  const pf = usePortfolio()
  const profiles = useCollection('profiles')
  const profileId = useSession((s) => s.activeProfileId)
  const profileIncome = profiles.data?.find((p) => p.id === profileId)?.monthly_income_minor ?? 0

  return useMemo(() => {
    const todayMonth = toMonth(f.today)
    // The example only stands in while the profile has nothing at all: any account, card, goal,
    // investment or debt already moves the real net worth, so it must replace the example.
    const hasData =
      f.transactions.length > 0 ||
      f.activeAccounts.length > 0 ||
      f.cards.length > 0 ||
      f.goals.some((g) => !g.archived) ||
      pf.positions.length > 0 ||
      pf.debts.length > 0
    if (!hasData) {
      return {
        ...EXAMPLE,
        ready: ready && pf.ready,
        isExample: true,
        todayMonth: '2026-12',
        netWorthFoot: `${brl(EXAMPLE.netWorthDeltaMinor)} em novembro`,
        investedFoot: `${EXAMPLE.investedDeltaPct.toLocaleString('pt-BR')}% no mês`,
        debtNote: `${brl(EXAMPLE.debtMinor)} entre fatura e financiamento`,
      }
    }

    const planned = budgetsOf(budgets, month)
    const flow = flowByCategory(data, month)
    const roots = f.categories.filter((c) => c.kind === 'expense' && !c.parent_id)
    const budget = roots
      .map((c) => ({ name: c.name, icon: c.icon, color: c.color, spent: flow.get(c.id)?.done ?? 0, planned: planned.get(c.id) ?? 0 }))
      .filter((r) => r.spent > 0 || r.planned > 0)
      .sort((a, b) => b.planned - a.planned || b.spent - a.spent)
      .slice(0, 7)
    const spentMinor = [...flow.values()].reduce((s, v) => s + v.done, 0)
    const plannedMinor = [...planned.values()].reduce((s, v) => s + v, 0)

    const balanceAt = (upTo: string) => f.activeAccounts.reduce((s, a) => s + (f.toBrl(accountBalance(a, f.transactions, upTo), a.currency) ?? 0), 0)
    const inputs = monthInputs(data, 13)
    const base = project(f.accountsTotalBrl, inputs)
    // Next month from today: what is already spoken for, against the income it expects.
    const commitment = commitmentOf(inputs[1], profileIncome)
    const projection: DashboardModel['projection'] = [
      ...[-3, -2, -1].map((d) => ({ month: shiftMonth(todayMonth, d), actual: balanceAt(monthEnd(shiftMonth(todayMonth, d))) })),
      { month: todayMonth, actual: f.accountsTotalBrl, projected: f.accountsTotalBrl },
      ...base.slice(1).map((p) => ({ month: p.month, projected: p.balance })),
    ]

    const recent = f.transactions
      .filter((t) => t.status === 'done' && t.kind !== 'transfer' && t.date <= f.today)
      .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
      .slice(0, 5)
      .map((t) => {
        const c = f.category(t.category_id)
        return {
          date: t.date,
          description: t.description,
          category: c?.name ?? 'Sem categoria',
          icon: c?.icon ?? 'tag',
          color: c?.color ?? CAT.other,
          amount: t.kind === 'income' ? f.txBrl(t) : -f.txBrl(t),
        }
      })

    const from = month === todayMonth ? f.today : `${month}-01`
    const to = monthEnd(month)
    const dues: DashboardModel['dues'] = []
    for (const t of f.transactions) {
      if (t.status !== 'planned' || t.kind !== 'expense' || t.card_id || t.date < from || t.date > to) continue
      dues.push({ date: t.date, name: t.description, detail: f.category(t.category_id)?.name ?? 'Previsto', amount: f.txBrl(t), to: '/lancamentos' })
    }
    for (const c of f.cards) {
      const due = invoiceDueDate(c, month)
      const open = invoiceSummary(c.id, month, f.transactions).open
      if (open > 0 && due >= from && due <= to)
        dues.push({ date: due, name: `Fatura ${c.name}`, detail: 'Cartão de crédito', amount: f.toBrl(open, c.currency) ?? 0, to: '/cartoes' })
    }
    for (const d of pf.debts) {
      for (const row of d.status.rows.slice(d.status.paidCount)) {
        if (row.due_date < from || row.due_date > to) continue
        dues.push({
          date: row.due_date,
          name: d.debt.name,
          detail: `Parcela ${row.number} de ${d.status.rows.length}`,
          amount: f.toBrl(row.payment_minor, d.debt.currency) ?? 0,
          to: '/dividas',
        })
      }
    }
    dues.sort((a, b) => a.date.localeCompare(b.date))

    const goals = f.goals
      .filter((g) => !g.archived)
      .slice(0, 3)
      .map((g) => ({
        name: g.name,
        saved: f.toBrl(f.goalBalanceOf(g.id), g.currency) ?? 0,
        target: f.toBrl(g.target_minor, g.currency) ?? 0,
        due: g.due_date ? format(parseISO(g.due_date), 'MM/yy') : 'sem prazo',
      }))

    const debtMinor = pf.debtsBrl + f.cardsDebtBrl
    const invested = pf.investedBrl
    const gain = invested - pf.costBrl
    return {
      ready: ready && pf.ready,
      isExample: false,
      todayMonth,
      accountsBalanceMinor: f.accountsTotalBrl,
      accountsCount: f.activeAccounts.length,
      investedMinor: invested,
      debtMinor,
      netWorthMinor: pf.netWorthBrl,
      netWorthFoot:
        f.goalsTotalBrl > 0 ? `inclui ${brl(f.goalsTotalBrl)} em cofrinhos` : debtMinor > 0 ? `já descontadas as dívidas` : 'sem dívidas em aberto',
      investedFoot: pf.positions.length ? `${gain >= 0 ? '+' : '−'}${brl(Math.abs(gain))} sobre o aplicado` : 'nenhum investimento',
      debtNote: debtMinor > 0 ? `${brl(debtMinor)} entre faturas e financiamentos` : 'nenhuma em aberto',
      spentMinor,
      plannedMinor,
      budget,
      projection,
      recent,
      dues: dues.slice(0, 6),
      goals,
      commitment,
    }
  }, [f, data, budgets, ready, pf, month, profileIncome])
}
