import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useUi } from '@/app/ui-state'
import { Button } from '@/components/ui/button'
import { formatMoney, money } from '@/domain/money'
import { monthLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { OVERSPEND_HATCH } from '@/components/chart-tokens'

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:ml-auto">{actions}</div>}
    </header>
  )
}

export function Panel({
  title,
  action,
  children,
  className,
  padded = true,
}: {
  title?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
  padded?: boolean
}) {
  return (
    <section className={cn('rounded-xl border bg-card', padded && 'p-5', className)}>
      {(title || action) && (
        <div className={cn('flex items-center justify-between gap-3', padded ? 'mb-4' : 'border-b px-5 py-4')}>
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed bg-card p-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <div className="max-w-prose text-sm text-muted-foreground">{children}</div>}
      {action}
    </div>
  )
}

export function MonthStepper() {
  const month = useUi((s) => s.month)
  const shift = useUi((s) => s.shiftMonth)
  return (
    <div className="flex items-center rounded-lg border bg-background">
      <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => shift(-1)}>
        <ChevronLeft />
      </Button>
      <span className="min-w-32 text-center text-sm font-medium" aria-live="polite">
        {monthLabel(month)}
      </span>
      <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => shift(1)}>
        <ChevronRight />
      </Button>
    </div>
  )
}

/** Money in text ink; sign and color only for direction (income green, expense default). */
export function Amount({
  minor,
  currency = 'BRL',
  signed,
  className,
}: {
  minor: number
  currency?: string
  signed?: 'income' | 'expense' | 'neutral'
  className?: string
}) {
  const text = formatMoney(money(Math.abs(minor), currency))
  if (minor === 0) signed = undefined
  const sign = signed === 'income' ? '+' : signed === 'expense' ? '−' : minor < 0 ? '−' : ''
  return (
    <span className={cn('tabular whitespace-nowrap', signed === 'income' && 'text-positive', minor < 0 && !signed && 'text-negative', className)}>
      {sign}
      {text}
    </span>
  )
}

export function Stat({ label, children, foot, className }: { label: string; children: ReactNode; foot?: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-xl border bg-card p-4 sm:p-5', className)}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="tabular mt-1.5 text-xl font-semibold tracking-tight">{children}</p>
      {foot && <p className="mt-1 text-sm text-muted-foreground">{foot}</p>}
    </div>
  )
}

export function ProgressBar({ value, max, over, color }: { value: number; max: number; over?: boolean; color?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
      <span
        className="block h-full rounded-full"
        style={{
          width: `${pct}%`,
          background: over ? OVERSPEND_HATCH : (color ?? 'var(--primary)'),
        }}
      />
    </span>
  )
}

/** Segmented control (radio group semantics). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex w-fit flex-wrap rounded-lg border bg-background p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground',
            value === o.value && 'bg-brand-soft text-primary hover:text-primary',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
