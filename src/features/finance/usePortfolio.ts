import { useMemo } from 'react'
import { useCollection } from '@/data/hooks'
import { debtPaidCount, debtStatus } from '@/domain/debt'
import { position } from '@/domain/investments'
import type { Asset, Debt } from '@/domain/schemas'
import { useFinance } from './useFinance'

/** Investments and debts of the active profile, valued today in BRL (feeds the net worth, RF-39). */
export function usePortfolio() {
  const f = useFinance()
  const { data: assets = [], isSuccess: a } = useCollection('assets')
  const { data: trades = [], isSuccess: t } = useCollection('assetTrades')
  return useMemo(() => {
    const idx = { cdi_annual_ppm: f.settings.cdi_annual_ppm, ipca_annual_ppm: f.settings.ipca_annual_ppm, selic_annual_ppm: f.settings.selic_annual_ppm }
    const positions = assets
      .filter((x) => !x.archived)
      .map((asset: Asset) => {
        const p = position(asset, trades, f.today, idx)
        return { asset, ...p, current_brl: f.toBrl(p.current_minor, asset.currency) ?? 0, invested_brl: f.toBrl(p.invested_minor, asset.currency) ?? 0 }
      })
    const investedBrl = positions.reduce((s, p) => s + p.current_brl, 0)
    const costBrl = positions.reduce((s, p) => s + p.invested_brl, 0)
    const debts = f.debts.map((d: Debt) => {
      const paid = debtPaidCount(d, f.transactions)
      const status = debtStatus(d, paid, f.today)
      return { debt: d, status, balance_brl: f.toBrl(status.balance_minor, d.currency) ?? 0 }
    })
    const debtsBrl = debts.reduce((s, d) => s + d.balance_brl, 0)
    return {
      ready: f.ready && a && t,
      positions,
      trades,
      assets,
      investedBrl,
      costBrl,
      debts,
      debtsBrl,
      /** RF-39: contas + investimentos + cofrinhos − dívidas (financiamentos e faturas em aberto). */
      netWorthBrl: f.accountsTotalBrl + investedBrl + f.goalsTotalBrl - debtsBrl - f.cardsDebtBrl,
    }
  }, [f, assets, trades, a, t])
}
