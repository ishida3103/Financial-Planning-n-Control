import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Plane, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Avatar } from '@/app/ProfileSwitcher'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, PageHeader, Panel, ProgressBar, Stat } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { useAllProfilesCollection, useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { MICROS } from '@/domain/fx'
import { money, parseAmount, toInputString } from '@/domain/money'
import type { Transaction, Trip } from '@/domain/schemas'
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
      toast.success('Viagem criada. Os gastos marcados com ela aparecem aqui.')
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
          {(p) => <Input {...p} type="date" value={end} onChange={(e) => setEnd(e.target.value)} />}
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

/** Viagens (RF-50, RF-51, RF-58): budget in the trip currency, spending by category and by member. */
export function TripsPage() {
  const me = useSession((s) => s.activeProfileId)
  const f = useFinance()
  const trips = useMyTrips()
  const groups = useMyGroups()
  const client = useQueryClient()
  const openNew = useEntryDialog((s) => s.openNew)
  const { data: allTx = [] } = useAllProfilesCollection('transactions')
  const { data: allCategories = [] } = useAllProfilesCollection('categories')
  const { data: profiles = [] } = useCollection('profiles')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Trip | 'new' | null>(null)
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
    let used = 0
    let missing = 0
    const byCat = new Map<string, number>()
    const byMember = new Map<string, number>()
    for (const t of txs) {
      const v = inTrip(t, trip)
      if (v === null) {
        missing++
        continue
      }
      used += v
      const cat = allCategories.find((c) => c.id === t.category_id)?.name ?? 'Sem categoria'
      byCat.set(cat, (byCat.get(cat) ?? 0) + v)
      byMember.set(t.owner_id, (byMember.get(t.owner_id) ?? 0) + v)
    }
    return { txs, used, missing, byCat: [...byCat].sort((a, b) => b[1] - a[1]), byMember: [...byMember].sort((a, b) => b[1] - a[1]) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, allTx, allCategories, f])

  async function removeTrip(t: Trip) {
    const linked = allTx.filter((x) => x.trip_id === t.id && x.owner_id === me)
    for (const x of linked) await repositories.transactions.update(x.id, { trip_id: null })
    await repositories.trips.remove(t.id)
    await Promise.all([client.invalidateQueries({ queryKey: ['trips'] }), client.invalidateQueries({ queryKey: ['transactions'] })])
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
                <Button
                  onClick={() =>
                    openNew(
                      {
                        kind: 'expense',
                        trip_id: trip.id,
                        group_id: trip.group_id,
                        currency: trip.currency,
                        date: f.today >= trip.start_date && f.today <= trip.end_date ? f.today : trip.start_date,
                      },
                      `Gasto em ${trip.name}`,
                    )
                  }
                >
                  <Plus aria-hidden /> Gasto da viagem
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

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <Stat label="Gasto até agora">
                  <Amount minor={data.used} currency={trip.currency} />
                </Stat>
                <Stat label="Orçamento" foot={trip.budget_minor > 0 ? `${Math.round((data.used / trip.budget_minor) * 100)}% usado` : 'não definido'}>
                  <Amount minor={trip.budget_minor} currency={trip.currency} />
                </Stat>
                <Stat label="Sobra">
                  <Amount minor={trip.budget_minor - data.used} currency={trip.currency} />
                </Stat>
              </div>
              {trip.budget_minor > 0 && <ProgressBar value={data.used} max={trip.budget_minor} over={data.used > trip.budget_minor} />}
              {data.missing > 0 && (
                <p className="text-sm text-muted-foreground">
                  {data.missing} {data.missing === 1 ? 'gasto ficou' : 'gastos ficaram'} fora do total por falta de cotação do {trip.currency}. Informe em Configurações.
                </p>
              )}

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

              <Panel title="Gastos da viagem">
                {data.txs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Use "Gasto da viagem" ou marque um lançamento com esta viagem em "Mais opções".</p>
                ) : (
                  <ul className="divide-y">
                    {data.txs.map((t) => (
                      <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                        <span className="tabular w-12 text-muted-foreground">{shortDate(t.date)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{t.description}</span>
                          <span className="block text-xs text-muted-foreground">{profiles.find((p) => p.id === t.owner_id)?.name}</span>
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
    </div>
  )
}
