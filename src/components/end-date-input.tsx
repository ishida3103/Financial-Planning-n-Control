import type * as React from 'react'
import { Input } from '@/components/ui/input'
import { nextDay } from '@/domain/dates'

/** Keys that open the native picker or step the date from the keyboard. */
const OPEN_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Enter', ' '])

type Props = Omit<React.ComponentProps<'input'>, 'type' | 'value' | 'onChange'> & {
  /** The paired start date ('YYYY-MM-DD' or ''). */
  start: string
  value: string
  onValueChange: (value: string) => void
}

/**
 * End date of a start/end pair. The native picker opens on the field's value or, when empty, on today.
 * So when the field is empty and a start date exists, the first click (or picker key) fills it with the day after
 * the start: the calendar opens there instead of on today. Tabbing through does not fill it (optional ends stay empty).
 */
export function EndDateInput({ start, value, onValueChange, onPointerDown, onKeyDown, ...props }: Props) {
  const prefill = () => {
    if (value) return
    const next = nextDay(start)
    if (next) onValueChange(next)
  }
  return (
    <Input
      {...props}
      type="date"
      min={start || undefined}
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      onPointerDown={(e) => {
        prefill()
        onPointerDown?.(e)
      }}
      onKeyDown={(e) => {
        if (OPEN_KEYS.has(e.key) || (e.altKey && e.key === 'ArrowDown')) prefill()
        onKeyDown?.(e)
      }}
    />
  )
}
