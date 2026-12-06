import { Archive, ArchiveRestore, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useCollection, useCollectionMutations } from '@/data/hooks'
import { formatMoney, money, parseAmount, toInputString } from '@/domain/money'
import type { Account, AccountType } from '@/domain/schemas'
import { todayIso } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useQueryClient } from '@tanstack/react-query'
import { repositories } from '@/data'
import { useFinance } from '@/features/finance/useFinance'
import { useMyGroups } from '@/features/groups/useMyGroups'
import { useEntryDialog } from '@/features/transactions/TransactionDialog'

const isVoucher = (t: AccountType) => t === 'meal_voucher' || t === 'food_voucher'

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  checking: 'Conta corrente',
  savings: 'Poupança',
  wallet: 'Carteira (dinheiro)',
  brokerage: 'Corretora',
  meal_voucher: 'Vale-refeição',
  food_voucher: 'Vale-alimentação',
}

const BANKS = ['Inter', 'C6 Bank', 'BTG Pactual', 'XP', 'Itaú', 'Bradesco', 'Santander', 'Banco do Brasil', 'Nubank', 'Caixa']
const CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'ARS', 'CLP']

interface Draft {
  name: string
  type: AccountType
  institution: string
  currency: string
  balance: string
  date: string
}

const emptyDraft = (): Draft => ({ name: '', type: 'checking', institution: '', currency: 'BRL', balance: '0,00', date: todayIso() })

