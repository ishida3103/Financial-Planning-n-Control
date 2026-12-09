import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, Panel, Segmented } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useCollection, useCollectionMutations } from '@/data/hooks'
import { monthsBetween, shiftMonth, toMonth } from '@/domain/dates'
import { parseAmount } from '@/domain/money'
import { monthInputs } from '@/domain/plan'
import { project, scenarioDeltas } from '@/domain/projection'
import type { Scenario, ScenarioAdjustment } from '@/domain/schemas'
import { niceRange } from '@/features/dashboard/ProjectionChart'
import { usePlan } from '@/features/finance/usePlan'
import { brl, brlCompact, monthLabel } from '@/lib/format'
import { CAT, CHART } from '@/components/chart-tokens'

const BASE = CAT[1]
const SIM = CAT[2]
const monthShort = (m: string) => format(parseISO(`${m}-01`), 'MMM/yy', { locale: ptBR })

function AdjustmentForm({ scenario, onDone }: { scenario: Scenario; onDone: () => void }) {
  const { f } = usePlan()
  const { data: items = [] } = useCollection('wishItems')
  const { update } = useCollectionMutations('scenarios')
  const open = items.filter((i) => !i.purchased)
  const first = toMonth(f.today)
  const months = monthsBetween(first, shiftMonth(first, 11))
  const [type, setType] = useState<'wish' | 'change'>(open.length ? 'wish' : 'change')
  const [itemId, setItemId] = useState(open[0]?.id ?? '')
  const [start, setStart] = useState(first)
  const [installments, setInstallments] = useState(open[0]?.installments ?? 1)
  const [description, setDescription] = useState('')
  const [direction, setDirection] = useState<'in' | 'out'>('in')
  const [amount, setAmount] = useState('')
  const [duration, setDuration] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    let adj: ScenarioAdjustment
    if (type === 'wish') {
      if (!itemId) return setErrors({ item: 'Escolha um item.' })
      adj = { type: 'wish', item_id: itemId, start_month: start, installments }
    } else {
      const parsed = parseAmount(amount, 'BRL')
      const next: Record<string, string> = {}
      if (!description.trim()) next.description = 'Descreva, por exemplo "Aumento de salário".'
      if (!parsed || parsed.amountMinor <= 0) next.amount = 'Informe o valor por mês.'
      const months = duration ? Number(duration) : null
      if (months !== null && (!Number.isInteger(months) || months < 1 || months > 120)) next.duration = 'De 1 a 120 meses, ou vazio para sempre.'
      setErrors(next)
      if (Object.keys(next).length || !parsed) return
      adj = {
        type: 'change',
        description: description.trim(),
        monthly_delta_minor: direction === 'in' ? parsed.amountMinor : -parsed.amountMinor,
        start_month: start,
        months,
      }
    }
    await update.mutateAsync({ id: scenario.id, patch: { adjustments: [...scenario.adjustments, adj] } })
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Segmented
        label="Tipo de ajuste"
        value={type}
        options={[
          { value: 'wish', label: 'Comprar um desejo' },
          { value: 'change', label: 'Mudar ganho ou gasto' },
        ]}
        onChange={setType}
      />
      {type === 'wish' ? (
        open.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum item em aberto nas listas de desejos.</p>
        ) : (
          <>
            <Field label="Item" error={errors.item}>
              {(p) => (
                <NativeSelect
                  {...p}
                  value={itemId}
                  onChange={(e) => {
                    setItemId(e.target.value)
                    setInstallments(open.find((i) => i.id === e.target.value)?.installments ?? 1)
                  }}
                >
                  {open.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} · {brl(f.toBrl(i.price_minor, i.currency) ?? 0)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Comprar em">
                {(p) => (
                  <NativeSelect {...p} value={start} onChange={(e) => setStart(e.target.value)}>
                    {months.map((m) => (
                      <option key={m} value={m}>
                        {monthLabel(m)}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              <Field label="Pagamento">
                {(p) => (
                  <NativeSelect {...p} value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? 'À vista' : `${n}×`}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
            </div>
          </>
        )
      ) : (
        <>
          <Field label="Descrição" error={errors.description}>
            {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Aumento de salário" />}
          </Field>
          <Segmented
            label="Efeito"
            value={direction}
            options={[
              { value: 'in', label: 'Entra mais / gasta menos' },
              { value: 'out', label: 'Sai mais / ganha menos' },
            ]}
            onChange={setDirection}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Por mês" error={errors.amount}>
              {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />}
            </Field>
            <Field label="A partir de">
              {(p) => (
                <NativeSelect {...p} value={start} onChange={(e) => setStart(e.target.value)}>
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {monthShort(m)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="Meses" error={errors.duration} hint="Vazio = sempre">
              {(p) => <Input {...p} inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} />}
            </Field>
          </div>
        </>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">Adicionar ao cenário</Button>
      </DialogFooter>
    </form>
  )
}

function CompareChart({ rows }: { rows: { month: string; base: number; sim: number }[] }) {
  const [asTable, setAsTable] = useState(false)
  const ticks = niceRange(Math.min(...rows.flatMap((r) => [r.base, r.sim])), Math.max(...rows.flatMap((r) => [r.base, r.sim])))
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-0.5 w-5 rounded" style={{ background: BASE }} />
          Sem o cenário
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-0.5 w-5 rounded" style={{ background: SIM }} />
          Com o cenário
        </span>
        <button type="button" onClick={() => setAsTable((v) => !v)} className="ml-auto text-sm font-medium text-primary underline-offset-4 hover:underline">
          {asTable ? 'Ver gráfico' : 'Ver como tabela'}
        </button>
      </div>
      {asTable ? (
        <table className="w-full text-sm">
          <caption className="sr-only">Saldo previsto no fim de cada mês, sem e com o cenário</caption>
          <thead className="text-left text-muted-foreground">
            <tr className="border-b">
              <th className="py-2 font-medium">Mês</th>
              <th className="py-2 text-right font-medium">Sem o cenário</th>
              <th className="py-2 text-right font-medium">Com o cenário</th>
              <th className="py-2 text-right font-medium">Diferença</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month} className="border-b last:border-0">
                <td className="py-1.5 capitalize">{monthShort(r.month)}</td>
                <td className="py-1.5 text-right">
                  <Amount minor={r.base} />
                </td>
                <td className="py-1.5 text-right">
                  <Amount minor={r.sim} />
                </td>
                <td className="py-1.5 text-right">
                  <Amount minor={r.sim - r.base} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="h-64" role="img" aria-label="Saldo previsto para 12 meses, sem e com o cenário. Use 'Ver como tabela' para os valores.">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART.gridline} />
              <XAxis dataKey="month" tickFormatter={monthShort} tickLine={false} axisLine={false} tick={{ fill: CHART.tick, fontSize: 12 }} tickMargin={8} interval="preserveStartEnd" />
              <YAxis tickFormatter={brlCompact} tickLine={false} axisLine={false} width={72} tick={{ fill: CHART.tick, fontSize: 12 }} domain={[ticks[0], ticks[ticks.length - 1]]} ticks={ticks} />
              {ticks[0] < 0 && <ReferenceLine y={0} stroke={CHART.reference} />}
              <Tooltip
                cursor={{ stroke: CHART.reference, strokeDasharray: '3 3' }}
                content={({ active, label }) => {
                  const r = rows.find((x) => x.month === label)
                  if (!active || !r) return null
                  return (
                    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
                      <p className="mb-1 font-medium capitalize">{format(parseISO(`${r.month}-01`), 'MMMM yyyy', { locale: ptBR })}</p>
                      <p className="tabular">Sem o cenário: {brl(r.base)}</p>
                      <p className="tabular">Com o cenário: {brl(r.sim)}</p>
                    </div>
                  )
                }}
              />
              <Line type="monotone" dataKey="base" stroke={BASE} strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />
              <Line type="monotone" dataKey="sim" stroke={SIM} strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

/** Saved what-if scenarios compared with the base projection (RF-17, RF-18, RF-33). */
export function ScenariosPanel() {
  const { f, data, ready } = usePlan()
  const { data: scenarios = [] } = useCollection('scenarios')
  const { data: items = [] } = useCollection('wishItems')
  const { create, update, remove } = useCollectionMutations('scenarios')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const scenario = scenarios.find((s) => s.id === selectedId) ?? scenarios[0]

  const inputs = useMemo(() => monthInputs(data, 12), [data])
  const rows = useMemo(() => {
    const base = project(f.accountsTotalBrl, inputs)
    if (!scenario) return []
    const deltas = scenarioDeltas(scenario.adjustments, (id) => {
      const i = items.find((x) => x.id === id)
      return i ? f.toBrl(i.price_minor, i.currency) : null
    })
    const sim = project(f.accountsTotalBrl, inputs, deltas)
    return base.map((b, i) => ({ month: b.month, base: b.balance, sim: sim[i].balance }))
  }, [inputs, scenario, items, f])

  async function createScenario(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const row = await create.mutateAsync({ name: name.trim(), adjustments: [] })
    setSelectedId(row.id)
    setName('')
  }

  const last = rows.at(-1)
  const lowest = rows.reduce<(typeof rows)[number] | null>((lo, r) => (!lo || r.sim < lo.sim ? r : lo), null)
  const describe = (a: ScenarioAdjustment) => {
    if (a.type === 'wish') {
      const i = items.find((x) => x.id === a.item_id)
      return {
        title: i ? `Comprar ${i.name}` : 'Item removido da lista',
        detail: `${a.installments === 1 ? 'à vista' : `${a.installments}×`} a partir de ${monthLabel(a.start_month).toLowerCase()}`,
        value: i ? -(f.toBrl(i.price_minor, i.currency) ?? 0) : 0,
      }
    }
    return {
      title: a.description,
      detail: `por mês a partir de ${monthLabel(a.start_month).toLowerCase()}${a.months ? `, por ${a.months} meses` : ''}`,
      value: a.monthly_delta_minor,
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <div className="flex flex-col gap-1">
        <nav aria-label="Cenários" className="flex flex-col gap-1">
          {scenarios.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-current={s.id === scenario?.id ? 'true' : undefined}
              onClick={() => setSelectedId(s.id)}
              className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${s.id === scenario?.id ? 'bg-brand-soft text-primary' : 'hover:bg-muted'}`}
            >
              {s.name}
              <span className="block text-xs font-normal text-muted-foreground">{s.adjustments.length} ajustes</span>
            </button>
          ))}
        </nav>
        <form onSubmit={createScenario} className="mt-2 flex gap-2">
          <Input aria-label="Nome do novo cenário" placeholder="Novo cenário" value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" variant="outline" size="icon" aria-label="Criar cenário">
            <Plus />
          </Button>
        </form>
      </div>

      {!scenario ? (
        <EmptyState title="Nenhum cenário ainda">
          Crie um cenário, como "Trocar de carro" ou "Promoção", e adicione compras da lista de desejos ou mudanças de ganho e gasto. O saldo real não muda.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          <Panel
            title={scenario.name}
            action={
              <span className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
                  <Plus aria-hidden /> Adicionar ajuste
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    remove.mutate(scenario.id)
                    setSelectedId(null)
                    toast.success('Cenário descartado. Nada mudou nos seus dados.')
                  }}
                >
                  Descartar cenário
                </Button>
              </span>
            }
          >
            {scenario.adjustments.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem ajustes: igual ao cenário base.</p>
            ) : (
              <ul className="divide-y">
                {scenario.adjustments.map((a, idx) => {
                  const d = describe(a)
                  return (
                    <li key={idx} className="flex items-center gap-3 py-2">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">{d.title}</span>
                        <span className="block text-sm text-muted-foreground">{d.detail}</span>
                      </span>
                      <Amount minor={d.value} signed={d.value >= 0 ? 'income' : 'expense'} />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remover ajuste ${d.title}`}
                        onClick={() => update.mutate({ id: scenario.id, patch: { adjustments: scenario.adjustments.filter((_, j) => j !== idx) } })}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>

          {ready && last && (
            <Panel title="Saldo previsto em contas">
              <dl className="mb-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-muted-foreground">Em {monthLabel(last.month).toLowerCase()}, sem o cenário</dt>
                  <dd className="tabular text-lg font-semibold">
                    <Amount minor={last.base} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Com o cenário</dt>
                  <dd className="tabular text-lg font-semibold">
                    <Amount minor={last.sim} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Diferença</dt>
                  <dd className="tabular text-lg font-semibold">
                    <Amount minor={last.sim - last.base} />
                  </dd>
                </div>
              </dl>
              {lowest && lowest.sim < 0 && (
                <p className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-100">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Com este cenário, o saldo fica negativo em {monthLabel(lowest.month).toLowerCase()} (<Amount minor={lowest.sim} />
                  ).
                </p>
              )}
              <CompareChart rows={rows} />
            </Panel>
          )}
        </div>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Novo ajuste</DialogTitle>
            <DialogDescription>Simulação apenas: nenhum lançamento é criado.</DialogDescription>
          </DialogHeader>
          {adding && scenario && <AdjustmentForm scenario={scenario} onDone={() => setAdding(false)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
