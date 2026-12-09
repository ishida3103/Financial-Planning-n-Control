import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { formatMoney, money } from '@/domain/money'

export const brl = (minor: number) => formatMoney(money(minor, 'BRL'))

/** Compact BRL for chart axes: "R$ 184 mil". */
export function brlCompact(minor: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(minor / 100)
}

export const monthLabel = (isoMonth: string) => {
  const label = format(parseISO(`${isoMonth}-01`), "MMMM 'de' yyyy", { locale: ptBR })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** "jan/27" */
export const monthShort = (isoMonth: string) => format(parseISO(`${isoMonth}-01`), 'MMM/yy', { locale: ptBR })

export const shortDate =(iso: string) => format(parseISO(iso), 'dd/MM', { locale: ptBR })

export const todayIso = () => format(new Date(), 'yyyy-MM-dd')
