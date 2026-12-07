import { addDays, eachDayOfInterval, endOfMonth, format, parseISO, startOfWeek, subWeeks } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useUi } from '@/app/ui-state'
import { CategoryIcon } from '@/components/category-icon'
import { Amount, EmptyState, MonthStepper, PageHeader, Panel, Segmented } from '@/components/page'
import { useCollection } from '@/data/hooks'
import { monthsBetween, shiftMonth, toMonth } from '@/domain/dates'
import { effectiveMonth, rootCategory } from '@/domain/plan'
import { useFinance } from '@/features/finance/useFinance'
import { niceTicks } from '@/features/dashboard/ProjectionChart'
import { brl, brlCompact } from '@/lib/format'
import { CAT, CHART } from '@/components/chart-tokens'

type Grain = 'day' | 'week' | 'month' | 'year'
type Measure = 'income' | 'expense' | 'invested'

/** Fixed categorical order (DESIGN.md): the same measure always wears the same hue. */
const SERIES: { key: Measure; label: string; color: string }[] = [
  { key: 'income', label: 'Ganhos', color: CAT[1] },
  { key: 'expense', label: 'Gastos', color: CAT[2] },
  { key: 'invested', label: 'Investido', color: CAT[3] },
]

const GRAINS = [
  { value: 'day', label: 'Dia' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
  { value: 'year', label: 'Ano' },
] as const

interface Bucket {
  key: string
  label: string
  long: string
  income: number
  expense: number
  invested: number
}

/** Realized ganhos, gastos and aportes by day, week, month or year, grouped by category (RF-14). */
export function ReportsPage() {
  const f = useFinance()
  const { data: trades = [] } = useCollection('assetTrades')
  const { data: assets = [] } = useCollection('assets')
  const month = useUi((s) => s.month)
  const [grain, setGrain] = useState<Grain>('month')
  const [selected, setSelected] = useState<string | null>(null)
  const [breakdown, setBreakdown] = useState<'expense' | 'income'>('expense')
  const [asTable, setAsTable] = useState(false)

  const { buckets, keyOf } = useMemo(() => {
    let keys: string[]
    let keyOf: (date: string, eff: string) => string
    let label: (k: string) => string
    let long: (k: string) => string
    if (grain === 'day') {
      keys = eachDayOfInterval({ start: parseISO(`${month}-01`), end: endOfMonth(parseISO(`${month}-01`)) }).map((d) => format(d, 'yyyy-MM-dd'))
      keyOf = (date) => date
      label = (k) => k.slice(8)
      long = (k) => format(parseISO(k), "EEEE, d 'de' MMMM", { locale: ptBR })
    } else if (grain === 'week') {
      const last = startOfWeek(parseISO(f.today), { weekStartsOn: 1 })
      keys = Array.from({ length: 12 }, (_, i) => format(subWeeks(last, 11 - i), 'yyyy-MM-dd'))
      keyOf = (date) => format(startOfWeek(parseISO(date), { weekStartsOn: 1 }), 'yyyy-MM-dd')
      label = (k) => format(parseISO(k), 'dd/MM')
      long = (k) => `Semana de ${format(parseISO(k), 'dd/MM')} a ${format(addDays(parseISO(k), 6), 'dd/MM')}`
    } else if (grain === 'month') {
      keys = monthsBetween(shiftMonth(toMonth(f.today), -11), toMonth(f.today))
      keyOf = (_, eff) => eff
      label = (k) => format(parseISO(`${k}-01`), 'MMM', { locale: ptBR })
      long = (k) => format(parseISO(`${k}-01`), 'MMMM yyyy', { locale: ptBR })
    } else {
      const years = new Set([f.today.slice(0, 4), ...f.transactions.map((t) => t.date.slice(0, 4)), ...trades.map((t) => t.date.slice(0, 4))])
      keys = [...years].sort().slice(-6)
      keyOf = (_, eff) => eff.slice(0, 4)
      label = (k) => k
      long = (k) => k
    }
    const map = new Map<string, Bucket>(keys.map((k) => [k, { key: k, label: label(k), long: long(k), income: 0, expense: 0, invested: 0 }]))
    for (const t of f.transactions) {
      if (t.status !== 'done' || t.kind === 'transfer') continue
      const b = map.get(keyOf(t.date, effectiveMonth(t)))
      if (b) b[t.kind] += f.txBrl(t)
    }
    for (const tr of trades) {
      if (tr.kind === 'income') continue
      const asset = assets.find((a) => a.id === tr.asset_id)
      const b = map.get(keyOf(tr.date, toMonth(tr.date)))
      const brlValue = asset ? f.toBrl(tr.amount_minor, asset.currency, tr.date) : null
      if (b && brlValue !== null) b.invested += tr.kind === 'buy' ? brlValue : -brlValue
    }
    return { buckets: [...map.values()], keyOf }
  }, [grain, month, f, trades, assets])

  const inScope = (date: string, eff: string) => {
    const k = keyOf(date, eff)
    return selected ? k === selected : buckets.some((b) => b.key === k)
  }

  const byCategory = useMemo(() => {
    const map = new Map<string | null, number>()
    for (const t of f.transactions) {
      if (t.status !== 'done' || t.kind !== breakdown || !inScope(t.date, effectiveMonth(t))) continue
      const root = rootCategory(f.categories, t.category_id)
      map.set(root, (map.get(root) ?? 0) + f.txBrl(t))
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, breakdown, selected, buckets])

  const totals = (selected ? buckets.filter((b) => b.key === selected) : buckets).reduce(
    (s, b) => ({ income: s.income + b.income, expense: s.expense + b.expense, invested: s.invested + b.invested }),
    { income: 0, expense: 0, invested: 0 },
  )
  const catTotal = byCategory.reduce((s, [, v]) => s + v, 0)
  const ticks = niceTicks(Math.max(0, ...buckets.flatMap((b) => [b.income, b.expense, b.invested])))
  const selectedBucket = buckets.find((b) => b.key === selected)
  const empty = buckets.every((b) => !b.income && !b.expense && !b.invested)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Relatórios" description="Ganhos, gastos e aportes realizados. Compras no cartão contam no mês da fatura." />
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Agrupar por" value={grain} options={GRAINS} onChange={(g) => (setGrain(g), setSelected(null))} />
        {grain === 'day' && <MonthStepper />}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {SERIES.map((s) => (
          <div key={s.key} className="rounded-xl border bg-card p-4 sm:p-5">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
              {selectedBucket ? ` · ${selectedBucket.long}` : ''}
            </p>
            <p className="tabular mt-1.5 text-xl font-semibold tracking-tight">
              <Amount minor={totals[s.key]} />
            </p>
          </div>
        ))}
      </div>

      <Panel
        title="Por período"
        action={
          <button type="button" onClick={() => setAsTable((v) => !v)} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            {asTable ? 'Ver gráfico' : 'Ver como tabela'}
          </button>
        }
      >
        {empty ? (
          <EmptyState title="Nada realizado neste período">Os relatórios usam lançamentos realizados. Lance ou importe o extrato para ver os totais.</EmptyState>
        ) : asTable ? (
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela de ganhos, gastos e investido">
            <table className="w-full text-sm">
              <caption className="sr-only">Ganhos, gastos e investido por período</caption>
              <thead className="text-left text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 font-medium">Período</th>
                  {SERIES.map((s) => (
                    <th key={s.key} className="py-2 text-right font-medium">
                      {s.label}
                    </th>
                  ))}
                  <th className="py-2 text-right font-medium">Resultado</th>
                </tr>
              </thead>
              <tbody>
                {buckets.map((b) => (
                  <tr key={b.key} className="border-b last:border-0">
                    <td className="py-1.5 capitalize">{b.long}</td>
                    {SERIES.map((s) => (
                      <td key={s.key} className="tabular py-1.5 text-right">
                        {brl(b[s.key])}
                      </td>
                    ))}
                    <td className="py-1.5 text-right">
                      <Amount minor={b.income - b.expense} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
              {SERIES.map((s) => (
                <span key={s.key} className="flex items-center gap-2">
                  <span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color }} />
                  {s.label}
                </span>
              ))}
              <span className="ml-auto">Clique numa barra para ver as categorias daquele período.</span>
            </div>
            <div className="h-72" role="img" aria-label="Barras de ganhos, gastos e investido por período. Use 'Ver como tabela' para os valores.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={buckets}
                  margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                  barGap={2}
                  barCategoryGap={grain === 'day' ? '15%' : '25%'}
                  onClick={(e) => {
                    const k = (e as { activeLabel?: string } | null)?.activeLabel
                    if (k) setSelected((cur) => (cur === k ? null : k))
                  }}
                >
                  <CartesianGrid vertical={false} stroke={CHART.gridline} />
                  <XAxis dataKey="key" tickFormatter={(k: string) => buckets.find((b) => b.key === k)?.label ?? k} tickLine={false} axisLine={false} tick={{ fill: CHART.tick, fontSize: 12 }} tickMargin={8} interval="preserveStartEnd" />
                  <YAxis tickFormatter={brlCompact} tickLine={false} axisLine={false} width={72} tick={{ fill: CHART.tick, fontSize: 12 }} domain={[0, ticks[ticks.length - 1]]} ticks={ticks} />
                  <Tooltip
                    cursor={{ fill: CHART.cursorFill }}
                    content={({ active, label }) => {
                      const b = buckets.find((x) => x.key === label)
                      if (!active || !b) return null
                      return (
                        <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
                          <p className="mb-1 font-medium capitalize">{b.long}</p>
                          {SERIES.map((s) => (
                            <p key={s.key} className="tabular flex items-center gap-2">
                              <span aria-hidden className="size-2 rounded-sm" style={{ background: s.color }} />
                              {s.label}: {brl(b[s.key])}
                            </p>
                          ))}
                        </div>
                      )
                    }}
                  />
                  {SERIES.map((s) => (
                    <Bar
                      key={s.key}
                      dataKey={s.key}
                      name={s.label}
                      fill={s.color}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                      cursor="pointer"
                      fillOpacity={1}
                      shape={(props: unknown) => {
                        const p = props as { x: number; y: number; width: number; height: number; payload: Bucket }
                        const dim = selected && p.payload.key !== selected
                        const r = Math.min(4, p.width / 2, p.height)
                        if (p.height <= 0) return <g />
                        return (
                          <path
                            d={`M${p.x},${p.y + p.height}V${p.y + r}Q${p.x},${p.y} ${p.x + r},${p.y}H${p.x + p.width - r}Q${p.x + p.width},${p.y} ${p.x + p.width},${p.y + r}V${p.y + p.height}Z`}
                            fill={s.color}
                            opacity={dim ? 0.3 : 1}
                          />
                        )
                      }}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Panel>

      <Panel
        title={`Por categoria${selectedBucket ? ` · ${selectedBucket.long}` : ''}`}
        action={
          <div className="flex items-center gap-3">
            {selected && (
              <button type="button" onClick={() => setSelected(null)} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Ver todo o período
              </button>
            )}
            <Segmented
              label="Tipo"
              value={breakdown}
              options={[
                { value: 'expense', label: 'Gastos' },
                { value: 'income', label: 'Ganhos' },
              ]}
              onChange={setBreakdown}
            />
          </div>
        }
      >
        {byCategory.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum {breakdown === 'expense' ? 'gasto' : 'ganho'} realizado neste período.</p>
        ) : (
          <ul className="divide-y">
            {byCategory.map(([id, value]) => {
              const c = f.category(id)
              const pct = catTotal ? value / catTotal : 0
              return (
                <li key={id ?? 'none'} className="flex items-center gap-3 py-2.5">
                  <CategoryIcon icon={c?.icon ?? 'tag'} color={c?.color ?? CAT.other} />
                  <span className="w-40 truncate font-medium">{c?.name ?? 'Sem categoria'}</span>
                  <span className="hidden flex-1 sm:block" aria-hidden>
                    <span className="block h-2 rounded-full" style={{ width: `${Math.max(2, pct * 100)}%`, background: c?.color ?? CAT.other }} />
                  </span>
                  <span className="tabular w-12 text-right text-sm text-muted-foreground">{Math.round(pct * 100)}%</span>
                  <Amount minor={value} className="w-28 text-right font-medium" />
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </div>
  )
}
