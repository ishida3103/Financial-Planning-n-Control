import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Landmark, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, PageHeader, ProgressBar, Stat } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { schedule } from '@/domain/debt'
import { todayIso } from '@/domain/dates'
import { parseRate } from '@/domain/fx'
import { money, parseAmount, toInputString } from '@/domain/money'
import type { Debt } from '@/domain/schemas'
import { useFinance } from '@/features/finance/useFinance'
import { usePortfolio } from '@/features/finance/usePortfolio'
import { useEntryDialog } from '@/features/transactions/TransactionDialog'
import { brl } from '@/lib/format'
import { cn } from '@/lib/utils'

const rateText = (ppm: number) => (ppm / 10_000).toLocaleString('pt-BR', { maximumFractionDigits: 4 })
const annual = (ppm: number) => ((Math.pow(1 + ppm / 1_000_000, 12) - 1) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const dmy = (iso: string) => iso.split('-').reverse().join('/')

function DebtForm({ initial, onDone }: { initial?: Debt; onDone: () => void }) {
  const f = useFinance()
  const client = useQueryClient()
  const [name, setName] = useState(initial?.name ?? '')
  const [principal, setPrincipal] = useState(initial ? toInputString(money(initial.principal_minor, 'BRL')) : '')
  const [rate, setRate] = useState(initial ? rateText(initial.monthly_rate_ppm) : '')
  const [installments, setInstallments] = useState(String(initial?.installments ?? ''))
  const [system, setSystem] = useState<Debt['system']>(initial?.system ?? 'price')
  const [first, setFirst] = useState(initial?.first_due_date ?? '')
  const [paidBefore, setPaidBefore] = useState(String(initial?.paid_before ?? 0))
  const [account, setAccount] = useState(initial?.account_id ?? f.activeAccounts[0]?.id ?? '')
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? f.categories.find((c) => c.kind === 'expense' && c.name === 'Moradia')?.id ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const ppm = parseRate(rate)
  const n = Number(installments)
  const parsed = parseAmount(principal, 'BRL')
  const preview =
    parsed && parsed.amountMinor > 0 && ppm !== null && Number.isInteger(n) && n > 0 && n <= 600 && first
      ? schedule({ principal_minor: parsed.amountMinor, monthly_rate_ppm: Math.round(ppm / 100), installments: n, system, first_due_date: first, extra_payments: [] })
      : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    const pb = Number(paidBefore || 0)
    if (!name.trim()) next.name = 'Dê um nome, por exemplo "Financiamento do carro".'
    if (!parsed || parsed.amountMinor <= 0) next.principal = 'Informe o valor financiado.'
    if (ppm === null) next.rate = 'Informe a taxa ao mês, como 1,29.'
    if (!Number.isInteger(n) || n < 1 || n > 600) next.installments = 'De 1 a 600 parcelas.'
    if (!first) next.first = 'Informe o vencimento da primeira parcela.'
    if (!Number.isInteger(pb) || pb < 0 || pb >= n) next.paidBefore = 'Um número menor que o total de parcelas.'
    setErrors(next)
    if (Object.keys(next).length || !parsed || ppm === null) return
    const input = {
      name: name.trim(),
      principal_minor: parsed.amountMinor,
      currency: 'BRL',
      monthly_rate_ppm: Math.round(ppm / 100),
      installments: n,
      system,
      first_due_date: first,
      paid_before: pb,
      account_id: account || null,
      category_id: categoryId || null,
    }
    if (initial) await repositories.debts.update(initial.id, input)
    else await repositories.debts.create(input)
    await client.invalidateQueries({ queryKey: ['debts'] })
    toast.success(initial ? 'Financiamento atualizado.' : 'Financiamento cadastrado com o cronograma de parcelas.')
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Nome" error={errors.name}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Financiamento do carro" autoFocus />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor financiado" error={errors.principal}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={principal} onChange={(e) => setPrincipal(e.target.value)} placeholder="0,00" />}
        </Field>
        <Field label="Juros ao mês (%)" error={errors.rate} hint={ppm !== null ? `≈ ${annual(Math.round(ppm / 100))}% ao ano` : undefined}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="1,29" />}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Parcelas" error={errors.installments}>
          {(p) => <Input {...p} inputMode="numeric" className="tabular text-right" value={installments} onChange={(e) => setInstallments(e.target.value)} placeholder="48" />}
        </Field>
        <Field label="Sistema">
          {(p) => (
            <NativeSelect {...p} value={system} onChange={(e) => setSystem(e.target.value as Debt['system'])}>
              <option value="price">Price</option>
              <option value="sac">SAC</option>
            </NativeSelect>
          )}
        </Field>
        <Field label="1ª parcela vence" error={errors.first}>
          {(p) => <Input {...p} type="date" value={first} onChange={(e) => setFirst(e.target.value)} />}
        </Field>
      </div>
      <p className="-mt-1 text-xs text-muted-foreground">Price: parcelas iguais. SAC: amortização fixa, parcelas que diminuem.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Já pagas" error={errors.paidBefore} hint="Antes do Trilha">
          {(p) => <Input {...p} inputMode="numeric" className="tabular text-right" value={paidBefore} onChange={(e) => setPaidBefore(e.target.value)} />}
        </Field>
        <Field label="Paga com">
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
        <Field label="Categoria">
          {(p) => (
            <NativeSelect {...p} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Sem categoria</option>
              {f.categories
                .filter((c) => c.kind === 'expense' && !c.parent_id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      {preview && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          {system === 'price' ? `${n} parcelas de ${brl(preview[0].payment_minor)}` : `1ª parcela de ${brl(preview[0].payment_minor)}, última de ${brl(preview[preview.length - 1].payment_minor)}`}
          {' · '}total {brl(preview.reduce((s, r) => s + r.payment_minor, 0))} (juros de {brl(preview.reduce((s, r) => s + r.interest_minor, 0))})
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar' : 'Cadastrar'}</Button>
      </DialogFooter>
    </form>
  )
}

function ExtraForm({ debt, onDone }: { debt: Debt; onDone: () => void }) {
  const f = useFinance()
  const client = useQueryClient()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIso())
  const [account, setAccount] = useState(debt.account_id ?? f.activeAccounts[0]?.id ?? '')
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseAmount(amount, debt.currency)
    if (!parsed || parsed.amountMinor <= 0) return setError('Informe o valor da amortização.')
    await repositories.debts.update(debt.id, { extra_payments: [...debt.extra_payments, { date, amount_minor: parsed.amountMinor }].sort((a, b) => a.date.localeCompare(b.date)) })
    if (account)
      await repositories.transactions.create({
        kind: 'expense',
        status: 'done',
        date,
        description: `Amortização extra · ${debt.name}`,
        amount_minor: parsed.amountMinor,
        currency: debt.currency,
        account_id: account,
        category_id: debt.category_id,
      })
    await Promise.all([client.invalidateQueries({ queryKey: ['debts'] }), client.invalidateQueries({ queryKey: ['transactions'] })])
    toast.success('Amortização registrada. As próximas parcelas foram recalculadas.')
    onDone()
  }
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor" error={error}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />}
        </Field>
        <Field label="Data">{(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
      </div>
      <Field label="Sai da conta">
        {(p) => (
          <NativeSelect {...p} value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">Não lançar (só recalcular)</option>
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
        <Button type="submit">Registrar amortização</Button>
      </DialogFooter>
    </form>
  )
}

/** Financiamentos e empréstimos (RF-48, RF-49). */
export function DebtsPage() {
  const f = useFinance()
  const pf = usePortfolio()
  const client = useQueryClient()
  const openNew = useEntryDialog((s) => s.openNew)
  const [modal, setModal] = useState<{ type: 'debt'; debt?: Debt } | { type: 'extra'; debt: Debt } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const totalLeft = pf.debts.reduce((s, d) => s + (f.toBrl(d.status.left_to_pay_minor, d.debt.currency) ?? 0), 0)
  const monthly = pf.debts.reduce((s, d) => s + (d.status.next ? (f.toBrl(d.status.next.payment_minor, d.debt.currency) ?? 0) : 0), 0)

  async function removeDebt(d: Debt) {
    const linked = f.transactions.filter((t) => t.debt_id === d.id)
    for (const t of linked) await repositories.transactions.update(t.id, { debt_id: null })
    await repositories.debts.remove(d.id)
    await Promise.all([client.invalidateQueries({ queryKey: ['debts'] }), client.invalidateQueries({ queryKey: ['transactions'] })])
    toast.success('Financiamento excluído. Os pagamentos já lançados continuam no histórico.')
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Financiamentos"
        description="Carro, imóvel, empréstimos. O cronograma sai do valor, da taxa e do prazo; cada parcela paga é um lançamento."
        actions={
          <Button onClick={() => setModal({ type: 'debt' })}>
            <Plus aria-hidden /> Novo financiamento
          </Button>
        }
      />
      {pf.ready && pf.debts.length === 0 ? (
        <EmptyState
          title="Nenhum financiamento"
          action={
            <Button onClick={() => setModal({ type: 'debt' })}>
              <Plus aria-hidden /> Cadastrar financiamento
            </Button>
          }
        >
          Com valor, juros, prazo e sistema (Price ou SAC), o Trilha monta as parcelas, acompanha o saldo devedor e mostra o efeito de amortizar antes.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label="Saldo devedor">
              <Amount minor={pf.debtsBrl} />
            </Stat>
            <Stat label="Falta pagar (com juros)">
              <Amount minor={totalLeft} />
            </Stat>
            <Stat label="Próximas parcelas somadas">
              <Amount minor={monthly} />
            </Stat>
          </div>
          {pf.debts.map(({ debt: d, status: s }) => {
            const expanded = open === d.id
            const rows = schedule(d)
            return (
              <section key={d.id} className="rounded-xl border bg-card">
                <div className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <span className="grid size-10 place-items-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
                    <Landmark className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">{d.name}</h2>
                    <p className="text-sm text-muted-foreground">
                      {d.system === 'price' ? 'Price' : 'SAC'} · {rateText(d.monthly_rate_ppm)}% a.m. ({annual(d.monthly_rate_ppm)}% a.a.) · {d.installments} parcelas
                    </p>
                  </div>
                  <div className="w-full max-w-xs">
                    <div className="mb-1 flex justify-between text-sm">
                      <span className="text-muted-foreground">
                        {s.paidCount} de {d.installments} pagas
                      </span>
                      <span className="tabular">
                        saldo <Amount minor={s.balance_minor} className="font-medium" />
                      </span>
                    </div>
                    <ProgressBar value={s.paidCount} max={d.installments} />
                  </div>
                  <span className="flex">
                    <Button variant="ghost" size="icon" aria-label={`Editar ${d.name}`} onClick={() => setModal({ type: 'debt', debt: d })}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Excluir ${d.name}`} onClick={() => removeDebt(d)}>
                      <Trash2 />
                    </Button>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-5 py-3 text-sm">
                  {s.next ? (
                    <span>
                      Próxima: parcela {s.next.number} de <Amount minor={s.next.payment_minor} className="font-medium" /> em {dmy(s.next.due_date)}
                      {s.overdueCount > 0 && <span className="ml-2 font-medium text-negative">{s.overdueCount} em atraso</span>}
                    </span>
                  ) : (
                    <span className="font-medium text-positive">Quitado.</span>
                  )}
                  <span className="text-muted-foreground">
                    Falta pagar <Amount minor={s.left_to_pay_minor} /> · já pago <Amount minor={s.paid_minor} />
                  </span>
                  <span className="ml-auto flex gap-2">
                    {s.next && (
                      <Button
                        size="sm"
                        onClick={() =>
                          openNew(
                            {
                              kind: 'expense',
                              account_id: d.account_id ?? undefined,
                              category_id: d.category_id,
                              amount_minor: s.next!.payment_minor,
                              description: `${d.name} (${s.next!.number}/${d.installments})`,
                              date: s.next!.due_date < f.today ? f.today : s.next!.due_date,
                              debt_id: d.id,
                            },
                            `Pagar parcela ${s.next!.number}`,
                          )
                        }
                      >
                        Pagar parcela
                      </Button>
                    )}
                    {s.next && (
                      <Button size="sm" variant="outline" onClick={() => setModal({ type: 'extra', debt: d })}>
                        Amortizar
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : d.id)}>
                      Cronograma <ChevronDown className={cn('transition-transform motion-reduce:transition-none', expanded && 'rotate-180')} aria-hidden />
                    </Button>
                  </span>
                </div>
                {expanded && (
                  <div className="max-h-96 overflow-auto border-t focus-visible:outline-2 focus-visible:outline-ring" tabIndex={0} role="region" aria-label={`Cronograma de ${d.name}`}>
                    <table className="w-full text-sm">
                      <caption className="sr-only">Cronograma de parcelas de {d.name}</caption>
                      <thead className="sticky top-0 bg-card text-left text-muted-foreground">
                        <tr className="border-b">
                          <th className="px-5 py-2 font-medium">Nº</th>
                          <th className="px-3 py-2 font-medium">Vencimento</th>
                          <th className="px-3 py-2 text-right font-medium">Parcela</th>
                          <th className="px-3 py-2 text-right font-medium">Juros</th>
                          <th className="px-3 py-2 text-right font-medium">Amortização</th>
                          <th className="px-5 py-2 text-right font-medium">Saldo depois</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.number} className={cn('border-b last:border-0', r.number <= s.paidCount && 'text-muted-foreground')}>
                            <td className="tabular px-5 py-1.5">
                              {r.number}
                              {r.number <= s.paidCount && <span className="sr-only"> (paga)</span>}
                            </td>
                            <td className="tabular px-3 py-1.5">{dmy(r.due_date)}</td>
                            <td className="px-3 py-1.5 text-right">
                              <Amount minor={r.payment_minor} />
                            </td>
                            <td className="px-3 py-1.5 text-right">
                              <Amount minor={r.interest_minor} />
                            </td>
                            <td className="px-3 py-1.5 text-right">
                              <Amount minor={r.amortization_minor} />
                            </td>
                            <td className="px-5 py-1.5 text-right">
                              <Amount minor={r.balance_after_minor} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )
          })}
        </>
      )}
      <Dialog open={modal !== null} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
          {modal?.type === 'debt' && (
            <>
              <DialogHeader>
                <DialogTitle>{modal.debt ? 'Editar financiamento' : 'Novo financiamento'}</DialogTitle>
                <DialogDescription>Os dados estão no contrato ou no app do banco.</DialogDescription>
              </DialogHeader>
              <DebtForm initial={modal.debt} onDone={() => setModal(null)} />
            </>
          )}
          {modal?.type === 'extra' && (
            <>
              <DialogHeader>
                <DialogTitle>Amortizar {modal.debt.name}</DialogTitle>
                <DialogDescription>O prazo se mantém e as próximas parcelas ficam menores.</DialogDescription>
              </DialogHeader>
              <ExtraForm debt={modal.debt} onDone={() => setModal(null)} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
