import { useMemo } from 'react'
import { useAllProfilesCollection } from '@/data/hooks'
import { accountBalance } from '@/domain/ledger'
import { money } from '@/domain/money'
import { effectiveMonth } from '@/domain/plan'
import type { Transaction } from '@/domain/schemas'
import { splitByIncome, splitByShares, validateShares } from '@/domain/split'
import { useFinance } from '@/features/finance/useFinance'
import type { MyGroup } from './useMyGroups'

/**
 * Consolidated view of one group across its members' profiles (RF-19, RF-34, RF-36). A lançamento is shared
 * when it is marked with the group or happens in an account its owner shared with the group.
 */
export function useGroupData(group: MyGroup | undefined, month: string) {
  const f = useFinance()
  const { data: allTx = [] } = useAllProfilesCollection('transactions')
  const { data: allAccounts = [] } = useAllProfilesCollection('accounts')
  const { data: allCategories = [] } = useAllProfilesCollection('categories')

  return useMemo(() => {
    if (!group) return null
    const memberIds = new Set(group.members.map((m) => m.profile_id))
    const accounts = allAccounts.filter((a) => memberIds.has(a.owner_id) && a.shared_group_ids.includes(group.id) && !a.archived)
    const sharedAccountIds = new Set(accounts.map((a) => a.id))
    const isShared = (t: Transaction) =>
      memberIds.has(t.owner_id) && (t.group_id === group.id || (!!t.account_id && sharedAccountIds.has(t.account_id)) || (!!t.to_account_id && sharedAccountIds.has(t.to_account_id)))
    const shared = allTx.filter(isShared)
    const monthTx = shared.filter((t) => t.kind !== 'transfer' && effectiveMonth(t) === month)
    const brl = (t: Transaction) => f.txBrl(t)

    const custom = group.split_rule === 'custom' && validateShares(group.members.map((m) => m.share_bps))
    /** Each member's part of an amount, following the group rule (income-proportional by default). */
    const partsOf = (amountMinor: number) => {
      const total = money(amountMinor, 'BRL')
      const parts = custom
        ? splitByShares(total, group.members.map((m) => ({ id: m.profile_id, shareBps: m.share_bps })))
        : splitByIncome(total, group.members.map((m) => ({ id: m.profile_id, incomeMinor: m.profile!.monthly_income_minor })))
      return new Map(parts.map((p) => [p.id, p.share.amountMinor]))
    }

    const expenses = monthTx.filter((t) => t.kind === 'expense')
    const income = monthTx.filter((t) => t.kind === 'income' && t.status === 'done').reduce((s, t) => s + brl(t), 0)
    const spentDone = expenses.filter((t) => t.status === 'done').reduce((s, t) => s + brl(t), 0)
    const spentPlanned = expenses.filter((t) => t.status === 'planned').reduce((s, t) => s + brl(t), 0)

    const paid = new Map(group.members.map((m) => [m.profile_id, 0]))
    const owed = new Map(group.members.map((m) => [m.profile_id, 0]))
    for (const t of expenses.filter((x) => x.status === 'done')) {
      paid.set(t.owner_id, (paid.get(t.owner_id) ?? 0) + brl(t))
      for (const [id, part] of partsOf(brl(t))) owed.set(id, (owed.get(id) ?? 0) + part)
    }
    const balances = new Map(group.members.map((m) => [m.profile_id, (paid.get(m.profile_id) ?? 0) - (owed.get(m.profile_id) ?? 0)]))

    const categoryName = (id: string | null) => allCategories.find((c) => c.id === id)?.name ?? 'Sem categoria'
    const byCategory = new Map<string, number>()
    for (const t of expenses.filter((x) => x.status === 'done')) byCategory.set(categoryName(t.category_id), (byCategory.get(categoryName(t.category_id)) ?? 0) + brl(t))

    return {
      members: group.members,
      partsOf,
      custom,
      accounts: accounts.map((a) => ({
        account: a,
        owner: group.members.find((m) => m.profile_id === a.owner_id)?.profile,
        balance_brl: f.toBrl(accountBalance(a, allTx.filter((t) => t.owner_id === a.owner_id)), a.currency) ?? 0,
      })),
      expenses: expenses.sort((a, b) => b.date.localeCompare(a.date)),
      income,
      spentDone,
      spentPlanned,
      paid,
      owed,
      balances,
      byCategory: [...byCategory.entries()].sort((a, b) => b[1] - a[1]),
      categoryName,
      budgetParts: partsOf(group.monthly_budget_minor),
      allShared: shared,
      brl,
    }
  }, [group, month, allTx, allAccounts, allCategories, f])
}
