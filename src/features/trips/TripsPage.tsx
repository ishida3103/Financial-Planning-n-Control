import { useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ListChecks, Pencil, Plane, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Avatar } from '@/app/ProfileSwitcher'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, PageHeader, Panel, ProgressBar, Stat } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { EndDateInput } from '@/components/end-date-input'
import { repositories } from '@/data'
import { useAllProfilesCollection, useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { MICROS } from '@/domain/fx'
import { formatMoney, money, parseAmount, toInputString } from '@/domain/money'
import type { Transaction, Trip, TripExpense } from '@/domain/schemas'
import { tripTotals } from '@/domain/trip'
import { useFinance } from '@/features/finance/useFinance'
import { useMyGroups } from '@/features/groups/useMyGroups'
import { useEntryDialog } from '@/features/transactions/TransactionDialog'
import { shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useMyTrips } from './useMyTrips'

const CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'ARS', 'CLP', 'JPY']
const dmy = (iso: string) => iso.split('-').reverse().join('/')

function TripForm({ initial, onDone }: { initial?: Trip; onDone: (id?: string) => void }) {
  const groups = useMyGroups()
  const client = useQueryClient()
  const [name, setName] = useState(initial?.name ?? '')
  const [destination, setDestination] = useState(initial?.destination ?? '')
  const [start, setStart] = useState(initial?.start_date ?? '')
  const [end, setEnd] = useState(initial?.end_date ?? '')
  const [currency, setCurrency] = useState(initial?.currency ?? 'BRL')
  const [budget, setBudget] = useState(initial ? toInputString(money(initial.budget_minor, initial.currency)) : '')
  const [groupId, setGroupId] = useState(initial?.group_id ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = budget.trim() ? parseAmount(budget, currency) : { amountMinor: 0 }
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Dê um nome, por exemplo "Chile 2027".'
    if (!start) next.start = 'Informe a ida.'
    if (!end) next.end = 'Informe a volta.'
    if (start && end && end < start) next.end = 'A volta precisa ser depois da ida.'
    if (!parsed || parsed.amountMinor < 0) next.budget = 'Use um valor como 8.000,00.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const input = { name: name.trim(), destination: destination.trim(), start_date: start, end_date: end, currency, budget_minor: parsed.amountMinor, group_id: groupId || null }
    if (initial) {
      await repositories.trips.update(initial.id, input)
      await client.invalidateQueries({ queryKey: ['trips'] })
      onDone(initial.id)
    } else {
      const t = await repositories.trips.create(input)
      await client.invalidateQueries({ queryKey: ['trips'] })
      toast.success('Viagem criada. Planeje os gastos e efetive quando pagar.')
      onDone(t.id)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome" error={errors.name}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Chile 2027" autoFocus />}
        </Field>
        <Field label="Destino">{(p) => <Input {...p} value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Santiago" />}</Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ida" error={errors.start}>
          {(p) => <Input {...p} type="date" value={start} onChange={(e) => setStart(e.target.value)} />}
        </Field>
        <Field label="Volta" error={errors.end}>
          {(p) => <EndDateInput {...p} start={start} value={end} onValueChange={setEnd} />}
        </Field>
      </div>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <Field label="Moeda">
          {(p) => (
            <NativeSelect {...p} value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!initial}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Orçamento" error={errors.budget}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="0,00" />}
        </Field>
      </div>
      {groups.length > 0 && (
        <Field label="Grupo que viaja junto (opcional)" hint="Os gastos de todos os membros marcados com a viagem entram no total.">
          {(p) => (
            <NativeSelect {...p} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">Só eu</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar' : 'Criar viagem'}</Button>
      </DialogFooter>
    </form>
  )
}

/** Planned spending of a trip (hotel, passagens…): only a plan until efetivado. Value in the trip currency. */
function PlannedForm({ trip, initial, onDone }: { trip: Trip; initial?: TripExpense; onDone: () => void }) {
  const f = useFinance()
  const client = useQueryClient()
  const [description, setDescription] = useState(initial?.description ?? '')
  const [amount, setAmount] = useState(initial ? toInputString(money(initial.amount_minor, trip.currency)) : '')
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? '')
  const [date, setDate] = useState(initial?.date ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const categories = f.categories.filter((c) => c.kind === 'expense')

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseAmount(amount, trip.currency)
    const next: Record<string, string> = {}
    if (!description.trim()) next.description = 'Descreva o gasto, por exemplo "Hotel".'
    if (!parsed || parsed.amountMinor <= 0) next.amount = 'Informe um valor maior que zero, como 1.200,00.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const input = { trip_id: trip.id, description: description.trim(), amount_minor: parsed.amountMinor, category_id: categoryId || null, date: date || null }
    if (initial) await repositories.tripExpenses.update(initial.id, input)
    else await repositories.tripExpenses.create(input)
    await client.invalidateQueries({ queryKey: ['tripExpenses'] })
    toast.success(initial ? 'Gasto planejado atualizado.' : 'Gasto planejado. Efetive quando pagar.')
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Descrição" error={errors.description}>
        {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Hotel" autoFocus />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Valor previsto (${trip.currency})`} error={errors.amount}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />}
        </Field>
        <Field label="Data prevista" hint="Opcional">
          {(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </div>
      <Field label="Categoria">
        {(p) => (
          <NativeSelect {...p} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Sem categoria</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar' : 'Planejar'}</Button>
      </DialogFooter>
    </form>
  )
}

/** Viagens (RF-50, RF-51, RF-58): budget in the trip currency, planned spending that becomes lançamentos, real spending by category and by member. */
export function TripsPage() {
  const me = useSession((s) => s.activeProfileId)
  const f = useFinance()
  const trips = useMyTrips()
  const groups = useMyGroups()
  const client = useQueryClient()
  const openNew = useEntryDialog((s) => s.openNew)
  const openEdit = useEntryDialog((s) => s.openEdit)
  const { data: allTx = [] } = useAllProfilesCollection('transactions')
  const { data: allCategories = [] } = useAllProfilesCollection('categories')
  const { data: profiles = [] } = useCollection('profiles')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { data: allPlans = [] } = useAllProfilesCollection('tripExpenses')
  const [editing, setEditing] = useState<Trip | 'new' | null>(null)
  const [editingPlan, setEditingPlan] = useState<TripExpense | 'new' | null>(null)
  const trip = trips.find((t) => t.id === selectedId) ?? trips[0]

  /** Value of a lançamento in the trip currency: same currency as is; otherwise through BRL at the date's rate. */
  const inTrip = (t: Transaction, tr: Trip): number | null => {
    if (t.currency === tr.currency) return t.amount_minor
    const brlValue = f.txBrl(t)
    if (tr.currency === 'BRL') return brlValue
    const r = f.rate(tr.currency, t.date)
    return r ? Math.round((brlValue * MICROS) / r) : null
  }

  const data = useMemo(() => {
    if (!trip) return null
    const txs = allTx.filter((t) => t.trip_id === trip.id && t.kind === 'expense').sort((a, b) => b.date.localeCompare(a.date))
    const values = txs.map((t) => ({ id: t.id, value: inTrip(t, trip) }))
    const byCat = new Map<string, number>()
    const byMember = new Map<string, number>()
    txs.forEach((t, i) => {
      const v = values[i].value
      if (v === null) return
      const cat = allCategories.find((c) => c.id === t.category_id)?.name ?? 'Sem categoria'
      byCat.set(cat, (byCat.get(cat) ?? 0) + v)
      byMember.set(t.owner_id, (byMember.get(t.owner_id) ?? 0) + v)
    })
    const plans = allPlans
      .filter((p) => p.trip_id === trip.id)
      .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.created_at.localeCompare(b.created_at))
    const totals = tripTotals(trip.budget_minor, plans, values)
    const planTx = new Set(plans.flatMap((p) => p.transaction_ids))
    return { txs, plans, planTx, totals, byCat: [...byCat].sort((a, b) => b[1] - a[1]), byMember: [...byMember].sort((a, b) => b[1] - a[1]) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, allTx, allPlans, allCategories, f])

  const defaultDate = (tr: Trip) => (f.today >= tr.start_date && f.today <= tr.end_date ? f.today : tr.start_date)

  /** Opens the lançamento dialog filled with the plan; on save, links the created lançamentos to it. */
  function effect(tr: Trip, p: TripExpense) {
    openNew(
      {
        kind: 'expense',
        description: p.description,
        amount_minor: p.amount_minor,
        currency: tr.currency,
        category_id: p.category_id,
        trip_id: tr.id,
        group_id: tr.group_id,
        date: p.date ?? defaultDate(tr),
      },
      `Efetivar: ${p.description}`,
      async (rows) => {
        await repositories.tripExpenses.update(p.id, { transaction_ids: rows.map((r) => r.id) })
        await client.invalidateQueries({ queryKey: ['tripExpenses'] })
      },
    )
  }

  async function removePlan(p: TripExpense) {
    await repositories.tripExpenses.remove(p.id)
    await client.invalidateQueries({ queryKey: ['tripExpenses'] })
    toast.success(p.transaction_ids.length ? 'Planejamento excluído. O lançamento continua.' : 'Gasto planejado excluído.')
  }

  async function removeTrip(t: Trip) {
    const linked = allTx.filter((x) => x.trip_id === t.id && x.owner_id === me)
    for (const x of linked) await repositories.transactions.update(x.id, { trip_id: null })
    const plans = allPlans.filter((p) => p.trip_id === t.id && p.owner_id === me)
    await repositories.tripExpenses.removeMany(plans.map((p) => p.id))
    await repositories.trips.remove(t.id)
    await Promise.all(['trips', 'transactions', 'tripExpenses'].map((k) => client.invalidateQueries({ queryKey: [k] })))
    setSelectedId(null)
    toast.success('Viagem excluída. Os gastos continuam nos lançamentos.')
  }

  const status = (t: Trip) => (f.today < t.start_date ? 'Planejada' : f.today > t.end_date ? 'Concluída' : 'Acontecendo')

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Viagens"
        description="Orçamento na moeda da viagem; cada gasto fica na moeda original e é convertido pela cotação do dia."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden /> Nova viagem
          </Button>
        }
      />
      {trips.length === 0 ? (
        <EmptyState
          title="Nenhuma viagem ainda"
          action={
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden /> Planejar viagem
            </Button>
          }
        >
          Defina datas, moeda e orçamento. Marque os gastos com a viagem e acompanhe quanto já foi, por categoria e por pessoa.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
          <nav aria-label="Viagens" className="flex flex-col gap-1">
            {trips.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-current={t.id === trip?.id ? 'true' : undefined}
                onClick={() => setSelectedId(t.id)}
                className={cn('rounded-lg px-3 py-2 text-left text-sm', t.id === trip?.id ? 'bg-brand-soft text-primary' : 'hover:bg-muted')}
              >
                <span className="block font-medium">{t.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {status(t)} · {shortDate(t.start_date)} a {shortDate(t.end_date)}
                </span>
              </button>
            ))}
          </nav>
          {trip && data && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-5 py-4">
                <span className="grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
                  <Plane className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">{trip.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {trip.destination && `${trip.destination} · `}
                    {dmy(trip.start_date)} a {dmy(trip.end_date)} · {trip.currency}
                    {trip.group_id && ` · ${groups.find((g) => g.id === trip.group_id)?.name ?? 'Grupo'}`}
                  </p>
                </div>
                <Button onClick={() => setEditingPlan('new')}>
                  <ListChecks aria-hidden /> Planejar gasto
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    openNew({ kind: 'expense', trip_id: trip.id, group_id: trip.group_id, currency: trip.currency, date: defaultDate(trip) }, `Gasto em ${trip.name}`)
                  }
                >
                  <Plus aria-hidden /> Lançar gasto
                </Button>
                {trip.owner_id === me && (
                  <span className="flex">
                    <Button variant="ghost" size="icon" aria-label={`Editar ${trip.name}`} onClick={() => setEditing(trip)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Excluir ${trip.name}`} onClick={() => removeTrip(trip)}>
                      <Trash2 />
                    </Button>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Orçamento" foot={trip.budget_minor > 0 ? `${Math.round((data.totals.spent / trip.budget_minor) * 100)}% usado` : 'não definido'}>
                  <Amount minor={trip.budget_minor} currency={trip.currency} />
                </Stat>
                <Stat label="Gasto até agora" foot={data.totals.unplanned > 0 ? <>fora do plano: <Amount minor={data.totals.unplanned} currency={trip.currency} /></> : undefined}>
                  <Amount minor={data.totals.spent} currency={trip.currency} />
                </Stat>
                <Stat label="A efetivar" foot={data.plans.length ? `planejado: ${formatMoney(money(data.totals.planned, trip.currency))}` : 'nada planejado'}>
                  <Amount minor={data.totals.pending} currency={trip.currency} />
                </Stat>
                <Stat label="Sobra" foot={data.totals.pending > 0 ? 'depois do que falta efetivar' : undefined}>
                  <Amount minor={data.totals.left} currency={trip.currency} />
                </Stat>
              </div>
              {trip.budget_minor > 0 && (
                <ProgressBar value={data.totals.spent + data.totals.pending} max={trip.budget_minor} over={data.totals.left < 0} />
              )}
              {data.totals.missing > 0 && (
                <p className="text-sm text-muted-foreground">
                  {data.totals.missing} {data.totals.missing === 1 ? 'gasto ficou' : 'gastos ficaram'} fora do total por falta de cotação do {trip.currency}. Informe em Configurações.
                </p>
              )}

              <Panel title="Gastos planejados">
                {data.plans.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Liste o que a viagem vai custar (passagens, hotel, passeios). Os planejados não mexem no saldo; ao pagar, use "Efetivar" para virar lançamento.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {data.plans.map((p) => {
                      const st = data.totals.items.get(p.id)
                      const mine = p.owner_id === me
                      const cat = allCategories.find((c) => c.id === p.category_id)?.name
                      const who = trip.group_id ? profiles.find((x) => x.id === p.owner_id)?.name : undefined
                      const linked = st?.done ? allTx.find((t) => p.transaction_ids.includes(t.id)) : undefined
                      return (
                        <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                          <span className="tabular w-12 text-muted-foreground">{p.date ? shortDate(p.date) : '—'}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">
                              {p.description}
                              {st?.done && (
                                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-normal text-primary">
                                  <CheckCircle2 className="size-3" aria-hidden /> Efetivado
                                </span>
                              )}
                            </span>
                            <span className="block text-xs text-muted-foreground">{[cat ?? 'Sem categoria', who].filter(Boolean).join(' · ')}</span>
                          </span>
                          <span className="text-right">
                            {st?.done && st.actual !== null ? (
                              <>
                                <Amount minor={st.actual} currency={trip.currency} className="font-medium" />
                                {st.actual !== p.amount_minor && (
                                  <span className="block text-xs text-muted-foreground">
                                    previsto <Amount minor={p.amount_minor} currency={trip.currency} />
                                  </span>
                                )}
                              </>
                            ) : (
                              <Amount minor={p.amount_minor} currency={trip.currency} className={cn('font-medium', !st?.done && 'text-muted-foreground')} />
                            )}
                          </span>
                          {mine && (
                            <span className="flex items-center">
                              {st?.done ? (
                                linked &&
                                linked.owner_id === me && (
                                  <Button variant="ghost" size="sm" onClick={() => openEdit(linked)}>
                                    Ver lançamento
                                  </Button>
                                )
                              ) : (
                                <Button variant="outline" size="sm" aria-label={`Efetivar ${p.description}`} onClick={() => effect(trip, p)}>
                                  Efetivar
                                </Button>
                              )}
                              <Button variant="ghost" size="icon" aria-label={`Editar planejado ${p.description}`} onClick={() => setEditingPlan(p)}>
                                <Pencil />
                              </Button>
                              <Button variant="ghost" size="icon" aria-label={`Excluir planejado ${p.description}`} onClick={() => removePlan(p)}>
                                <Trash2 />
                              </Button>
                            </span>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Panel>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <Panel title="Por categoria">
                  {data.byCat.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum gasto ainda.</p>
                  ) : (
                    <ul className="divide-y">
                      {data.byCat.map(([c, v]) => (
                        <li key={c} className="flex justify-between py-2 text-sm">
                          <span>{c}</span>
                          <Amount minor={v} currency={trip.currency} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
                <Panel title="Por pessoa">
                  {data.byMember.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum gasto ainda.</p>
                  ) : (
                    <ul className="divide-y">
                      {data.byMember.map(([id, v]) => {
                        const name = profiles.find((p) => p.id === id)?.name ?? '?'
                        return (
                          <li key={id} className="flex items-center gap-2 py-2 text-sm">
                            <Avatar name={name} className="size-7 text-xs" />
                            <span className="flex-1">{name}</span>
                            <Amount minor={v} currency={trip.currency} />
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </Panel>
              </div>

              <Panel title="Lançamentos da viagem">
                {data.txs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nada lançado ainda. Efetive um gasto planejado, use "Lançar gasto" ou marque um lançamento com esta viagem em "Mais opções".</p>
                ) : (
                  <ul className="divide-y">
                    {data.txs.map((t) => (
                      <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                        <span className="tabular w-12 text-muted-foreground">{shortDate(t.date)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{t.description}</span>
                          <span className="block text-xs text-muted-foreground">
                            {[profiles.find((p) => p.id === t.owner_id)?.name, data.planTx.has(t.id) ? 'do planejado' : 'fora do plano'].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="text-right">
                          <Amount minor={t.amount_minor} currency={t.currency} className="font-medium" />
                          {t.currency !== 'BRL' && (
                            <span className="block text-xs text-muted-foreground">
                              <Amount minor={f.txBrl(t)} />
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          )}
        </div>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Nova viagem' : 'Editar viagem'}</DialogTitle>
            <DialogDescription>A moeda da viagem é a do orçamento; cada gasto pode estar em qualquer moeda.</DialogDescription>
          </DialogHeader>
          {editing !== null && (
            <TripForm
              initial={editing === 'new' ? undefined : editing}
              onDone={(id) => {
                if (id) setSelectedId(id)
                setEditing(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={editingPlan !== null} onOpenChange={(o) => !o && setEditingPlan(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingPlan === 'new' ? 'Planejar gasto' : 'Editar gasto planejado'}</DialogTitle>
            <DialogDescription>Fica só no plano da viagem, sem mexer no saldo, até você efetivar.</DialogDescription>
          </DialogHeader>
          {editingPlan !== null && trip && <PlannedForm trip={trip} initial={editingPlan === 'new' ? undefined : editingPlan} onDone={() => setEditingPlan(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
