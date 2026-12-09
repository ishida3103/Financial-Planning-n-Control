import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Segmented } from '@/components/page'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { todayIso } from '@/domain/dates'
import { formatRate, parseRate } from '@/domain/fx'
import { invoiceMonthFor, splitInstallments } from '@/domain/ledger'
import { formatMoney, money, parseAmount, toInputString } from '@/domain/money'
import type { Transaction, TransactionKind } from '@/domain/schemas'
import { useMyGroups } from '@/features/groups/useMyGroups'
import { useMyTrips } from '@/features/trips/useMyTrips'
import { useFinance } from '@/features/finance/useFinance'
import { monthLabel } from '@/lib/format'

const KIND_OPTIONS = [
  { value: 'expense', label: 'Gasto' },
  { value: 'income', label: 'Ganho' },
  { value: 'transfer', label: 'Transferência' },
] as const

export interface TransactionDefaults {
  kind?: TransactionKind
  account_id?: string | null
  card_id?: string | null
  to_card_id?: string | null
  invoice_month?: string | null
  to_goal_id?: string | null
  from_goal_id?: string | null
  amount_minor?: number
  description?: string
  trip_id?: string | null
  group_id?: string | null
  category_id?: string | null
  date?: string
  debt_id?: string | null
  currency?: string
  status?: 'done' | 'planned'
}

