import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { useState } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { brl, brlCompact } from '@/lib/format'
import { CHART } from '@/components/chart-tokens'

type Point = { month: string; actual?: number; projected?: number }

const monthShort = (m: string) => format(parseISO(`${m}-01`), 'MMM/yy', { locale: ptBR })
/** 0..max in 4 round steps (1, 2, 2.5 or 5 × 10ⁿ), so the axis reads cleanly for any balance. */
export function niceTicks(max: number, steps = 4): number[] {
  if (max <= 0) return [0, 100_000]
  const raw = max / steps
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const n = Math.ceil(max / step)
  return Array.from({ length: n + 1 }, (_, i) => i * step)
}

/** Clean ticks for any range; includes zero, so a negative balance shows below the baseline. */
export function niceRange(min: number, max: number, steps = 4): number[] {
  if (min >= 0) return niceTicks(max, steps)
  const hi = Math.max(0, max)
  const raw = (hi - min) / steps
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const lo = Math.floor(min / step) * step
  const n = Math.ceil((hi - lo) / step)
  return Array.from({ length: n + 1 }, (_, i) => lo + i * step)
}

const SERIES = CHART.series

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { dataKey: string; value: number }[]; label?: string }) {
  if (!active || !payload?.length || !label) return null
  const actual = payload.find((p) => p.dataKey === 'actual')
  const projected = payload.find((p) => p.dataKey === 'projected')
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="mb-1 font-medium capitalize">{format(parseISO(`${label}-01`), 'MMMM yyyy', { locale: ptBR })}</p>
      {actual && <p className="tabular">Realizado: {brl(actual.value)}</p>}
      {projected && !actual && <p className="tabular">Previsto: {brl(projected.value)}</p>}
    </div>
  )
}

/** One entity (saldo) in one color: solid = realizado, dashed = previsto, split by the "hoje" rule. */
export function ProjectionChart({ data, today }: { data: Point[]; today: string }) {
  const [asTable, setAsTable] = useState(false)
  const todayValue = data.find((p) => p.month === today)?.actual
  const values = data.flatMap((p) => [p.actual, p.projected].filter((v): v is number => v !== undefined))
  const yTicks = niceRange(Math.min(0, ...values), Math.max(...values))
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-0.5 w-5 rounded" style={{ background: SERIES }} />
          Realizado
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-0 w-5 border-t-2 border-dashed" style={{ borderColor: SERIES }} />
          Previsto
        </span>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          className="ml-auto text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {asTable ? 'Ver gráfico' : 'Ver como tabela'}
        </button>
      </div>
      {asTable ? (
        <table className="w-full text-sm">
          <caption className="sr-only">Saldo no fim de cada mês</caption>
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 font-medium">Mês</th>
              <th className="py-2 text-right font-medium">Saldo</th>
              <th className="py-2 text-right font-medium">Tipo</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.month} className="border-b last:border-0">
                <td className="py-1.5 capitalize">{monthShort(p.month)}</td>
                <td className="tabular py-1.5 text-right">{brl(p.actual ?? p.projected ?? 0)}</td>
                <td className="py-1.5 text-right text-muted-foreground">{p.actual !== undefined ? 'Realizado' : 'Previsto'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-64" role="img" aria-label="Saldo em contas: realizado nos últimos meses e previsto para os próximos 12, a partir de zero. Use 'Ver como tabela' para os valores.">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="saldo-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={SERIES} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={SERIES} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={CHART.gridline} />
              <XAxis
                dataKey="month"
                tickFormatter={monthShort}
                tickLine={false}
                axisLine={false}
                tick={{ fill: CHART.tick, fontSize: 12 }}
                interval="preserveStartEnd"
                tickMargin={8}
              />
              <YAxis
                tickFormatter={brlCompact}
                tickLine={false}
                axisLine={false}
                width={72}
                tick={{ fill: CHART.tick, fontSize: 12 }}
                domain={[yTicks[0], yTicks[yTicks.length - 1]]}
                ticks={yTicks}
              />
              {yTicks[0] < 0 && <ReferenceLine y={0} stroke={CHART.reference} />}
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: CHART.reference, strokeDasharray: '3 3' }} />
              <ReferenceLine
                x={today}
                stroke={CHART.reference}
                strokeWidth={1}
                label={{ value: 'hoje', position: 'top', fill: CHART.label, fontSize: 12, fontWeight: 600 }}
              />
              <Area type="monotone" dataKey="actual" stroke={SERIES} strokeWidth={2} fill="url(#saldo-fill)" dot={false} isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />
              <Area type="monotone" dataKey="projected" stroke={SERIES} strokeWidth={2} strokeDasharray="5 4" fill="url(#saldo-fill)" fillOpacity={0.5} dot={false} isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />
              {todayValue !== undefined && (
                <ReferenceDot x={today} y={todayValue} r={4.5} fill={SERIES} stroke={CHART.surface} strokeWidth={2} ifOverflow="extendDomain" />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
