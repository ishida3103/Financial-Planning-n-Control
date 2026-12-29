import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, CheckCircle2, FileUp, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useUi } from '@/app/ui-state'
import { CategoryIcon } from '@/components/category-icon'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, MonthStepper, PageHeader, Segmented, Stat } from '@/components/page'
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
import { Input } from '@/components/ui/input'
import { EndDateInput } from '@/components/end-date-input'
import { repositories } from '@/data'
import { toMonth } from '@/domain/dates'
import { isPendingCardCharge, openInvoices } from '@/domain/ledger'
import type { Transaction } from '@/domain/schemas'
import { useFinance } from '@/features/finance/useFinance'
import { useMyGroups } from '@/features/groups/useMyGroups'
import { useMyTrips } from '@/features/trips/useMyTrips'
import { monthLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useEntryDialog } from './TransactionDialog'
import { CAT } from '@/components/chart-tokens'

type Period = 'month' | 'custom'

export function TransactionsPage() {
  const f = useFinance()
  const groups = useMyGroups()
  const trips = useMyTrips()
  const month = useUi((s) => s.month)
  const openNew = useEntryDialog((s) => s.openNew)
  const openEdit = useEntryDialog((s) => s.openEdit)
  const client = useQueryClient()
  const [period, setPeriod] = useState<Period>('month')
  const [from, setFrom] = useState(`${month}-01`)
  const [to, setTo] = useState(`${month}-31`)
  const [where, setWhere] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('')
  const [groupId, setGroupId] = useState('')
  const [tripId, setTripId] = useState('')
  const [text, setText] = useState('')
  const [deleting, setDeleting] = useState<Transaction | null>(null)

  // Card purchases whose invoice isn't paid yet: shown as "Pendente" (no money has left an account).
  const open = useMemo(() => openInvoices(f.transactions), [f.transactions])
  const pending = (t: Transaction) => isPendingCardCharge(t, open)

  const rows = useMemo(() => {
    const q = text.trim().toLowerCase()
    const situation = (t: Transaction) => (t.status === 'planned' ? 'planned' : isPendingCardCharge(t, open) ? 'pending' : 'done')
    const childOf = (id: string | null) => f.categories.find((c) => c.id === id)?.parent_id
    return f.transactions
      .filter((t) => {
        if (period === 'month') {
          const m = t.card_id && t.invoice_month ? t.invoice_month : toMonth(t.date)
          if (m !== month) return false
        } else if (t.date < from || t.date > to) return false
        if (where) {
          const [type, id] = where.split(':')
          if (type === 'account' && t.account_id !== id && t.to_account_id !== id) return false
          if (type === 'card' && t.card_id !== id && t.to_card_id !== id) return false
        }
        if (categoryId && t.category_id !== categoryId && childOf(t.category_id) !== categoryId) return false
        if (kind && t.kind !== kind) return false
        if (status && situation(t) !== status) return false
        if (groupId && t.group_id !== groupId) return false
        if (tripId && t.trip_id !== tripId) return false
        if (q && !t.description.toLowerCase().includes(q) && !t.notes.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
  }, [f.transactions, f.categories, open, period, month, from, to, where, categoryId, kind, status, groupId, tripId, text])

  const totals = useMemo(() => {
    let income = 0
    let expense = 0
    for (const t of rows) {
      if (t.kind === 'income') income += f.txBrl(t)
      if (t.kind === 'expense') expense += f.txBrl(t)
    }
    return { income, expense }
  }, [rows, f])

  const byDay = useMemo(() => {
    const map = new Map<string, Transaction[]>()
    for (const t of rows) map.set(t.date, [...(map.get(t.date) ?? []), t])
    return [...map.entries()]
  }, [rows])

  const filtersActive = !!(where || categoryId || kind || status || groupId || tripId || text)

  async function confirm(t: Transaction) {
    await repositories.transactions.update(t.id, { status: 'done' })
    await client.invalidateQueries({ queryKey: ['transactions'] })
    toast.success('Marcado como realizado.')
  }

  async function remove(t: Transaction, all: boolean) {
    const ids = all && t.installment ? f.transactions.filter((x) => x.installment?.series_id === t.installment!.series_id).map((x) => x.id) : [t.id]
    await repositories.transactions.removeMany(ids)
    const rule = t.recurrence_id ? f.recurrences.find((r) => r.id === t.recurrence_id) : undefined
    if (rule && !rule.skipped_dates.includes(t.date)) {
      await repositories.recurrences.update(rule.id, { skipped_dates: [...rule.skipped_dates, t.date] })
      await client.invalidateQueries({ queryKey: ['recurrences'] })
    }
    await client.invalidateQueries({ queryKey: ['transactions'] })
    toast.success(ids.length > 1 ? `${ids.length} parcelas excluídas.` : 'Lançamento excluído.')
    setDeleting(null)
  }

  function describe(t: Transaction) {
    const parts: string[] = []
    if (t.kind === 'transfer') {
      const fromName = f.account(t.account_id)?.name ?? f.goal(t.from_goal_id)?.name ?? (t.asset_trade_id ? 'Investimentos' : '?')
      const toName =
        f.account(t.to_account_id)?.name ?? f.goal(t.to_goal_id)?.name ?? (t.to_card_id ? `fatura ${f.card(t.to_card_id)?.name}` : t.asset_trade_id ? 'Investimentos' : '?')
      parts.push(`${fromName} → ${toName}`)
    } else {
      parts.push(f.category(t.category_id)?.name ?? 'Sem categoria')
      parts.push(f.card(t.card_id)?.name ?? f.account(t.account_id)?.name ?? '')
      if (t.card_id && t.invoice_month) parts.push(`fatura ${monthLabel(t.invoice_month).toLowerCase()}`)
    }
    if (t.trip_id) parts.push(trips.find((x) => x.id === t.trip_id)?.name ?? '')
    if (t.group_id) parts.push(groups.find((g) => g.id === t.group_id)?.name ?? 'Grupo')
    return parts.filter(Boolean).join(' · ')
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Lançamentos"
        description="Ganhos, gastos e transferências. Compras no cartão aparecem no mês da fatura."
        actions={
          <>
            <Button variant="outline" nativeButton={false} render={<Link to="/lancamentos/importar" />}>
              <FileUp aria-hidden />
              Importar extrato
            </Button>
            <Button onClick={() => openNew()}>
              <Plus aria-hidden />
              Novo lançamento
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Período"
          value={period}
          options={[
            { value: 'month', label: 'Mês' },
            { value: 'custom', label: 'Personalizado' },
          ]}
          onChange={setPeriod}
        />
        {period === 'month' ? (
          <MonthStepper />
        ) : (
          <div className="flex items-center gap-2">
            <Input type="date" aria-label="De" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
            <span className="text-sm text-muted-foreground">até</span>
            <EndDateInput aria-label="Até" start={from} value={to} onValueChange={setTo} className="w-40" />
          </div>
        )}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Buscar na descrição" placeholder="Buscar" value={text} onChange={(e) => setText(e.target.value)} className="pl-9" />
        </div>
      </div>

      <details className="rounded-xl border bg-card px-5 py-3" open={filtersActive}>
        <summary className="cursor-pointer text-sm font-medium">
          Filtros{filtersActive && <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs text-primary">ativos</span>}
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Field label="Conta ou cartão">
            {(p) => (
              <NativeSelect {...p} value={where} onChange={(e) => setWhere(e.target.value)}>
                <option value="">Todos</option>
                {f.accounts.map((a) => (
                  <option key={a.id} value={`account:${a.id}`}>
                    {a.name}
                  </option>
                ))}
                {f.cards.map((c) => (
                  <option key={c.id} value={`card:${c.id}`}>
                    {c.name} (cartão)
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Categoria">
            {(p) => (
              <NativeSelect {...p} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Todas</option>
                {f.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parent_id ? `› ${c.name}` : c.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Tipo">
            {(p) => (
              <NativeSelect {...p} value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">Todos</option>
                <option value="expense">Gastos</option>
                <option value="income">Ganhos</option>
                <option value="transfer">Transferências</option>
              </NativeSelect>
            )}
          </Field>
          <Field label="Situação">
            {(p) => (
              <NativeSelect {...p} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Todas</option>
                <option value="done">Realizados</option>
                <option value="planned">Previstos</option>
                <option value="pending">Pendentes (fatura em aberto)</option>
              </NativeSelect>
            )}
          </Field>
          <Field label="Grupo">
            {(p) => (
              <NativeSelect {...p} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
                <option value="">Todos</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field label="Viagem">
            {(p) => (
              <NativeSelect {...p} value={tripId} onChange={(e) => setTripId(e.target.value)}>
                <option value="">Todas</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </NativeSelect>
            )}
          </Field>
        </div>
        {filtersActive && (
          <Button
            variant="ghost"
            className="mt-3"
            onClick={() => {
              setWhere('')
              setCategoryId('')
              setKind('')
              setStatus('')
              setGroupId('')
              setTripId('')
              setText('')
            }}
          >
            Limpar filtros
          </Button>
        )}
      </details>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Ganhos">
          <Amount minor={totals.income} signed="income" />
        </Stat>
        <Stat label="Gastos">
          <Amount minor={totals.expense} signed="expense" />
        </Stat>
        <Stat label="Resultado" className="col-span-2 sm:col-span-1">
          <Amount minor={totals.income - totals.expense} />
        </Stat>
      </div>

      {!f.ready ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : rows.length === 0 ? (
        <EmptyState
          title={f.transactions.length === 0 ? 'Nenhum lançamento ainda' : 'Nada encontrado com estes filtros'}
          action={
            f.transactions.length === 0 && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => openNew()}>
                  <Plus aria-hidden />
                  Lançar o primeiro gasto
                </Button>
                <Button variant="outline" nativeButton={false} render={<Link to="/lancamentos/importar" />}>
                  Importar extrato
                </Button>
              </div>
            )
          }
        >
          {f.transactions.length === 0
            ? 'Lance à mão ou importe o extrato do banco (OFX, CSV ou Excel). Os saldos das contas passam a se mover a partir daqui.'
            : 'Mude o mês ou limpe os filtros.'}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-4">
          {byDay.map(([day, list]) => (
            <section key={day} className="rounded-xl border bg-card">
              <h2 className="border-b px-3 py-2.5 text-sm font-medium text-muted-foreground sm:px-5">
                {new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
              </h2>
              <ul>
                {list.map((t) => {
                  const cat = f.category(t.category_id)
                  return (
                    <li key={t.id} className="flex items-center gap-2 border-b px-3 py-3 last:border-0 sm:gap-3 sm:px-5">
                      {t.kind === 'transfer' ? (
                        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                          <ArrowLeftRight className="size-4" />
                        </span>
                      ) : (
                        <CategoryIcon icon={cat?.icon ?? 'tag'} color={cat?.color ?? CAT.other} />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-medium">{t.description}</span>
                          {t.status === 'planned' && (
                            <span className="shrink-0 rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground">Previsto</span>
                          )}
                          {pending(t) && (
                            <span
                              className="shrink-0 rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground"
                              title="A fatura deste cartão ainda não foi paga: o valor sai da conta no pagamento."
                            >
                              Pendente
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-sm text-muted-foreground">{describe(t)}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <Amount
                          minor={t.amount_minor}
                          currency={t.currency}
                          signed={t.kind === 'income' ? 'income' : t.kind === 'expense' ? 'expense' : 'neutral'}
                          className={cn('font-medium', (t.status === 'planned' || pending(t)) && 'text-muted-foreground')}
                        />
                        {t.currency !== 'BRL' && (
                          <span className="tabular block text-xs text-muted-foreground">
                            <Amount minor={f.txBrl(t)} />
                          </span>
                        )}
                      </span>
                      <span className="-mr-1.5 flex shrink-0 sm:mr-0">
                        {t.status === 'planned' && (
                          <Button variant="ghost" size="icon" aria-label={`Marcar ${t.description} como realizado`} onClick={() => confirm(t)}>
                            <CheckCircle2 />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar ${t.description}`}
                          disabled={!!t.asset_trade_id}
                          title={t.asset_trade_id ? 'Movimento de investimento: edite na tela Investimentos' : undefined}
                          onClick={() => openEdit(t)}
                        >
                          <Pencil />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Excluir ${t.description}`} onClick={() => setDeleting(t)}>
                          <Trash2 />
                        </Button>
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {deleting?.description}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.installment
                ? `Esta é a parcela ${deleting.installment.number} de ${deleting.installment.total}. Exclua só ela ou a compra inteira.`
                : 'O saldo da conta volta ao que era antes deste lançamento.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter</AlertDialogCancel>
            {deleting?.installment && (
              <Button variant="outline" onClick={() => deleting && remove(deleting, false)}>
                Só esta parcela
              </Button>
            )}
            <AlertDialogAction variant="destructive" onClick={() => deleting && remove(deleting, true)}>
              {deleting?.installment ? 'Todas as parcelas' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
