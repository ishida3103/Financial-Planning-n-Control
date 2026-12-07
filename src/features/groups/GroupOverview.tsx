import { ArrowRight } from 'lucide-react'
import { Avatar } from '@/app/ProfileSwitcher'
import { Amount, Panel, ProgressBar, Stat } from '@/components/page'
import { settle } from '@/domain/split'
import { monthLabel, shortDate } from '@/lib/format'
import { useGroupData } from './useGroupData'
import type { MyGroup } from './useMyGroups'

/** Group month at a glance: totals, budget and each member's part, shared lançamentos, settle-up (RF-19, RF-36). */
export function GroupOverview({ group, month }: { group: MyGroup; month: string }) {
  const g = useGroupData(group, month)
  if (!g) return null
  const name = (id: string) => g.members.find((m) => m.profile_id === id)?.profile?.name ?? '?'
  const transfers = settle(g.balances)
  const budget = group.monthly_budget_minor

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Gastos do grupo" foot={g.spentPlanned > 0 ? <>+ <Amount minor={g.spentPlanned} /> previstos</> : undefined}>
          <Amount minor={g.spentDone} />
        </Stat>
        <Stat label="Orçamento do grupo" foot={budget > 0 ? `${Math.round((g.spentDone / budget) * 100)}% usado` : 'não definido'}>
          <Amount minor={budget} />
        </Stat>
        <Stat label="Ganhos compartilhados">
          <Amount minor={g.income} />
        </Stat>
        <Stat label="Contas compartilhadas" foot={`${g.accounts.length} ${g.accounts.length === 1 ? 'conta' : 'contas'}`}>
          <Amount minor={g.accounts.reduce((s, a) => s + a.balance_brl, 0)} />
        </Stat>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title={`Parte de cada um · ${monthLabel(month).toLowerCase()}`} className="xl:col-span-2">
          <p className="mb-3 text-sm text-muted-foreground">
            {g.custom ? 'Divisão por percentual combinado.' : 'Divisão proporcional à renda de cada um.'}
          </p>
          {/* Focusable so keyboard users can scroll it on narrow screens. */}
          <div className="relative -mx-1 overflow-x-auto px-1" tabIndex={0} role="region" aria-label="Parte de cada membro">
          <table className="w-full text-sm">
            <caption className="sr-only">Orçamento, gasto e acerto de cada membro</caption>
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 font-medium">Membro</th>
                <th className="py-2 pl-3 text-right font-medium whitespace-nowrap">Parte do orçamento</th>
                <th className="py-2 pl-3 text-right font-medium whitespace-nowrap">Deveria pagar</th>
                <th className="py-2 pl-3 text-right font-medium whitespace-nowrap">Pagou</th>
                <th className="py-2 pl-3 text-right font-medium whitespace-nowrap">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {g.members.map((m) => {
                const bal = g.balances.get(m.profile_id) ?? 0
                return (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="py-2">
                      <span className="flex items-center gap-2">
                        <Avatar name={m.profile!.name} className="size-7 text-xs" />
                        {m.profile!.name}
                      </span>
                    </td>
                    <td className="py-2 pl-3 text-right">
                      <Amount minor={g.budgetParts.get(m.profile_id) ?? 0} />
                    </td>
                    <td className="py-2 pl-3 text-right">
                      <Amount minor={g.owed.get(m.profile_id) ?? 0} />
                    </td>
                    <td className="py-2 pl-3 text-right">
                      <Amount minor={g.paid.get(m.profile_id) ?? 0} />
                    </td>
                    <td className="py-2 pl-3 text-right font-medium">
                      {bal === 0 ? <span className="text-muted-foreground">quite</span> : <Amount minor={bal} signed={bal > 0 ? 'income' : 'expense'} />}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
          {budget > 0 && (
            <div className="mt-4">
              <ProgressBar value={g.spentDone} max={budget} over={g.spentDone > budget} />
            </div>
          )}
        </Panel>
        <Panel title="Acerto de contas">
          {transfers.length === 0 ? (
            <p className="text-sm text-muted-foreground">Ninguém deve nada a ninguém neste mês.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {transfers.map((t) => (
                <li key={`${t.from}-${t.to}`} className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{name(t.from)}</span>
                  <ArrowRight className="size-4 text-muted-foreground" aria-label="paga para" />
                  <span className="font-medium">{name(t.to)}</span>
                  <Amount minor={t.amount_minor} className="ml-auto font-semibold" />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-muted-foreground">Considera os gastos compartilhados realizados no mês.</p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Gastos compartilhados" className="xl:col-span-2">
          {g.expenses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum gasto compartilhado neste mês. Ao lançar, escolha o grupo em "Mais opções", ou compartilhe uma conta com o grupo.
            </p>
          ) : (
            <ul className="divide-y">
              {g.expenses.map((t) => {
                const brlParts = g.partsOf(g.brl(t))
                return (
                  <li key={t.id} className="py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="tabular w-12 text-sm text-muted-foreground">{shortDate(t.date)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {t.description}
                          {t.status === 'planned' && <span className="ml-2 rounded-full border border-dashed px-2 py-0.5 text-xs font-normal text-muted-foreground">Previsto</span>}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {g.categoryName(t.category_id)} · pago por {name(t.owner_id)}
                        </span>
                      </span>
                      <Amount minor={t.amount_minor} currency={t.currency} className="font-medium" />
                    </div>
                    {(
                      <p className="mt-1 pl-15 text-xs text-muted-foreground">
                        {g.members.map((m, i) => (
                          <span key={m.id}>
                            {i > 0 && ' · '}
                            {m.profile!.name} <Amount minor={brlParts.get(m.profile_id) ?? 0} />
                          </span>
                        ))}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
        <Panel title="Por categoria">
          {g.byCategory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem gastos realizados.</p>
          ) : (
            <ul className="divide-y">
              {g.byCategory.map(([c, v]) => (
                <li key={c} className="flex justify-between py-2 text-sm">
                  <span>{c}</span>
                  <Amount minor={v} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
