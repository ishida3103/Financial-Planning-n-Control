import { CreditCard, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, PageHeader, Panel, ProgressBar } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useCollectionMutations } from '@/data/hooks'
import { projectedCardCharges } from '@/domain/card-forecast'
import { shiftMonth } from '@/domain/dates'
import { cardUsedLimit, invoiceClosingDate, invoiceDueDate, invoiceMonthFor, invoiceSummary } from '@/domain/ledger'
import { money, parseAmount, toInputString } from '@/domain/money'
import type { Card } from '@/domain/schemas'
import { useFinance, type Finance } from '@/features/finance/useFinance'
import { useEntryDialog } from '@/features/transactions/TransactionDialog'
import { monthLabel, shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'

/** How many invoices ahead recurring charges are forecast. */
const FORECAST_INVOICES = 12

function PlannedTag() {
  return <span className="ml-2 rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground">Previsto</span>
}

const BANKS = ['Inter', 'C6 Bank', 'BTG Pactual', 'XP', 'Itaú', 'Bradesco', 'Santander', 'Banco do Brasil', 'Nubank', 'Caixa']

function CardForm({ initial, onDone }: { initial?: Card; onDone: () => void }) {
  const f = useFinance()
  const { create, update } = useCollectionMutations('cards')
  const [name, setName] = useState(initial?.name ?? '')
  const [institution, setInstitution] = useState(initial?.institution ?? '')
  const [currency, setCurrency] = useState(initial?.currency ?? 'BRL')
  const [limit, setLimit] = useState(initial ? toInputString(money(initial.limit_minor, initial.currency)) : '')
  const [closing, setClosing] = useState(initial?.closing_day ?? 5)
  const [due, setDue] = useState(initial?.due_day ?? 12)
  const [account, setAccount] = useState(initial?.payment_account_id ?? f.activeAccounts[0]?.id ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseAmount(limit, currency)
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Dê um nome ao cartão, por exemplo "Inter Black".'
    if (!parsed || parsed.amountMinor < 0) next.limit = 'Informe o limite, como 8.000,00.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const input = {
      name: name.trim(),
      institution: institution || undefined,
      currency,
      limit_minor: parsed.amountMinor,
      closing_day: closing,
      due_day: due,
      payment_account_id: account || null,
    }
    if (initial) await update.mutateAsync({ id: initial.id, patch: input })
    else await create.mutateAsync(input)
    toast.success(initial ? 'Cartão atualizado.' : 'Cartão criado.')
    onDone()
  }

  const days = Array.from({ length: 31 }, (_, i) => i + 1)
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Nome" error={errors.name}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Inter Black" autoFocus />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Banco">
          {(p) => (
            <NativeSelect {...p} value={institution} onChange={(e) => setInstitution(e.target.value)}>
              <option value="">Outro</option>
              {BANKS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Moeda">
          {(p) => (
            <NativeSelect {...p} value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!initial}>
              {['BRL', 'USD', 'EUR'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      <Field label="Limite" error={errors.limit}>
        {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="0,00" />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dia do fechamento" hint="Compras depois deste dia vão para a fatura seguinte.">
          {(p) => (
            <NativeSelect {...p} value={closing} onChange={(e) => setClosing(Number(e.target.value))}>
              {days.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Dia do vencimento">
          {(p) => (
            <NativeSelect {...p} value={due} onChange={(e) => setDue(Number(e.target.value))}>
              {days.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      <Field label="Conta que paga a fatura">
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
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar alterações' : 'Criar cartão'}</Button>
      </DialogFooter>
    </form>
  )
}

function CardPanel({ card, f, onEdit }: { card: Card; f: Finance; onEdit: () => void }) {
  const openNew = useEntryDialog((s) => s.openNew)
  const { remove } = useCollectionMutations('cards')
  const current = invoiceMonthFor(card, f.today)
  const [selected, setSelected] = useState(current)
  const used = cardUsedLimit(card.id, f.transactions)
  // Recurring charges not materialized yet still belong to their future invoices (by closing day).
  const forecast = projectedCardCharges(card, f.recurrences, f.transactions, f.today, shiftMonth(current, FORECAST_INVOICES - 1))
  const forecastOf = (m: string) => forecast.filter((p) => p.invoice_month === m).reduce((sum, p) => sum + p.amount_minor, 0)
  const invoiceMonths = [
    ...new Set([
      shiftMonth(current, -1),
      current,
      ...f.transactions.filter((t) => t.card_id === card.id && t.invoice_month).map((t) => t.invoice_month!),
      ...forecast.map((p) => p.invoice_month),
    ]),
  ]
    .filter((m) => m >= shiftMonth(current, -3))
    .sort()
  const summary = invoiceSummary(card.id, selected, f.transactions)
  const forecastSelected = forecastOf(selected)
  const total = summary.purchases + forecastSelected
  const purchases = [
    ...f.transactions
      .filter((t) => t.card_id === card.id && t.invoice_month === selected)
      .map((t) => ({ key: t.id, date: t.date, description: t.description, category_id: t.category_id, amount_minor: t.amount_minor, currency: t.currency, planned: t.status === 'planned' })),
    ...forecast
      .filter((p) => p.invoice_month === selected)
      .map((p) => ({ key: `${p.recurrence_id}:${p.date}`, date: p.date, description: p.description, category_id: p.category_id, amount_minor: p.amount_minor, currency: p.currency, planned: true })),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const closed = invoiceClosingDate(card, selected) < f.today
  const hasTx = f.transactions.some((t) => t.card_id === card.id || t.to_card_id === card.id)

  return (
    <Panel padded={false}>
      <div className="flex flex-wrap items-center gap-4 border-b px-5 py-4">
        <span className="grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground">
          <CreditCard className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{card.name}</h2>
          <p className="text-sm text-muted-foreground">
            Fecha dia {card.closing_day} · vence dia {card.due_day}
            {card.payment_account_id && ` · paga com ${f.account(card.payment_account_id)?.name}`}
          </p>
        </div>
        <div className="w-full max-w-xs">
          <div className="mb-1 flex justify-between text-sm">
            <span className="text-muted-foreground">Limite usado</span>
            <span className="tabular">
              <Amount minor={used} currency={card.currency} /> de <Amount minor={card.limit_minor} currency={card.currency} />
            </span>
          </div>
          <ProgressBar value={used} max={card.limit_minor} over={used > card.limit_minor} />
          <p className="tabular mt-1 text-sm text-muted-foreground">
            Disponível: <Amount minor={card.limit_minor - used} currency={card.currency} />
          </p>
        </div>
        <span className="flex">
          <Button variant="ghost" size="icon" aria-label={`Editar ${card.name}`} onClick={onEdit}>
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Excluir ${card.name}`}
            disabled={hasTx}
            title={hasTx ? 'O cartão tem lançamentos; exclua-os antes ou edite o cartão' : undefined}
            onClick={() => remove.mutate(card.id, { onSuccess: () => toast.success('Cartão excluído.') })}
          >
            <Trash2 />
          </Button>
        </span>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b px-4 py-2" role="tablist" aria-label={`Faturas do ${card.name}`}>
        {invoiceMonths.map((m) => {
          const s = invoiceSummary(card.id, m, f.transactions)
          return (
            <button
              key={m}
              role="tab"
              aria-selected={m === selected}
              onClick={() => setSelected(m)}
              className={cn('shrink-0 rounded-md px-3 py-1.5 text-left text-sm', m === selected ? 'bg-brand-soft text-primary' : 'hover:bg-muted')}
            >
              <span className="block font-medium capitalize">
                {monthLabel(m).split(' ')[0]} {m === current && '· atual'}
              </span>
              <span className="tabular block text-xs text-muted-foreground">
                <Amount minor={s.purchases + forecastOf(m)} currency={card.currency} />
              </span>
            </button>
          )
        })}
      </div>

      <div className="px-5 py-4" role="tabpanel">
        <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span>
            Fatura de {monthLabel(selected).toLowerCase()}: <strong className="tabular"><Amount minor={total} currency={card.currency} /></strong>
          </span>
          {forecastSelected > 0 && (
            <span className="text-muted-foreground">
              inclui <Amount minor={forecastSelected} currency={card.currency} /> previsto de recorrências
            </span>
          )}
          <span className="text-muted-foreground">
            {closed ? 'Fechada' : 'Fecha'} em {shortDate(invoiceClosingDate(card, selected))} · vence em {shortDate(invoiceDueDate(card, selected))}
          </span>
          {summary.paid > 0 && (
            <span className="text-positive">
              Pago: <Amount minor={summary.paid} currency={card.currency} />
            </span>
          )}
          {summary.open > 0 && (
            <Button
              size="sm"
              className="ml-auto"
              onClick={() =>
                openNew(
                  {
                    kind: 'transfer',
                    account_id: card.payment_account_id ?? undefined,
                    to_card_id: card.id,
                    invoice_month: selected,
                    amount_minor: summary.open,
                    description: `Pagamento fatura ${card.name}`,
                    date: invoiceDueDate(card, selected) < f.today ? f.today : invoiceDueDate(card, selected),
                  },
                  `Pagar fatura de ${monthLabel(selected).toLowerCase()}`,
                )
              }
            >
              Pagar fatura
            </Button>
          )}
        </div>
        {purchases.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma compra nesta fatura.</p>
        ) : (
          <ul className="divide-y">
            {purchases.map((t) => (
              <li key={t.key} className="flex items-center gap-3 py-2 text-sm">
                <span className="tabular w-12 text-muted-foreground">{shortDate(t.date)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {t.description}
                  {t.planned && <PlannedTag />}
                </span>
                <span className="hidden text-muted-foreground sm:inline">{f.category(t.category_id)?.name}</span>
                <Amount minor={t.amount_minor} currency={t.currency} />
              </li>
            ))}
          </ul>
        )}
        <Button variant="outline" size="sm" className="mt-3" onClick={() => openNew({ kind: 'expense', card_id: card.id })}>
          <Plus aria-hidden /> Compra neste cartão
        </Button>
      </div>
    </Panel>
  )
}

export function CardsPage() {
  const f = useFinance()
  const [editing, setEditing] = useState<Card | 'new' | null>(null)
  const cards = f.cards.filter((c) => !c.archived)
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Cartões"
        description="Cada compra entra na fatura certa pelo dia de fechamento; parcelas caem nas faturas seguintes."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden /> Novo cartão
          </Button>
        }
      />
      {f.ready && cards.length === 0 ? (
        <EmptyState
          title="Nenhum cartão ainda"
          action={
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden /> Cadastrar cartão
            </Button>
          }
        >
          Informe o limite e os dias de fechamento e vencimento. As compras parceladas aparecem sozinhas nas próximas faturas.
        </EmptyState>
      ) : (
        cards.map((c) => <CardPanel key={c.id} card={c} f={f} onEdit={() => setEditing(c)} />)
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Novo cartão' : 'Editar cartão'}</DialogTitle>
            <DialogDescription>O fechamento define em qual fatura cada compra entra.</DialogDescription>
          </DialogHeader>
          {editing !== null && <CardForm key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}
