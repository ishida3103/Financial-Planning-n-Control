import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, ChevronRight as Go, Info, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Segmented } from '@/components/page'
import { GroupOverview } from '@/features/groups/GroupOverview'
import { useMyGroups, type MyGroup } from '@/features/groups/useMyGroups'
import { Link } from 'react-router'
import { useUi } from '@/app/ui-state'
import { CategoryIcon } from '@/components/category-icon'
import { Button } from '@/components/ui/button'
import { useEntryDialog } from '@/features/transactions/TransactionDialog'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { brl, monthLabel, shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ProjectionChart } from './ProjectionChart'
import { useDashboard, type DashboardModel } from './useDashboard'
import { OVERSPEND_HATCH } from '@/components/chart-tokens'

function Panel({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border bg-card p-5', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

const rowLink = 'rounded-lg outline-none transition-colors hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring'

function Kpi({
  label,
  value,
  foot,
  trend,
  to,
  children,
}: {
  label: string
  value: string
  foot: ReactNode
  trend?: 'up' | 'down'
  to: string
  children?: ReactNode
}) {
  return (
    <Link to={to} className={cn('group block rounded-xl border bg-card p-4 sm:p-5', rowLink, 'hover:border-foreground/15 hover:bg-card')}>
      <p className="flex items-center justify-between text-sm text-muted-foreground">
        {label}
        <Go className="size-4 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
      </p>
      <p className="tabular mt-1.5 text-xl font-semibold tracking-tight sm:mt-2 sm:text-2xl">{value}</p>
      {children}
      <p
        className={cn(
          'mt-1 flex items-center gap-1 text-sm',
          trend === 'up' && 'text-positive',
          trend === 'down' && 'text-negative',
          !trend && 'text-muted-foreground',
        )}
      >
        {trend === 'up' && <ArrowUpRight className="size-4" aria-hidden />}
        {trend === 'down' && <ArrowDownRight className="size-4" aria-hidden />}
        {foot}
      </p>
    </Link>
  )
}

function BudgetRow({ row }: { row: DashboardModel['budget'][number] }) {
  const over = row.planned > 0 ? row.spent - row.planned : 0
  const pct = row.planned > 0 ? Math.min(100, Math.round((row.spent / row.planned) * 100)) : 100
  return (
    <li>
      <Link
        to="/orcamento"
        className={cn(
          'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-2 py-2.5 sm:grid-cols-[9rem_1fr_14rem]',
          rowLink,
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <CategoryIcon icon={row.icon} color={row.color} size="sm" />
          <span className="truncate text-sm font-medium">{row.name}</span>
        </span>
        <span className="col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-muted sm:col-span-1 sm:col-start-2 sm:row-start-1" aria-hidden>
          <span
            className="block h-full rounded-full"
            style={{
              width: `${pct}%`,
              background: over > 0 ? OVERSPEND_HATCH : row.color,
            }}
          />
        </span>
        <span className="tabular text-right text-sm">
          {brl(row.spent)} <span className="text-muted-foreground">{row.planned > 0 ? `de ${brl(row.planned)}` : 'sem planejado'}</span>
          {over > 0 && <span className="block text-xs font-medium text-negative">{brl(over)} acima do planejado</span>}
        </span>
      </Link>
    </li>
  )
}

/** Next month's committed spending and its share of the month's income. */
function CommitmentCard({ c }: { c: DashboardModel['commitment'] }) {
  const month = monthLabel(c.month).split(' ')[0].toLowerCase()
  const over = c.pct !== null && c.pct > 100
  const parts = [
    { label: 'Faturas de cartão', value: c.parts.cards, to: '/cartoes' },
    { label: 'Contas e recorrências', value: c.parts.bills, to: '/recorrencias' },
    { label: 'Financiamentos', value: c.parts.debts, to: '/dividas' },
  ]
  return (
    <section aria-labelledby="commitment-title" className="grid gap-5 rounded-xl border bg-card p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-8">
      <div className="min-w-0">
        <h2 id="commitment-title" className="text-sm text-muted-foreground">
          Já comprometido em {month}
        </h2>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="tabular text-xl font-semibold tracking-tight sm:text-2xl">{brl(c.total)}</span>
          {c.pct !== null && (
            <span className={cn('tabular text-base font-semibold', over ? 'text-negative' : 'text-foreground')}>
              {c.pct}% <span className="font-normal text-muted-foreground">da renda</span>
            </span>
          )}
        </p>
        <span
          role="meter"
          aria-label={`Renda de ${month} já comprometida`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, c.pct ?? 0)}
          aria-valuetext={c.pct === null ? 'sem renda informada' : `${c.pct}%`}
          className="mt-3 block h-2 overflow-hidden rounded-full bg-muted"
        >
          <span className={cn('block h-full rounded-full', over ? 'bg-negative' : 'bg-primary')} style={{ width: `${Math.min(100, c.pct ?? 0)}%` }} />
        </span>
        <p className="mt-2 text-sm text-muted-foreground">
          {c.incomeSource === 'planned' && <>Renda prevista para {month}: {brl(c.income)}</>}
          {c.incomeSource === 'profile' && <>Sobre a renda mensal do perfil: {brl(c.income)}</>}
          {c.incomeSource === 'none' && (
            <>
              Informe sua renda em{' '}
              <Link to="/configuracoes" className="font-medium text-primary hover:underline">
                Configurações
              </Link>{' '}
              ou crie uma recorrência de ganho para ver a porcentagem.
            </>
          )}
          {over && <span className="block font-medium text-negative">{brl(c.total - c.income)} acima da renda.</span>}
        </p>
      </div>
      <ul className="-mx-2 flex flex-col self-center">
        {parts.map((p) => (
          <li key={p.label}>
            <Link to={p.to} className={cn('flex items-center justify-between gap-3 px-2 py-1.5 text-sm', rowLink)}>
              <span className="text-muted-foreground">{p.label}</span>
              <span className="tabular font-medium">{brl(p.value)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** "Só eu" or one of the groups (RF-40). */
function ViewSwitch({ value, onChange, groups }: { value: string; onChange: (v: string) => void; groups: MyGroup[] }) {
  if (groups.length === 0)
    return (
      <div role="group" aria-label="Visão" className="flex rounded-lg border bg-background p-0.5 text-sm">
        <span aria-current="true" className="rounded-md bg-brand-soft px-3 py-1.5 font-medium text-primary">
          Só eu
        </span>
        <Link to="/grupos" className="rounded-md px-3 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
          Grupos
        </Link>
      </div>
    )
  return <Segmented label="Visão" value={value} options={[{ value: 'me', label: 'Só eu' }, ...groups.map((g) => ({ value: g.id, label: g.name }))]} onChange={onChange} />
}

export function DashboardPage() {
  const month = useUi((s) => s.month)
  const shiftMonth = useUi((s) => s.shiftMonth)
  const m = useDashboard(month)
  const groups = useMyGroups()
  const [view, setView] = useState('me')
  const group = groups.find((g) => g.id === view)
  const openNew = useEntryDialog((s) => s.openNew)
  const spentPct = m.plannedMinor > 0 ? Math.round((m.spentMinor / m.plannedMinor) * 100) : null

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="mr-1 text-2xl font-semibold tracking-tight">Painel</h1>
          <div className="flex items-center rounded-lg border bg-background">
            <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => shiftMonth(-1)}>
              <ChevronLeft />
            </Button>
            <span className="min-w-32 text-center text-sm font-medium" aria-live="polite">
              {monthLabel(month)}
            </span>
            <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => shiftMonth(1)}>
              <ChevronRight />
            </Button>
          </div>
          <ViewSwitch value={view} onChange={setView} groups={groups} />
          <Button className="w-full sm:ml-auto sm:w-auto" onClick={() => openNew()}>
            <Plus aria-hidden />
            Novo lançamento
          </Button>
        </div>
      </header>
      {group ? (
        <GroupOverview group={group} month={month} />
      ) : (
      <>

      {m.isExample && (
      <div role="note" className="flex items-start gap-3 rounded-xl border border-primary/15 bg-brand-soft px-4 py-3 text-sm text-brand-soft-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <p>
          <strong className="font-semibold">Estes números são um exemplo.</strong> O painel passa a usar os seus dados assim que você
          cadastrar uma conta ou fizer o primeiro lançamento.{' '}
          <Link to="/contas" className="font-semibold underline">
            Ver contas
          </Link>
        </p>
      </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi
          to="/investimentos"
          label="Patrimônio líquido"
          value={brl(m.netWorthMinor)}
          trend={m.isExample ? 'up' : undefined}
          foot={m.netWorthFoot}
        />
        <Kpi to="/contas" label="Saldo em contas" value={brl(m.accountsBalanceMinor)} foot={`${m.accountsCount} ${m.accountsCount === 1 ? 'conta' : 'contas'}`} />
        <Kpi to="/orcamento" label="Gasto no mês" value={brl(m.spentMinor)} foot={spentPct === null ? 'sem orçamento no mês' : `${spentPct}% de ${brl(m.plannedMinor)} planejados`}>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, spentPct ?? 0)}%` }} />
          </span>
        </Kpi>
        <Kpi
          to="/investimentos"
          label="Investido"
          value={brl(m.investedMinor)}
          trend={m.isExample ? 'up' : undefined}
          foot={m.investedFoot}
        />
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">
        Patrimônio = contas + cofrinhos + investimentos − dívidas ({m.debtNote}).
      </p>

      <CommitmentCard c={m.commitment} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Saldo em contas · próximos 12 meses" className="xl:col-span-2">
          <ProjectionChart data={m.projection} today={m.todayMonth} />
        </Panel>
        <Panel
          title="Últimos lançamentos"
          action={
            <Link to="/lancamentos" className="text-sm font-medium text-primary hover:underline">
              Ver todos
            </Link>
          }
        >
          {m.recent.length === 0 && <p className="text-sm text-muted-foreground">Nenhum lançamento realizado ainda.</p>}
          <ul className="-mx-2 flex flex-col">
            {m.recent.map((t, i) => (
              <li key={i}>
                <Link to="/lancamentos" className={cn('flex items-center gap-3 px-2 py-2.5', rowLink)}>
                  <CategoryIcon icon={t.icon} color={t.color} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{t.description}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t.category} · {shortDate(t.date)}
                    </span>
                  </span>
                  <span className={cn('tabular text-sm font-medium', t.amount > 0 && 'text-positive')}>
                    {t.amount > 0 ? '+' : '−'}
                    {brl(Math.abs(t.amount))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel
          title="Planejado x real"
          className="xl:col-span-2"
          action={
            spentPct === null ? (
              <Link to="/orcamento" className="text-sm font-medium text-primary hover:underline">
                Planejar o mês
              </Link>
            ) : (
              <span className="text-sm text-muted-foreground">{spentPct}% do orçamento usado</span>
            )
          }
        >
          {m.budget.length === 0 && <p className="text-sm text-muted-foreground">Nenhum gasto nem orçamento neste mês.</p>}
          <ul className="-mx-2 flex flex-col">
            {m.budget.map((row) => (
              <BudgetRow key={row.name} row={row} />
            ))}
          </ul>
        </Panel>
        <Panel title="A pagar">
          {m.dues.length === 0 && <p className="text-sm text-muted-foreground">Nada previsto até o fim do mês.</p>}
          <ul className="-mx-2 flex flex-col">
            {m.dues.map((d) => (
              <li key={`${d.date}-${d.name}`}>
                <Link to={d.to} className={cn('flex items-center gap-3 px-2 py-2.5', rowLink)}>
                  <span className="grid w-10 shrink-0 place-items-center rounded-lg bg-muted py-1 text-center leading-tight">
                    <span className="tabular text-sm font-semibold">{d.date.slice(8)}</span>
                    <span className="text-xs text-muted-foreground">{format(parseISO(d.date), 'MMM', { locale: ptBR })}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{d.name}</span>
                    <span className="block text-xs text-muted-foreground">{d.detail}</span>
                  </span>
                  <span className="tabular text-sm font-medium">{brl(d.amount)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="tabular mt-3 flex justify-between border-t pt-3 text-sm">
            <span className="text-muted-foreground">Total até o fim do mês</span>
            <span className="font-semibold">{brl(m.dues.reduce((s, d) => s + d.amount, 0))}</span>
          </p>
        </Panel>
      </div>

      <Panel
        title="Metas"
        action={
          <Link to="/metas" className="text-sm font-medium text-primary hover:underline">
            Ver metas
          </Link>
        }
      >
        {m.goals.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhuma meta ainda.{' '}
            <Link to="/metas" className="font-medium text-primary underline">
              Criar um cofrinho
            </Link>
          </p>
        )}
        <ul className="-mx-2 grid grid-cols-1 gap-2 md:grid-cols-3">
          {m.goals.map((g) => {
            const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0
            return (
              <li key={g.name}>
                <Link to="/metas" className={cn('block px-2 py-2', rowLink)}>
                  <span className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">{g.name}</span>
                    <span className="tabular text-muted-foreground">{pct}%</span>
                  </span>
                  <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="tabular mt-1 block text-xs text-muted-foreground">
                    {brl(g.saved)} de {brl(g.target)} · até {g.due}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </Panel>
      </>
      )}
    </div>
  )
}