/** Create or edit a lançamento (RF-01..08, RF-26, RF-46, RF-51, RF-58). */
export function TransactionForm({
  initial,
  defaults,
  onSaved,
  onDone,
}: {
  initial?: Transaction
  defaults?: TransactionDefaults
  onSaved?: (rows: Transaction[]) => void | Promise<void>
  onDone: () => void
}) {
  const f = useFinance()
  const groups = useMyGroups()
  const trips = useMyTrips()
  const client = useQueryClient()
  const seed = { ...defaults, ...initial }
  const [kind, setKind] = useState<TransactionKind>(seed.kind ?? 'expense')
  const [description, setDescription] = useState(seed.description ?? '')
  const [amount, setAmount] = useState(seed.amount_minor ? toInputString(money(seed.amount_minor, initial?.currency ?? defaults?.currency ?? 'BRL')) : '')
  const [date, setDate] = useState(seed.date ?? todayIso())
  const [planned, setPlanned] = useState((initial?.status ?? defaults?.status) === 'planned')
  const [source, setSource] = useState(
    seed.card_id ? `card:${seed.card_id}` : seed.from_goal_id ? `goal:${seed.from_goal_id}` : seed.account_id ? `account:${seed.account_id}` : f.activeAccounts[0] ? `account:${f.activeAccounts[0].id}` : '',
  )
  const [target, setTarget] = useState(
    seed.to_card_id ? `card:${seed.to_card_id}` : seed.to_goal_id ? `goal:${seed.to_goal_id}` : initial?.to_account_id ? `account:${initial.to_account_id}` : '',
  )
  const [invoiceMonth, setInvoiceMonth] = useState(seed.invoice_month ?? '')
  const [installments, setInstallments] = useState(1)
  const [categoryId, setCategoryId] = useState(seed.category_id ?? '')
  const [tripId, setTripId] = useState(seed.trip_id ?? '')
  const [groupId, setGroupId] = useState(seed.group_id ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [currencyOverride, setCurrencyOverride] = useState(initial?.currency ?? defaults?.currency ?? '')
  const [rateText, setRateText] = useState(initial?.fx_to_brl_micros ? formatRate(initial.fx_to_brl_micros) : '')
  const [toAmount, setToAmount] = useState(initial?.to_amount_minor ? toInputString(money(initial.to_amount_minor, 'BRL')) : '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const [sourceType, sourceId] = source.split(':') as ['account' | 'card' | 'goal' | '', string]
  const [targetType, targetId] = target.split(':') as ['account' | 'card' | 'goal' | '', string]
  const sourceCurrency =
    sourceType === 'card' ? f.card(sourceId)?.currency : sourceType === 'goal' ? f.goal(sourceId)?.currency : f.account(sourceId)?.currency
  const currency = (kind !== 'transfer' && currencyOverride) || sourceCurrency || 'BRL'
  const targetCurrency =
    targetType === 'card' ? f.card(targetId)?.currency : targetType === 'goal' ? f.goal(targetId)?.currency : f.account(targetId)?.currency
  const crossCurrency = kind === 'transfer' && targetCurrency && targetCurrency !== currency
  const card = sourceType === 'card' ? f.card(sourceId) : undefined
  const firstInvoice = card ? invoiceMonthFor(card, date) : null
  const categories = f.categories.filter((c) => c.kind === (kind === 'income' ? 'income' : 'expense'))
  const parsedPreview = parseAmount(amount, currency)

  const targetInvoices = useMemo(() => {
    if (targetType !== 'card') return []
    const months = new Set(f.transactions.filter((t) => t.card_id === targetId && t.invoice_month).map((t) => t.invoice_month!))
    return [...months].sort()
  }, [targetType, targetId, f.transactions])

  const sourceOptions = (
    <>
      {f.activeAccounts.length > 0 && (
        <optgroup label="Contas">
          {f.activeAccounts.map((a) => (
            <option key={a.id} value={`account:${a.id}`}>
              {a.name}
            </option>
          ))}
        </optgroup>
      )}
      {kind === 'expense' && f.cards.filter((c) => !c.archived).length > 0 && (
        <optgroup label="Cartões de crédito">
          {f.cards
            .filter((c) => !c.archived)
            .map((c) => (
              <option key={c.id} value={`card:${c.id}`}>
                {c.name}
              </option>
            ))}
        </optgroup>
      )}
      {kind === 'transfer' && f.goals.filter((g) => !g.archived).length > 0 && (
        <optgroup label="Cofrinhos">
          {f.goals
            .filter((g) => !g.archived)
            .map((g) => (
              <option key={g.id} value={`goal:${g.id}`}>
                {g.name}
              </option>
            ))}
        </optgroup>
      )}
    </>
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    const parsed = parseAmount(amount, currency)
    if (!description.trim()) next.description = 'Descreva o lançamento, por exemplo "Mercado".'
    if (!parsed || parsed.amountMinor <= 0) next.amount = 'Informe um valor maior que zero, como 49,90.'
    if (!source) next.source = kind === 'income' ? 'Escolha a conta que recebe.' : 'Escolha de onde sai o dinheiro.'
    if (kind === 'transfer' && !target) next.target = 'Escolha para onde vai o dinheiro.'
    if (kind === 'transfer' && target === source) next.target = 'Origem e destino precisam ser diferentes.'
    if (kind === 'transfer' && targetType === 'card' && !invoiceMonth) next.invoice = 'Escolha a fatura que está pagando.'
    let fx: number | null = null
    if (currency !== 'BRL') {
      fx = parseRate(rateText) ?? f.rate(currency, date)
      if (!fx) next.rate = `Informe quanto vale 1 ${currency} em reais nesta data.`
    }
    let toAmountMinor: number | null = null
    if (crossCurrency) {
      const p = parseAmount(toAmount, targetCurrency!)
      if (!p || p.amountMinor <= 0) next.toAmount = `Informe quanto chegou em ${targetCurrency}.`
      else toAmountMinor = p.amountMinor
    }
    setErrors(next)
    if (Object.keys(next).length || !parsed) return

    const common = {
      kind,
      status: planned ? ('planned' as const) : ('done' as const),
      date,
      description: description.trim(),
      currency,
      fx_to_brl_micros: currency === 'BRL' ? null : fx,
      account_id: sourceType === 'account' ? sourceId : null,
      card_id: sourceType === 'card' ? sourceId : null,
      from_goal_id: sourceType === 'goal' ? sourceId : null,
      to_account_id: kind === 'transfer' && targetType === 'account' ? targetId : null,
      to_goal_id: kind === 'transfer' && targetType === 'goal' ? targetId : null,
      to_card_id: kind === 'transfer' && targetType === 'card' ? targetId : null,
      to_amount_minor: toAmountMinor,
      invoice_month: kind === 'transfer' && targetType === 'card' ? invoiceMonth : null,
      category_id: kind === 'transfer' ? null : categoryId || null,
      trip_id: tripId || null,
      group_id: groupId || null,
      debt_id: initial?.debt_id ?? defaults?.debt_id ?? null,
      notes,
    }
    setBusy(true)
    try {
      if (initial) {
        await repositories.transactions.update(initial.id, {
          ...common,
          amount_minor: parsed.amountMinor,
          invoice_month: card ? (initial.installment ? initial.invoice_month : firstInvoice) : common.invoice_month,
        })
        toast.success('Lançamento atualizado.')
      } else if (card && installments > 1) {
        const series = crypto.randomUUID()
        const rows = await repositories.transactions.createMany(
          splitInstallments(parsed.amountMinor, installments, firstInvoice!).map((p) => ({
            ...common,
            description: `${common.description} (${p.number}/${installments})`,
            amount_minor: p.amount_minor,
            invoice_month: p.invoice_month,
            installment: { series_id: series, number: p.number, total: installments },
          })),
        )
        await onSaved?.(rows)
        toast.success(`Compra lançada em ${installments} parcelas.`)
      } else {
        const row = await repositories.transactions.create({ ...common, amount_minor: parsed.amountMinor, invoice_month: card ? firstInvoice : common.invoice_month })
        await onSaved?.([row])
        toast.success(kind === 'transfer' ? 'Transferência registrada.' : kind === 'income' ? 'Ganho lançado.' : 'Gasto lançado.')
      }
      await client.invalidateQueries({ queryKey: ['transactions'] })
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.')
    } finally {
      setBusy(false)
    }
  }

  if (!f.ready) return <p className="text-sm text-muted-foreground">Carregando…</p>
  if (!f.activeAccounts.length && !f.cards.length)
    return <p className="text-sm text-muted-foreground">Cadastre uma conta antes de lançar. Ela é o ponto de partida dos saldos.</p>

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {!initial?.installment && (
        <Segmented
          label="Tipo de lançamento"
          value={kind}
          options={KIND_OPTIONS}
          onChange={(k) => {
            setKind(k)
            if (k !== 'expense' && sourceType === 'card') setSource(f.activeAccounts[0] ? `account:${f.activeAccounts[0].id}` : '')
            if (k !== 'transfer' && sourceType === 'goal') setSource(f.activeAccounts[0] ? `account:${f.activeAccounts[0].id}` : '')
          }}
        />
      )}
      <Field label="Descrição" error={errors.description}>
        {(p) => <Input {...p} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={kind === 'income' ? 'Salário' : 'Mercado'} autoFocus />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={`Valor${currency !== 'BRL' ? ` (${currency})` : ''}`} error={errors.amount}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />}
        </Field>
        <Field label="Data">{(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
      </div>

      {kind === 'transfer' ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="De" error={errors.source}>
            {(p) => (
              <NativeSelect {...p} value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">Escolha</option>
                {sourceOptions}
              </NativeSelect>
            )}
          </Field>
          <Field label="Para" error={errors.target}>
            {(p) => (
              <NativeSelect {...p} value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Escolha</option>
                <optgroup label="Contas">
                  {f.activeAccounts.map((a) => (
                    <option key={a.id} value={`account:${a.id}`}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
                {f.goals.some((g) => !g.archived) && (
                  <optgroup label="Cofrinhos">
                    {f.goals
                      .filter((g) => !g.archived)
                      .map((g) => (
                        <option key={g.id} value={`goal:${g.id}`}>
                          {g.name}
                        </option>
                      ))}
                  </optgroup>
                )}
                {f.cards.length > 0 && (
                  <optgroup label="Pagar fatura do cartão">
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
        </div>
      ) : (
        <Field label={kind === 'income' ? 'Conta que recebe' : 'Pago com'} error={errors.source}>
          {(p) => (
            <NativeSelect {...p} value={source} onChange={(e) => setSource(e.target.value)} disabled={!!initial?.installment}>
              <option value="">Escolha</option>
              {sourceOptions}
            </NativeSelect>
          )}
        </Field>
      )}

      {targetType === 'card' && kind === 'transfer' && (
        <Field label="Fatura" error={errors.invoice}>
          {(p) => (
            <NativeSelect {...p} value={invoiceMonth} onChange={(e) => setInvoiceMonth(e.target.value)}>
              <option value="">Escolha a fatura</option>
              {targetInvoices.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      )}

      {crossCurrency && (
        <Field label={`Valor recebido (${targetCurrency})`} error={errors.toAmount}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={toAmount} onChange={(e) => setToAmount(e.target.value)} />}
        </Field>
      )}

      {card && !initial && (
        <Field
          label="Parcelas"
          hint={
            firstInvoice
              ? installments > 1 && parsedPreview
                ? `${installments}× de ${formatMoney(money(Math.floor(parsedPreview.amountMinor / installments), currency))}, a partir da fatura de ${monthLabel(firstInvoice).toLowerCase()}.`
                : `Entra na fatura de ${monthLabel(firstInvoice).toLowerCase()}.`
              : undefined
          }
        >
          {(p) => (
            <NativeSelect {...p} value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'À vista' : `${n}×`}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      )}

      {kind !== 'transfer' && (
        <Field label="Categoria">
          {(p) => (
            <NativeSelect {...p} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Sem categoria</option>
              {categories
                .filter((c) => !c.parent_id)
                .map((c) => [
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>,
                  ...categories
                    .filter((s) => s.parent_id === c.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {`${c.name} › ${s.name}`}
                      </option>
                    )),
                ])}
            </NativeSelect>
          )}
        </Field>
      )}

      {kind !== 'transfer' && (
        <details className="group rounded-lg border px-3 py-2" open={!!(currencyOverride || tripId || groupId || notes)}>
          <summary className="cursor-pointer text-sm font-medium">Mais opções: moeda, viagem, grupo, observação</summary>
          <div className="mt-3 grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Moeda do gasto">
                {(p) => (
                  <NativeSelect {...p} value={currency} onChange={(e) => setCurrencyOverride(e.target.value)}>
                    {['BRL', 'USD', 'EUR', 'GBP', 'ARS', 'CLP', 'JPY'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
              {currency !== 'BRL' && (
                <Field
                  label={`1 ${currency} em R$`}
                  error={errors.rate}
                  hint={f.rate(currency, date) ? `Cotação salva: ${formatRate(f.rate(currency, date)!)}` : 'Sem cotação salva para esta moeda.'}
                >
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="decimal"
                      className="tabular text-right"
                      value={rateText}
                      onChange={(e) => setRateText(e.target.value)}
                      placeholder={f.rate(currency, date) ? formatRate(f.rate(currency, date)!) : '5,00'}
                    />
                  )}
                </Field>
              )}
            </div>
            {trips.length > 0 && (
              <Field label="Viagem">
                {(p) => (
                  <NativeSelect {...p} value={tripId} onChange={(e) => setTripId(e.target.value)}>
                    <option value="">Nenhuma</option>
                    {trips.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
            )}
            {groups.length > 0 && (
              <Field label="Compartilhar com o grupo" hint="A parte de cada membro segue a regra de divisão do grupo.">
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
            <Field label="Observação">{(p) => <Input {...p} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
          </div>
        </details>
      )}

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={planned} onChange={(e) => setPlanned(e.target.checked)} className="size-4 accent-[var(--primary)]" />
        Previsto (ainda não aconteceu; não mexe no saldo)
      </label>

      {currency !== 'BRL' && parsedPreview && f.toBrl(parsedPreview.amountMinor, currency, date, parseRate(rateText)) !== null && (
        <p className="tabular text-sm text-muted-foreground">
          ≈ {formatMoney(money(f.toBrl(parsedPreview.amountMinor, currency, date, parseRate(rateText))!, 'BRL'))}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {initial ? 'Salvar alterações' : 'Lançar'}
        </Button>
      </DialogFooter>
    </form>
  )
}