function AccountForm({ initial, onDone }: { initial?: Account; onDone: () => void }) {
  const { create, update } = useCollectionMutations('accounts')
  const recurrences = useCollectionMutations('recurrences')
  const groups = useMyGroups()
  const [shared, setShared] = useState<string[]>(initial?.shared_group_ids ?? [])
  const [recharge, setRecharge] = useState('')
  const [rechargeDay, setRechargeDay] = useState(1)
  const [draft, setDraft] = useState<Draft>(() =>
    initial
      ? {
          name: initial.name,
          type: initial.type,
          institution: initial.institution ?? '',
          currency: initial.currency,
          balance: toInputString(money(initial.opening_balance_minor, initial.currency)),
          date: initial.opening_date,
        }
      : emptyDraft(),
  )
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({})
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseAmount(draft.balance, draft.currency)
    const next: typeof errors = {}
    if (!draft.name.trim()) next.name = 'Dê um nome à conta, por exemplo "Inter corrente".'
    if (!parsed) next.balance = 'Use números com vírgula para os centavos, por exemplo 1.250,90.'
    if (!draft.date) next.date = 'Informe a data do saldo.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const input = {
      name: draft.name.trim(),
      type: draft.type,
      institution: draft.institution || undefined,
      currency: draft.currency,
      opening_balance_minor: parsed.amountMinor,
      opening_date: draft.date,
      archived: initial?.archived ?? false,
      shared_group_ids: shared,
    }
    const rechargeAmount = recharge.trim() ? parseAmount(recharge, draft.currency) : null
    if (recharge.trim() && (!rechargeAmount || rechargeAmount.amountMinor <= 0)) {
      setErrors({ ...next, balance: undefined })
      return toast.error('Valor da recarga inválido. Use algo como 800,00.')
    }
    try {
      if (initial) await update.mutateAsync({ id: initial.id, patch: input })
      else {
        const created = await create.mutateAsync(input)
        if (rechargeAmount && isVoucher(draft.type)) {
          const month = todayIso().slice(0, 7)
          await recurrences.create.mutateAsync({
            kind: 'income',
            description: `Recarga ${draft.type === 'meal_voucher' ? 'VR' : 'VA'}`,
            amount_minor: rechargeAmount.amountMinor,
            currency: draft.currency,
            account_id: created.id,
            frequency: 'monthly',
            start_date: `${month}-${String(rechargeDay).padStart(2, '0')}`,
          })
        }
      }
      toast.success(initial ? 'Conta atualizada.' : 'Conta criada.')
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar a conta.')
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Nome" error={errors.name}>
        {(p) => <Input {...p} value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="Inter corrente" autoFocus />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo">
          {(p) => (
            <NativeSelect {...p} value={draft.type} onChange={(e) => set('type', e.target.value as AccountType)}>
              {Object.entries(ACCOUNT_TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Instituição">
          {(p) => (
            <NativeSelect {...p} value={draft.institution} onChange={(e) => set('institution', e.target.value)}>
              <option value="">Nenhuma</option>
              {BANKS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      <div className="grid grid-cols-[6rem_1fr] gap-3">
        <Field label="Moeda">
          {(p) => (
            <NativeSelect {...p} value={draft.currency} onChange={(e) => set('currency', e.target.value)} disabled={!!initial}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Saldo inicial" error={errors.balance} hint="Negativo se a conta começa no vermelho, com sinal de menos.">
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={draft.balance} onChange={(e) => set('balance', e.target.value)} />}
        </Field>
      </div>
      <Field label="Saldo em" error={errors.date}>
        {(p) => <Input {...p} type="date" value={draft.date} onChange={(e) => set('date', e.target.value)} />}
      </Field>
      {!initial && isVoucher(draft.type) && (
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Recarga mensal (opcional)" hint="Cria uma recorrência de ganho nesta conta.">
            {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={recharge} onChange={(e) => setRecharge(e.target.value)} placeholder="0,00" />}
          </Field>
          <Field label="Dia">
            {(p) => (
              <NativeSelect {...p} value={rechargeDay} onChange={(e) => setRechargeDay(Number(e.target.value))}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </NativeSelect>
            )}
          </Field>
        </div>
      )}
      {groups.length > 0 && (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Compartilhar com grupos</legend>
          <div className="flex flex-col gap-1.5">
            {groups.map((g) => (
              <label key={g.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--primary)]"
                  checked={shared.includes(g.id)}
                  onChange={(e) => setShared((s) => (e.target.checked ? [...s, g.id] : s.filter((x) => x !== g.id)))}
                />
                {g.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={create.isPending || update.isPending}>
          {initial ? 'Salvar alterações' : 'Criar conta'}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function AccountsPage() {
  const f = useFinance()
  const openNew = useEntryDialog((s) => s.openNew)
  const { data: accounts = [], isLoading } = useCollection('accounts')
  const { update, remove } = useCollectionMutations('accounts')
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Account | null>(null)
  const client = useQueryClient()
  const deletingUsage = deleting ? f.transactions.filter((t) => t.account_id === deleting.id || t.to_account_id === deleting.id).length : 0
  const active = accounts.filter((a) => !a.archived)
  const archived = accounts.filter((a) => a.archived)
  const totalBrl = active.filter((a) => a.currency === 'BRL').reduce((s, a) => s + f.balanceOf(a), 0)
  const foreign = active.filter((a) => a.currency !== 'BRL').length

  function Row({ a }: { a: Account }) {
    return (
      <li className="flex items-center gap-4 border-b px-5 py-3.5 last:border-0">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
          <Wallet className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate font-medium', a.archived && 'text-muted-foreground')}>{a.name}</span>
          <span className="block text-sm text-muted-foreground">
            {ACCOUNT_TYPE_LABEL[a.type]}
            {a.institution ? ` · ${a.institution}` : ''} · saldo inicial {formatMoney(money(a.opening_balance_minor, a.currency))} em {a.opening_date.split('-').reverse().join('/')}
          </span>
        </span>
        <span className={cn('tabular font-medium', f.balanceOf(a) < 0 && 'text-negative')}>
          {formatMoney(money(f.balanceOf(a), a.currency))}
        </span>
        <span className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label={`Lançar em ${a.name}`} onClick={() => openNew({ account_id: a.id })}>
            <Plus />
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Editar ${a.name}`} onClick={() => setEditing(a)}>
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={a.archived ? `Reativar ${a.name}` : `Arquivar ${a.name}`}
            onClick={() => update.mutate({ id: a.id, patch: { archived: !a.archived } })}
          >
            {a.archived ? <ArchiveRestore /> : <Archive />}
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Excluir ${a.name}`} onClick={() => setDeleting(a)}>
            <Trash2 />
          </Button>
        </span>
      </li>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Contas</h1>
          <p className="mt-1 text-sm text-muted-foreground">Contas bancárias, carteira, corretoras e vales. Cartões de crédito ficam em Cartões.</p>
        </div>
        <Button className="ml-auto h-9 px-3.5" onClick={() => setEditing('new')}>
          <Plus aria-hidden />
          Nova conta
        </Button>
      </header>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando contas…</p>
      ) : accounts.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed bg-card p-8">
          <h2 className="text-lg font-semibold">Nenhuma conta ainda</h2>
          <p className="max-w-prose text-sm text-muted-foreground">
            Comece pela conta em que o salário cai. Informe o saldo de hoje; os lançamentos anteriores não são necessários.
          </p>
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden />
            Cadastrar a primeira conta
          </Button>
        </div>
      ) : (
        <>
          <section className="rounded-xl border bg-card">
            <div className="flex items-baseline justify-between border-b px-5 py-4">
              <h2 className="font-semibold">Ativas</h2>
              <p className="text-sm text-muted-foreground">
                Total em reais <span className="tabular ml-1 font-semibold text-foreground">{formatMoney(money(totalBrl, 'BRL'))}</span>
                {foreign > 0 && ` · ${foreign} em outra moeda`}
              </p>
            </div>
            <ul>{active.map((a) => <Row key={a.id} a={a} />)}</ul>
          </section>
          {archived.length > 0 && (
            <section className="rounded-xl border bg-card">
              <h2 className="border-b px-5 py-4 font-semibold">Arquivadas</h2>
              <ul>{archived.map((a) => <Row key={a.id} a={a} />)}</ul>
            </section>
          )}
        </>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Nova conta' : 'Editar conta'}</DialogTitle>
            <DialogDescription>O saldo inicial é o ponto de partida; os lançamentos somam a partir dele.</DialogDescription>
          </DialogHeader>
          {editing !== null && (
            <AccountForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingUsage > 0
                ? `Esta conta tem ${deletingUsage} lançamentos. Excluir apaga a conta e todos eles; para parar de usar e manter o histórico, arquive.`
                : 'A conta some de todas as telas. Se só parou de usar, arquive: o histórico continua nos relatórios.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) {
                  const linked = f.transactions.filter((t) => t.account_id === deleting.id || t.to_account_id === deleting.id).map((t) => t.id)
                  void repositories.transactions.removeMany(linked).then(() => {
                    void client.invalidateQueries({ queryKey: ['transactions'] })
                    remove.mutate(deleting.id, { onSuccess: () => toast.success('Conta excluída.') })
                  })
                }
                setDeleting(null)
              }}
            >
              Excluir conta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
