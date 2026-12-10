import { addDays, addMonths, format, getDaysInMonth, isValid, parseISO } from 'date-fns'

/** Calendar helpers on ISO strings (dates are local, no time zone math: a lançamento has a day, not an instant). */
export const toMonth = (isoDate: string) => isoDate.slice(0, 7)
export const monthStart = (month: string) => `${month}-01`
export const shiftMonth = (month: string, delta: number) => format(addMonths(parseISO(`${month}-01`), delta), 'yyyy-MM')
export const todayIso = () => format(new Date(), 'yyyy-MM-dd')
export const currentMonth = () => todayIso().slice(0, 7)

/** Day `day` of `month`, clamped to the month length (31 → 28 in February). */
export function dayOfMonth(month: string, day: number): string {
  const max = getDaysInMonth(parseISO(`${month}-01`))
  return `${month}-${String(Math.min(day, max)).padStart(2, '0')}`
}

/** Months from `from` to `to`, inclusive. */
export function monthsBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let m = from; m <= to; m = shiftMonth(m, 1)) out.push(m)
  return out
}

/** The day after an ISO date ('2027-11-30' → '2027-12-01'). Empty or not 'YYYY-MM-DD' → ''. */
export function nextDay(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return ''
  const d = parseISO(isoDate)
  return isValid(d) ? format(addDays(d, 1), 'yyyy-MM-dd') : ''
}
