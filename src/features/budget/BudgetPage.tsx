import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Copy, CopyPlus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useUi } from '@/app/ui-state'
import { CategoryIcon } from '@/components/category-icon'
import { Amount, EmptyState, MonthStepper, PageHeader, ProgressBar, Stat } from '@/components/page'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { copyTargets, planBudgetCopy, type CopySpan } from '@/domain/budget-copy'
import { shiftMonth, toMonth } from '@/domain/dates'
import { money, parseAmount, toInputString } from '@/domain/money'
import { budgetsOf, flowByCategory } from '@/domain/plan'
import { usePlan } from '@/features/finance/usePlan'
import { monthLabel, monthShort } from '@/lib/format'
import { cn } from '@/lib/utils'

function PlannedInput({ value, label, onSave }: { value: number; label: string; onSave: (minor: number) => Promise<void> }) {
  const [text, setText] = useState(value ? toInputString(money(value, 'BRL')) : '')
  const [invalid, setInvalid] = useState(false)
  async function commit() {
    const parsed = text.trim() ? parseAmount(text, 'BRL') : { amountMinor: 0 }
    if (!parsed || parsed.amountMinor < 0) return setInvalid(true)
    setInvalid(false)
    if (parsed.amountMinor !== value) await onSave(parsed.amountMinor)
  }
  return (
    <Input
      aria-label={label}
      aria-invalid={invalid || undefined}
      inputMode="decimal"
      placeholder="0,00"
      className="tabular h-8 w-28 text-right"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}

const COPY_OPTIONS: { span: CopySpan; label: string }[] = [
  { span: 'next', label: 'Próximo mês' },
  { span: 'next3', label: 'Próximos 3 meses' },
  { span: 'next6', label: 'Próximos 6 meses' },
  { span: 'year', label: 'O ano atual' },
]

/** "jan/27" or "jan/27 a jun/27": the months a copy reaches. */
const rangeLabel = (months: string[]) => (months.length === 1 ? monthShort(months[0]) : `${monthShort(months[0])} a ${monthShort(months[months.length - 1])}`)

/** Monthly budget by category (RF-31) with planned × real (RF-15). */
export function BudgetPage() {
  const { f, data, budgets, ready } = usePlan()
  const month = useUi((s) => s.month)
  const client = useQueryClient()
  const past = month < toMonth(f.today)
  const planned = budgetsOf(budgets, month)
  const flow = flowByCategory(data, month)
  const roots = f.categories.filter((c) => c.kind === 'expense' && !c.parent_id)
  const prev = shiftMonth(month, -1)
  const prevBudgets = budgets.filter((b) => b.month === prev)

  const rows = roots
    .map((c) => {
      const p = planned.get(c.id) ?? 0
      const fl = flow.get(c.id) ?? { done: 0, planned: 0 }
      return { c, planned: p, done: fl.done, upcoming: fl.planned, left: p - fl.done - fl.planned }
    })
    .sort((a, b) => b.planned - a.planned || b.done - a.done)
  const uncategorized = flow.get(null)
  const total = rows.reduce(
    (s, r) => ({ planned: s.planned + r.planned, done: s.done + r.done, upcoming: s.upcoming + r.upcoming }),
    { planned: 0, done: uncategorized?.done ?? 0, upcoming: uncategorized?.planned ?? 0 },
  )
  const within = rows.filter((r) => r.planned > 0 && r.done <= r.planned).length
  const withBudget = rows.filter((r) => r.planned > 0).length

  async function save(categoryId: string, minor: number) {
    const existing = budgets.find((b) => b.month === month && b.category_id === categoryId)
    if (existing && minor === 0) await repositories.budgets.remove(existing.id)
    else if (existing) await repositories.budgets.update(existing.id, { planned_minor: minor })
    else if (minor > 0) await repositories.budgets.create({ month, category_id: categoryId, planned_minor: minor })
    await client.invalidateQueries({ queryKey: ['budgets'] })
  }

  async function copyPrevious() {
    const current = budgets.filter((b) => b.month === month)
    await repositories.budgets.removeMany(current.map((b) => b.id))
    await repositories.budgets.createMany(prevBudgets.map((b) => ({ month, category_id: b.category_id, planned_minor: b.planned_minor })))
    await client.invalidateQueries({ queryKey: ['budgets'] })
    toast.success(`Orçamento de ${monthLabel(prev).toLowerCase()} copiado.`)
  }

  const sourceBudgets = budgets.filter((b) => b.month === month && b.planned_minor > 0)
  const [copying, setCopying] = useState(false)

  async function copyTo(span: CopySpan) {
    const targets = copyTargets(month, span)
    if (!targets.length || !sourceBudgets.length) return
    setCopying(true)
    try {
      const plan = planBudgetCopy(budgets, month, targets)
      await repositories.budgets.removeMany(plan.remove)
      await repositories.budgets.createMany(plan.create)
      await client.invalidateQueries({ queryKey: ['budgets'] })
      const source = monthLabel(month).split(' ')[0].toLowerCase()
      toast.success(
        targets.length === 1
          ? `Orçamento de ${source} copiado para ${monthLabel(targets[0]).toLowerCase()}.`
          : `Orçamento de ${source} copiado para ${targets.length} meses (${rangeLabel(targets)}).`,
      )
    } catch {
      toast.error('Não foi possível copiar o orçamento. Tente de novo.')
    } finally {
      setCopying(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Orçamento"
        description="Quanto você planeja gastar em cada categoria. Subcategorias somam na categoria-mãe; compras no cartão contam no mês da fatura."
        actions={
          <>
            {prevBudgets.length > 0 && (
              <Button variant="outline" onClick={copyPrevious}>
                <Copy aria-hidden /> Copiar de {monthLabel(prev).split(' ')[0].toLowerCase()}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="outline" />}
                disabled={sourceBudgets.length === 0 || copying}
                title={sourceBudgets.length === 0 ? 'Planeje ao menos uma categoria neste mês para copiar' : undefined}
              >
                <CopyPlus aria-hidden /> Copiar valores para... <ChevronDown aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Substitui o orçamento dos meses escolhidos</DropdownMenuLabel>
                  {COPY_OPTIONS.map((o) => {
                    const targets = copyTargets(month, o.span)
                    return (
                      <DropdownMenuItem key={o.span} disabled={targets.length === 0} onClick={() => copyTo(o.span)}>
                        <span className="flex-1">{o.label}</span>
                        <span className="tabular text-xs text-muted-foreground">{targets.length ? rangeLabel(targets) : 'sem meses restantes'}</span>
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />
      <MonthStepper />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Planejado">
          <Amount minor={total.planned} />
        </Stat>
        <Stat label="Gasto realizado">
          <Amount minor={total.done} />
        </Stat>
        <Stat label={past ? 'Previsto não realizado' : 'Ainda previsto'}>
          <Amount minor={total.upcoming} />
        </Stat>
        <Stat label="Sobra do planejado" foot={withBudget > 0 ? `${within} de ${withBudget} categorias dentro do planejado` : undefined}>
          <Amount minor={total.planned - total.done - total.upcoming} />
        </Stat>
      </div>

      {ready && roots.length === 0 ? (
        <EmptyState title="Sem categorias de gasto">Crie categorias de gasto para planejar o mês.</EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <caption className="sr-only">Orçamento de {monthLabel(month)} por categoria</caption>
            <thead className="text-left text-muted-foreground">
              <tr className="border-b">
                <th className="px-5 py-3 font-medium">Categoria</th>
                <th className="px-3 py-3 text-right font-medium">Planejado</th>
                <th className="px-3 py-3 text-right font-medium">Realizado</th>
                <th className="px-3 py-3 text-right font-medium">{past ? 'Não realizado' : 'Previsto'}</th>
                <th className="px-3 py-3 text-right font-medium">Sobra</th>
                <th className="w-[22%] px-5 py-3 font-medium">
                  <span className="sr-only">Progresso</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const over = r.planned > 0 ? r.done + r.upcoming > r.planned : r.done > 0
                return (
                  <tr key={r.c.id} className="border-b last:border-0">
                    <td className="px-5 py-2.5">
                      <span className="flex items-center gap-3">
                        <CategoryIcon icon={r.c.icon} color={r.c.color} />
                        <span className="font-medium">{r.c.name}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <span className="inline-flex justify-end">
                        <PlannedInput key={`${month}-${r.planned}`} value={r.planned} label={`Planejado para ${r.c.name}`} onSave={(v) => save(r.c.id, v)} />
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Amount minor={r.done} />
                    </td>
                    <td className="px-3 py-2.5 text-right text-muted-foreground">
                      <Amount minor={r.upcoming} />
                    </td>
                    <td className={cn('px-3 py-2.5 text-right font-medium', r.planned > 0 && r.left < 0 && 'text-negative')}>
                      {r.planned > 0 ? <Amount minor={r.left} /> : <span className="text-muted-foreground">—</span>}
                    </td>
                    <td className="px-5 py-2.5">
                      {r.planned > 0 ? (
                        <span className="flex items-center gap-2">
                          <span className="flex-1">
                            <ProgressBar value={r.done + r.upcoming} max={r.planned} over={over} />
                          </span>
                          <span className={cn('tabular w-10 text-right text-xs', over ? 'text-negative' : 'text-muted-foreground')}>
                            {Math.round(((r.done + r.upcoming) / r.planned) * 100)}%
                          </span>
                        </span>
                      ) : r.done > 0 ? (
                        <span className="text-xs text-muted-foreground">Sem planejado</span>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
              {uncategorized && (
                <tr className="border-t">
                  <td className="px-5 py-2.5 text-muted-foreground">Sem categoria</td>
                  <td />
                  <td className="px-3 py-2.5 text-right">
                    <Amount minor={uncategorized.done} />
                  </td>
                  <td className="px-3 py-2.5 text-right text-muted-foreground">
                    <Amount minor={uncategorized.planned} />
                  </td>
                  <td colSpan={2} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {!past && total.planned === 0 && prevBudgets.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Comece pelos gastos maiores: moradia, mercado e transporte. O total planejado entra na projeção de saldo do Painel.
        </p>
      )}
    </div>
  )
}
