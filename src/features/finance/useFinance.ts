import { useMemo } from 'react'
import { useCollection } from '@/data/hooks'
import { todayIso } from '@/domain/dates'
import { MICROS, rateFor, toBrlMinor } from '@/domain/fx'
import { accountBalance, cardUsedLimit, goalBalance } from '@/domain/ledger'
import type { Account, Settings, Transaction } from '@/domain/schemas'

export const DEFAULT_SETTINGS: Pick<Settings, 'cdi_annual_ppm' | 'ipca_annual_ppm' | 'selic_annual_ppm' | 'indexes_source' | 'indexes_fetched_on' | 'indexes_ref' | 'brapi_token'> = {
  cdi_annual_ppm: 106_500,
  ipca_annual_ppm: 45_000,
  selic_annual_ppm: 107_500,
  indexes_source: 'manual',
  indexes_fetched_on: null,
  indexes_ref: null,
  brapi_token: '',
}

/**
 * Everything a screen needs to show money of the active profile: rows, lookups, balances and BRL conversion.
 * Derived values are recomputed from the rows (no cached totals to drift, System-Design §8).
 */
export function useFinance() {
  const accounts = useCollection('accounts')
  const cards = useCollection('cards')
  const categories = useCollection('categories')
  const transactions = useCollection('transactions')
  const recurrences = useCollection('recurrences')
  const goals = useCollection('goals')
  const debts = useCollection('debts')
  const fxRates = useCollection('fxRates')
  const settingsRows = useCollection('settings')
  const groups = useCollection('groups')
  const trips = useCollection('trips')

  const ready = [accounts, cards, categories, transactions, recurrences, goals, debts, fxRates, settingsRows].every((q) => q.isSuccess)

  return useMemo(() => {
    const txs = transactions.data ?? []
    const rates = fxRates.data ?? []
    const today = todayIso()
    const rate = (currency: string, date = today) => rateFor(rates, currency, date)
    /** BRL value; null when the currency has no quote yet. */
    const toBrl = (amountMinor: number, currency: string, date = today, fixedMicros?: number | null) =>
      toBrlMinor(amountMinor, currency, fixedMicros ?? rate(currency, date))
    const txBrl = (t: Pick<Transaction, 'amount_minor' | 'currency' | 'date' | 'fx_to_brl_micros'>) =>
      toBrl(t.amount_minor, t.currency, t.date, t.fx_to_brl_micros) ?? 0

    const balanceOf = (a: Account) => accountBalance(a, txs)
    const accountList = accounts.data ?? []
    const activeAccounts = accountList.filter((a) => !a.archived)
    const missingRates = new Set<string>()
    let accountsTotalBrl = 0
    for (const a of activeAccounts) {
      const v = toBrl(balanceOf(a), a.currency)
      if (v === null) missingRates.add(a.currency)
      else accountsTotalBrl += v
    }
    const goalList = goals.data ?? []
    const goalsTotalBrl = goalList.filter((g) => !g.archived).reduce((s, g) => s + (toBrl(goalBalance(g, txs), g.currency) ?? 0), 0)
    const cardList = cards.data ?? []
    const cardsDebtBrl = cardList.reduce((s, c) => s + (toBrl(cardUsedLimit(c.id, txs), c.currency) ?? 0), 0)

    return {
      ready,
      today,
      accounts: accountList,
      activeAccounts,
      cards: cardList,
      categories: categories.data ?? [],
      transactions: txs,
      recurrences: recurrences.data ?? [],
      goals: goalList,
      debts: debts.data ?? [],
      fxRates: rates,
      groups: groups.data ?? [],
      trips: trips.data ?? [],
      settings: { ...DEFAULT_SETTINGS, ...(settingsRows.data?.[0] ?? {}) },
      settingsRow: settingsRows.data?.[0] ?? null,
      account: (id: string | null) => accountList.find((a) => a.id === id),
      card: (id: string | null) => cardList.find((c) => c.id === id),
      category: (id: string | null) => (categories.data ?? []).find((c) => c.id === id),
      goal: (id: string | null) => goalList.find((g) => g.id === id),
      balanceOf,
      goalBalanceOf: (id: string) => goalBalance({ id }, txs),
      rate,
      toBrl,
      txBrl,
      accountsTotalBrl,
      goalsTotalBrl,
      cardsDebtBrl,
      missingRates: [...missingRates],
      micros: MICROS,
    }
  }, [ready, accounts.data, cards.data, categories.data, transactions.data, recurrences.data, goals.data, debts.data, fxRates.data, settingsRows.data, groups.data, trips.data])
}

export type Finance = ReturnType<typeof useFinance>
