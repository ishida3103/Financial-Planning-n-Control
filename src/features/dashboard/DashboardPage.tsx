import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, ChevronRight as Go, Info, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useUi } from '@/app/ui-state'
import { CategoryIcon } from '@/components/category-icon'
import { Button } from '@/components/ui/button'
import { useCollection } from '@/data/hooks'
import { brl, monthLabel, shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { EXAMPLE } from './example-data'
import { ProjectionChart } from './ProjectionChart'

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

function BudgetRow({ row }: { row: (typeof EXAMPLE.budget)[number] }) {
  const over = row.spent - row.planned
  const pct = Math.min(100, Math.round((row.spent / row.planned) * 100))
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
              background: over > 0 ? 'repeating-linear-gradient(135deg, var(--negative) 0 5px, #fca5a5 5px 8px)' : row.color,
            }}
          />
        </span>
        <span className="tabular text-right text-sm">
          {brl(row.spent)} <span className="text-muted-foreground">de {brl(row.planned)}</span>
          {over > 0 && <span className="block text-xs font-medium text-negative">{brl(over)} acima do planejado</span>}
        </span>
      </Link>
    </li>
  )
}

/** "Só eu" now; groups arrive later, so the second option leads to the Grupos screen meanwhile. */
function ViewSwitch() {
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
}

export function DashboardPage() {
  const month = useUi((s) => s.month)
  const shiftMonth = useUi((s) => s.shiftMonth)
  const { data: accounts = [] } = useCollection('accounts')
  const [entryNote, setEntryNote] = useState(false)
  const spentPct = Math.round((EXAMPLE.spentMinor / EXAMPLE.plannedMinor) * 100)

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
          <ViewSwitch />
          <Button className="w-full sm:ml-auto sm:w-auto" aria-expanded={entryNote} onClick={() => setEntryNote((v) => !v)}>
            <Plus aria-hidden />
            Novo lançamento
          </Button>
        </div>
        {entryNote && (
          <p role="status" className="rounded-lg border bg-card px-4 py-3 text-sm sm:ml-auto sm:max-w-md">
            Os lançamentos chegam na próxima etapa. Enquanto isso, deixe suas{' '}
            <Link to="/contas" className="font-semibold text-primary underline">
              contas
            </Link>{' '}
            e{' '}
            <Link to="/categorias" className="font-semibold text-primary underline">
              categorias
            </Link>{' '}
            prontas.
          </p>
        )}
      </header>

      <div role="note" className="flex items-start gap-3 rounded-xl border border-primary/15 bg-brand-soft px-4 py-3 text-sm text-emerald-950">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <p>
          <strong className="font-semibold">Estes números são um exemplo.</strong> O painel passa a usar os seus dados quando os
          lançamentos chegarem.{' '}
          {accounts.length > 0
            ? `Você já tem ${accounts.length} ${accounts.length === 1 ? 'conta cadastrada' : 'contas cadastradas'}.`
            : 'Enquanto isso, cadastre suas contas.'}{' '}
          <Link to="/contas" className="font-semibold underline">
            Ver contas
          </Link>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi
          to="/investimentos"
          label="Patrimônio líquido"
          value={brl(EXAMPLE.netWorthMinor)}
          trend="up"
          foot={`${brl(EXAMPLE.netWorthDeltaMinor)} em novembro`}
        />
        <Kpi to="/contas" label="Saldo em contas" value={brl(EXAMPLE.accountsBalanceMinor)} foot={`${EXAMPLE.accountsCount} contas`} />
        <Kpi to="/orcamento" label="Gasto no mês" value={brl(EXAMPLE.spentMinor)} foot={`${spentPct}% de ${brl(EXAMPLE.plannedMinor)} planejados`}>
          <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(100, spentPct)}%` }} />
          </span>
        </Kpi>
        <Kpi
          to="/investimentos"
          label="Investido"
          value={brl(EXAMPLE.investedMinor)}
          trend="up"
          foot={`${EXAMPLE.investedDeltaPct.toLocaleString('pt-BR')}% no mês`}
        />
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">
        Patrimônio = contas + investimentos − dívidas ({brl(EXAMPLE.debtMinor)} entre fatura e financiamento).
      </p>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Saldo em contas · próximos 12 meses" className="xl:col-span-2">
          <ProjectionChart data={EXAMPLE.projection} today="2026-12" />
        </Panel>
        <Panel
          title="Últimos lançamentos"
          action={
            <Link to="/lancamentos" className="text-sm font-medium text-primary hover:underline">
              Ver todos
            </Link>
          }
        >
          <ul className="-mx-2 flex flex-col">
            {EXAMPLE.recent.map((t, i) => (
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
          action={<span className="text-sm text-muted-foreground">{spentPct}% do orçamento usado</span>}
        >
          <ul className="-mx-2 flex flex-col">
            {EXAMPLE.budget.map((row) => (
              <BudgetRow key={row.name} row={row} />
            ))}
          </ul>
        </Panel>
        <Panel title="A pagar">
          <ul className="-mx-2 flex flex-col">
            {EXAMPLE.dues.map((d) => (
              <li key={d.name}>
                <Link to={d.to} className={cn('flex items-center gap-3 px-2 py-2.5', rowLink)}>
                  <span className="grid w-10 shrink-0 place-items-center rounded-lg bg-muted py-1 text-center leading-tight">
                    <span className="tabular text-sm font-semibold">{d.date.slice(8)}</span>
                    <span className="text-[11px] text-muted-foreground">dez</span>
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
            <span className="font-semibold">{brl(EXAMPLE.dues.reduce((s, d) => s + d.amount, 0))}</span>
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
        <ul className="-mx-2 grid grid-cols-1 gap-2 md:grid-cols-3">
          {EXAMPLE.goals.map((g) => {
            const pct = Math.round((g.saved / g.target) * 100)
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
    </div>
  )
}
