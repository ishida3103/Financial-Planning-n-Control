import { Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { CategoryIcon } from '@/components/category-icon'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, PageHeader, Segmented, Stat } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { EndDateInput } from '@/components/end-date-input'
import { useCollectionMutations } from '@/data/hooks'
import { todayIso } from '@/domain/dates'
import { money, parseAmount, toInputString } from '@/domain/money'
import { monthlyEquivalent, occurrences } from '@/domain/recurrence'
import type { Frequency, Recurrence } from '@/domain/schemas'
import { useFinance } from '@/features/finance/useFinance'
import { useMyGroups } from '@/features/groups/useMyGroups'
import { shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CAT } from '@/components/chart-tokens'

export const FREQUENCY_LABEL: Record<Frequency, string> = { daily: 'Diária', weekly: 'Semanal', monthly: 'Mensal', yearly: 'Anual' }

export function RecurrenceForm({ initial, preset, onDone }: { initial?: Recurrence; preset?: Partial<Recurrence>; onDone: () => void }) {
  const f = useFinance()
  const groups = useMyGroups()
  const { create, update } = useCollectionMutations('recurrences')
  const seed = { ...preset, ...initial }
  const [kind, setKind] = useState<'expense' | 'income'>(seed.kind ?? 'expense')
  const [description, setDescription] = useState(seed.description ?? '')
  const [amount, setAmount] = useState(seed.amount_minor ? toInputString(money(seed.amount_minor, seed.currency ?? 'BRL')) : '')
  const [source, setSource] = useState(seed.card_id ? `card:${seed.card_id}` : seed.account_id ? `account:${seed.account_id}` : f.activeAccounts[0] ? `account:${f.activeAccounts[0].id}` : '')
  const [frequency, setFrequency] = useState<Frequency>(seed.frequency ?? 'monthly')
  const [start, setStart] = useState(seed.start_date ?? todayIso())
  const [end, setEnd] = useState(seed.end_date ?? '')
  const [categoryId, setCategoryId] = useState(seed.category_id ?? '')
  const [subscription, setSubscription] = useState(seed.is_subscription ?? kind === 'expense')
  const [groupId, setGroupId] = useState(seed.group_id ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [type, id] = source.split(':')
  const currency = (type === 'card' ? f.card(id)?.currency : f.account(id)?.currency) ?? 'BRL'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseAmount(amount, currency)
    const next: Record<string, string> = {}
    if (!description.trim()) next.description = 'Descreva, por exemplo "Netflix" ou "Salário".'
    if (!parsed || parsed.amountMinor <= 0) next.amount = 'Informe um valor maior que zero.'
    if (!source) next.source = 'Escolha a conta ou o cartão.'
    if (end && end < start) next.end = 'A data de fim precisa ser depois do início.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const input = {
      kind,
      description: description.trim(),
      amount_minor: parsed.amountMinor,
      currency,
      account_id: type === 'account' ? id : null,
      card_id: type === 'card' ? id : null,
      category_id: categoryId || null,
      frequency,
      start_date: start,
      end_date: end || null,
      is_subscription: kind === 'expense' && subscription,
      group_id: groupId || null,
      active: initial?.active ?? true,
    }
    if (initial) await update.mutateAsync({ id: initial.id, patch: input })
    else await create.mutateAsync(input)
    toast.success(initial ? 'Recorrência atualizada.' : 'Recorrência criada. Os próximos lançamentos previstos já aparecem.')
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Segmented
        label="Tipo"
        value={kind}
        options={[
          { value: 'expense', label: 'Gasto' },
          { value: 'income', label: 'Ganho' },
        ]}
        onChange={(k) => {
          setKind(k)
          if (k === 'income' && type === 'card') setSource(f.activeAccounts[0] ? `account:${f.activeAccounts[0].id}` : '')
        }}
      />
      <Field label="Descrição" error={errors.description}>
        {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} autoFocus />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor" error={errors.amount}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />}
        </Field>
        <Field label="Frequência">
          {(p) => (
            <NativeSelect {...p} value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
              {Object.entries(FREQUENCY_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      <Field label={kind === 'income' ? 'Conta que recebe' : 'Pago com'} error={errors.source}>
        {(p) => (
          <NativeSelect {...p} value={source} onChange={(e) => setSource(e.target.value)}>
            <optgroup label="Contas">
              {f.activeAccounts.map((a) => (
                <option key={a.id} value={`account:${a.id}`}>
                  {a.name}
                </option>
              ))}
            </optgroup>
            {kind === 'expense' && f.cards.length > 0 && (
              <optgroup label="Cartões">
                {f.cards.map((c) => (
                  <option key={c.id} value={`card:${c.id}`}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            )}
          </NativeSelect>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Primeira vez em">{(p) => <Input {...p} type="date" value={start} onChange={(e) => setStart(e.target.value)} />}</Field>
        <Field label="Termina em (opcional)" error={errors.end}>
          {(p) => <EndDateInput {...p} start={start} value={end} onValueChange={setEnd} />}
        </Field>
      </div>
      <Field label="Categoria">
        {(p) => (
          <NativeSelect {...p} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Sem categoria</option>
            {f.categories
              .filter((c) => c.kind === kind)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </NativeSelect>
        )}
      </Field>
      {groups.length > 0 && (
        <Field label="Compartilhar com o grupo">
          {(p) => (
            <NativeSelect {...p} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">Não compartilhar</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      )}
      {kind === 'expense' && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={subscription} onChange={(e) => setSubscription(e.target.checked)} />
          É uma assinatura (aparece na lista de assinaturas)
        </label>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar alterações' : 'Criar recorrência'}</Button>
      </DialogFooter>
    </form>
  )
}

export function RecurrencesPage() {
  const f = useFinance()
  const { update, remove } = useCollectionMutations('recurrences')
  const [editing, setEditing] = useState<Recurrence | 'new' | null>(null)
  const [view, setView] = useState<'all' | 'subscriptions'>('all')
  const rules = f.recurrences.filter((r) => view === 'all' || r.is_subscription)
  const subs = f.recurrences.filter((r) => r.is_subscription && r.active)
  const monthlySubs = subs.reduce((s, r) => s + (f.toBrl(monthlyEquivalent(r), r.currency) ?? 0), 0)
  const monthlyIn = f.recurrences.filter((r) => r.active && r.kind === 'income').reduce((s, r) => s + (f.toBrl(monthlyEquivalent(r), r.currency) ?? 0), 0)
  const monthlyOut = f.recurrences.filter((r) => r.active && r.kind === 'expense').reduce((s, r) => s + (f.toBrl(monthlyEquivalent(r), r.currency) ?? 0), 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Recorrências"
        description="Salário, contas fixas e assinaturas. Os lançamentos previstos do mês atual e do próximo são criados sozinhos."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden /> Nova recorrência
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Assinaturas ativas" foot={<>por ano: <Amount minor={monthlySubs * 12} /></>}>
          <Amount minor={monthlySubs} />
          <span className="text-sm font-normal text-muted-foreground"> /mês · {subs.length}</span>
        </Stat>
        <Stat label="Ganhos recorrentes">
          <Amount minor={monthlyIn} signed="income" />
          <span className="text-sm font-normal text-muted-foreground"> /mês</span>
        </Stat>
        <Stat label="Gastos recorrentes">
          <Amount minor={monthlyOut} signed="expense" />
          <span className="text-sm font-normal text-muted-foreground"> /mês</span>
        </Stat>
      </div>
      <Segmented
        label="Mostrar"
        value={view}
        options={[
          { value: 'all', label: 'Todas' },
          { value: 'subscriptions', label: 'Só assinaturas' },
        ]}
        onChange={setView}
      />
      {f.ready && rules.length === 0 ? (
        <EmptyState
          title={view === 'all' ? 'Nenhuma recorrência ainda' : 'Nenhuma assinatura'}
          action={
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden /> Criar recorrência
            </Button>
          }
        >
          Cadastre o salário e as contas fixas uma vez; o Trilha prevê os próximos meses e o saldo futuro a partir delas.
        </EmptyState>
      ) : (
        <ul className="rounded-xl border bg-card">
          {rules.map((r) => {
            const cat = f.category(r.category_id)
            const next = occurrences(r, f.today, '2100-01-01')[0]
            return (
              <li key={r.id} className={cn('flex items-center gap-3 border-b px-5 py-3 last:border-0', !r.active && 'opacity-60')}>
                <CategoryIcon icon={cat?.icon ?? 'repeat'} color={cat?.color ?? CAT.other} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-medium">
                    {r.description}
                    {r.is_subscription && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-normal">Assinatura</span>}
                    {!r.active && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-normal">Pausada</span>}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {FREQUENCY_LABEL[r.frequency]} · {f.card(r.card_id)?.name ?? f.account(r.account_id)?.name}
                    {r.active && next ? ` · próxima ${shortDate(next)}` : ''}
                    {r.end_date ? ` · até ${shortDate(r.end_date)}/${r.end_date.slice(2, 4)}` : ''}
                  </span>
                </span>
                <Amount minor={r.amount_minor} currency={r.currency} signed={r.kind} className="font-medium" />
                <span className="flex">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={r.active ? `Pausar ${r.description}` : `Retomar ${r.description}`}
                    onClick={() => update.mutate({ id: r.id, patch: { active: !r.active } })}
                  >
                    {r.active ? <Pause /> : <Play />}
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Editar ${r.description}`} onClick={() => setEditing(r)}>
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Excluir ${r.description}`}
                    onClick={() => remove.mutate(r.id, { onSuccess: () => toast.success('Recorrência excluída. Lançamentos já criados continuam.') })}
                  >
                    <Trash2 />
                  </Button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Nova recorrência' : 'Editar recorrência'}</DialogTitle>
            <DialogDescription>Mudanças valem para os próximos lançamentos previstos.</DialogDescription>
          </DialogHeader>
          {editing !== null && <RecurrenceForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
