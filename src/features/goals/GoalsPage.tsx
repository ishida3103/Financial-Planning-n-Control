import { ArrowDownToLine, ArrowUpFromLine, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, PageHeader, ProgressBar, Stat } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useCollectionMutations } from '@/data/hooks'
import { goalMonthlyNeeded } from '@/domain/ledger'
import { money, parseAmount, toInputString } from '@/domain/money'
import type { Goal } from '@/domain/schemas'
import { useFinance } from '@/features/finance/useFinance'
import { useEntryDialog } from '@/features/transactions/TransactionDialog'
import { shortDate } from '@/lib/format'

const COLORS = ['#047857', '#257de0', '#f47230', '#6a4ce2', '#ee7fac', '#a1662f']

function GoalForm({ initial, onDone }: { initial?: Goal; onDone: () => void }) {
  const f = useFinance()
  const { create, update } = useCollectionMutations('goals')
  const [name, setName] = useState(initial?.name ?? '')
  const [currency, setCurrency] = useState(initial?.currency ?? 'BRL')
  const [target, setTarget] = useState(initial ? toInputString(money(initial.target_minor, initial.currency)) : '')
  const [due, setDue] = useState(initial?.due_date ?? '')
  const [account, setAccount] = useState(initial?.account_id ?? f.activeAccounts[0]?.id ?? '')
  const [color, setColor] = useState(initial?.color ?? COLORS[0])
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseAmount(target, currency)
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Dê um nome, por exemplo "Reserva de emergência".'
    if (!parsed || parsed.amountMinor <= 0) next.target = 'Informe quanto quer juntar, como 30.000,00.'
    if (due && due <= f.today) next.due = 'O prazo precisa ser uma data futura.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const input = { name: name.trim(), currency, target_minor: parsed.amountMinor, due_date: due || null, account_id: account || null, color }
    if (initial) await update.mutateAsync({ id: initial.id, patch: input })
    else await create.mutateAsync(input)
    toast.success(initial ? 'Meta atualizada.' : 'Cofrinho criado. Guarde o primeiro valor quando quiser.')
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Nome" error={errors.name}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Reserva de emergência" autoFocus />}
      </Field>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <Field label="Moeda">
          {(p) => (
            <NativeSelect {...p} value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!initial}>
              {['BRL', 'USD', 'EUR'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Quanto quer juntar" error={errors.target}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="0,00" />}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Prazo (opcional)" error={errors.due}>
          {(p) => <Input {...p} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}
        </Field>
        <Field label="Conta de origem">
          {(p) => (
            <NativeSelect {...p} value={account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">Escolher na hora</option>
              {f.activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Cor</legend>
        <div className="flex gap-2">
          {COLORS.map((c) => (
            <label key={c} className="cursor-pointer">
              <input type="radio" name="goal-color" value={c} checked={color === c} onChange={() => setColor(c)} className="peer sr-only" aria-label={`Cor ${c}`} />
              <span aria-hidden className="block size-7 rounded-full ring-offset-2 peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring" style={{ background: c }} />
            </label>
          ))}
        </div>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar' : 'Criar cofrinho'}</Button>
      </DialogFooter>
    </form>
  )
}

/** Cofrinhos e metas (RF-25, RF-44): money moves in and out by transfers, so account balances stay honest. */
export function GoalsPage() {
  const f = useFinance()
  const openNew = useEntryDialog((s) => s.openNew)
  const { update, remove } = useCollectionMutations('goals')
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const goals = f.goals.filter((g) => showArchived || !g.archived)
  const total = f.goalsTotalBrl
  const target = f.goals.filter((g) => !g.archived).reduce((s, g) => s + (f.toBrl(g.target_minor, g.currency) ?? 0), 0)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Cofrinhos e metas"
        description="Separe dinheiro para cada objetivo. Guardar tira da conta e põe no cofrinho; o patrimônio não muda."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden /> Novo cofrinho
          </Button>
        }
      />
      {f.ready && f.goals.length === 0 ? (
        <EmptyState
          title="Nenhum cofrinho ainda"
          action={
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden /> Criar cofrinho
            </Button>
          }
        >
          Reserva de emergência, viagem, carro novo. Com valor-alvo e prazo, o Trilha mostra quanto guardar por mês.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label="Guardado nos cofrinhos">
              <Amount minor={total} />
            </Stat>
            <Stat label="Soma das metas" foot={target > 0 ? `${Math.round((total / target) * 100)}% do total` : undefined}>
              <Amount minor={target} />
            </Stat>
          </div>
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {goals.map((g) => {
              const saved = f.goalBalanceOf(g.id)
              const monthly = goalMonthlyNeeded(g.target_minor, saved, f.today, g.due_date)
              const reached = saved >= g.target_minor
              return (
                <li key={g.id} className="rounded-xl border bg-card p-5">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg text-white" style={{ background: g.color }} aria-hidden>
                      <PiggyBank className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold">
                        {g.name}
                        {g.archived && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal">Arquivado</span>}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {g.due_date ? `Até ${shortDate(g.due_date)}/${g.due_date.slice(2, 4)}` : 'Sem prazo'}
                        {g.account_id && ` · origem ${f.account(g.account_id)?.name ?? '—'}`}
                      </p>
                    </div>
                    <span className="flex">
                      <Button variant="ghost" size="icon" aria-label={`Editar ${g.name}`} onClick={() => setEditing(g)}>
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={saved > 0 ? `Arquivar ${g.name}` : `Excluir ${g.name}`}
                        title={saved > 0 ? 'Retire o dinheiro antes de excluir; por ora, arquiva' : undefined}
                        onClick={() =>
                          saved > 0
                            ? update.mutate({ id: g.id, patch: { archived: !g.archived } }, { onSuccess: () => toast.success(g.archived ? 'Cofrinho reativado.' : 'Cofrinho arquivado.') })
                            : remove.mutate(g.id, { onSuccess: () => toast.success('Cofrinho excluído.') })
                        }
                      >
                        <Trash2 />
                      </Button>
                    </span>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between gap-2">
                    <span className="tabular text-xl font-semibold">
                      <Amount minor={saved} currency={g.currency} />
                    </span>
                    <span className="tabular text-sm text-muted-foreground">
                      de <Amount minor={g.target_minor} currency={g.currency} /> · {Math.min(100, Math.round((saved / g.target_minor) * 100))}%
                    </span>
                  </div>
                  <div className="mt-2">
                    <ProgressBar value={saved} max={g.target_minor} color={g.color} />
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {reached ? (
                      <span className="font-medium text-positive">Meta atingida.</span>
                    ) : monthly !== null ? (
                      <>
                        Guarde <Amount minor={monthly} currency={g.currency} className="font-medium text-foreground" /> por mês para chegar no prazo.
                      </>
                    ) : g.due_date ? (
                      'O prazo passou.'
                    ) : (
                      <>
                        Faltam <Amount minor={g.target_minor - saved} currency={g.currency} />.
                      </>
                    )}
                  </p>
                  <div className="mt-4 flex gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        openNew(
                          { kind: 'transfer', account_id: g.account_id ?? undefined, to_goal_id: g.id, description: `Guardar · ${g.name}`, amount_minor: monthly ?? undefined },
                          `Guardar em ${g.name}`,
                        )
                      }
                    >
                      <ArrowDownToLine aria-hidden /> Guardar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saved <= 0}
                      onClick={() =>
                        openNew({ kind: 'transfer', from_goal_id: g.id, description: `Retirar · ${g.name}` }, `Retirar de ${g.name}`)
                      }
                    >
                      <ArrowUpFromLine aria-hidden /> Retirar
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
          {f.goals.some((g) => g.archived) && (
            <Button variant="ghost" className="self-start" onClick={() => setShowArchived((v) => !v)}>
              {showArchived ? 'Esconder arquivados' : 'Mostrar arquivados'}
            </Button>
          )}
        </>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Novo cofrinho' : 'Editar cofrinho'}</DialogTitle>
            <DialogDescription>Com prazo, o Trilha calcula quanto guardar por mês.</DialogDescription>
          </DialogHeader>
          {editing !== null && <GoalForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
