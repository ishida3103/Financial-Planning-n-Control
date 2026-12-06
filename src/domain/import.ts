import { parse, format, isValid } from 'date-fns'
import type { ImportProfile } from './schemas'

/** A statement line before it becomes a lançamento. Amount is signed: negative = money out. */
export interface ImportedLine {
  external_id: string
  date: string
  description: string
  amount_minor: number
}

/** OFX (SGML or XML) → lines (RF-56). Banks: STMTTRN with DTPOSTED, TRNAMT, MEMO/NAME, FITID. */
export function parseOfx(text: string): ImportedLine[] {
  const lines: ImportedLine[] = []
  const blocks = text.split(/<STMTTRN>/i).slice(1)
  const tag = (block: string, name: string) => {
    const m = new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(block)
    return m ? m[1].trim() : ''
  }
  for (const block of blocks) {
    const body = block.split(/<\/STMTTRN>/i)[0]
    const rawDate = tag(body, 'DTPOSTED')
    const amount = tag(body, 'TRNAMT').replace(',', '.')
    if (!/^\d{8}/.test(rawDate) || !amount) continue
    const date = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
    const minor = Math.round(Number(amount) * 100)
    if (!Number.isFinite(minor) || minor === 0) continue
    const description = tag(body, 'MEMO') || tag(body, 'NAME') || 'Sem descrição'
    lines.push({ external_id: tag(body, 'FITID') || `${date}|${minor}|${description}`, date, description, amount_minor: minor })
  }
  return lines
}

/** CSV → header + rows. Detects ; , or tab, honours quotes, strips a BOM. */
export function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const clean = text.replace(/^﻿/, '')
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? ''
  const delimiter = [';', '\t', ','].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0]
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === delimiter) {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++
      row.push(cell.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  row.push(cell.trim())
  if (row.some((c) => c !== '')) rows.push(row)
  const [headers = [], ...rest] = rows
  return { headers, rows: rest }
}

/** "1.234,56", "-1234.56", "R$ -12,30", "(12,30)" → minor units. */
export function parseLooseAmount(text: string): number | null {
  let t = text.replace(/[R$\s]/g, '').replace(/[A-Za-z]/g, '')
  let negative = false
  if (/^\(.*\)$/.test(t)) {
    negative = true
    t = t.slice(1, -1)
  }
  if (t.startsWith('-')) {
    negative = !negative
    t = t.slice(1)
  }
  if (!t) return null
  const lastComma = t.lastIndexOf(',')
  const lastDot = t.lastIndexOf('.')
  const decimalSep = lastComma > lastDot ? ',' : lastDot > -1 && t.length - lastDot <= 3 ? '.' : null
  const normalized = decimalSep ? t.replace(new RegExp(`\\${decimalSep === ',' ? '.' : ','}`, 'g'), '').replace(decimalSep, '.') : t.replace(/[.,]/g, '')
  const value = Number(normalized)
  if (!Number.isFinite(value)) return null
  return Math.round(value * 100) * (negative ? -1 : 1)
}

export function parseLooseDate(text: string, fmt: ImportProfile['date_format']): string | null {
  const d = parse(text.trim().slice(0, fmt.length + 2).trim(), fmt, new Date(2000, 0, 1))
  return isValid(d) ? format(d, 'yyyy-MM-dd') : null
}

/** Applies a saved column mapping (RF-56) to CSV/Excel rows. Returns lines and the row numbers that failed. */
export function mapRows(
  headers: readonly string[],
  rows: readonly string[][],
  profile: Pick<ImportProfile, 'date_column' | 'description_column' | 'amount_column' | 'date_format' | 'invert_sign'>,
): { lines: ImportedLine[]; errors: number[] } {
  const di = headers.indexOf(profile.date_column)
  const de = headers.indexOf(profile.description_column)
  const am = headers.indexOf(profile.amount_column)
  const lines: ImportedLine[] = []
  const errors: number[] = []
  rows.forEach((r, i) => {
    const date = parseLooseDate(r[di] ?? '', profile.date_format)
    const amount = parseLooseAmount(r[am] ?? '')
    if (!date || amount === null || amount === 0) return errors.push(i + 2)
    const description = (r[de] ?? '').trim() || 'Sem descrição'
    const signed = profile.invert_sign ? -amount : amount
    lines.push({ external_id: `${date}|${signed}|${description}|${i}`, date, description, amount_minor: signed })
  })
  return { lines, errors }
}

/** Guesses the mapping from common Brazilian bank headers. */
export function guessMapping(headers: readonly string[]) {
  const find = (...needles: string[]) => headers.find((h) => needles.some((n) => h.toLowerCase().includes(n))) ?? ''
  return {
    date_column: find('data', 'date'),
    description_column: find('descri', 'históric', 'histor', 'lançamento', 'estabelecimento', 'memo', 'title'),
    amount_column: find('valor', 'amount', 'quantia'),
  }
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\d+/g, ' ')
    .replace(/[^a-z ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['compra', 'pagamento', 'pix', 'debito', 'credito', 'cartao', 'transf', 'parc'].includes(w))

/** Category suggestion (RF-57): the category most used by past lançamentos sharing the most words. */
export function suggestCategory(description: string, history: readonly { description: string; category_id: string | null }[]): string | null {
  const words = new Set(normalize(description))
  if (!words.size) return null
  const score = new Map<string, number>()
  for (const h of history) {
    if (!h.category_id) continue
    const overlap = normalize(h.description).filter((w) => words.has(w)).length
    if (overlap) score.set(h.category_id, (score.get(h.category_id) ?? 0) + overlap)
  }
  let best: string | null = null
  let bestScore = 0
  for (const [id, s] of score) if (s > bestScore) [best, bestScore] = [id, s]
  return best
}

/** Possible duplicate (RF-57): same amount and direction within ±1 day, or the same external id. */
export function isPossibleDuplicate(
  line: ImportedLine,
  existing: readonly { date: string; amount_minor: number; kind: string; import_id: string | null }[],
): boolean {
  const kind = line.amount_minor < 0 ? 'expense' : 'income'
  const amount = Math.abs(line.amount_minor)
  const day = Date.parse(line.date)
  return existing.some(
    (t) =>
      (t.import_id !== null && t.import_id === line.external_id) ||
      (t.kind === kind && t.amount_minor === amount && Math.abs(Date.parse(t.date) - day) <= 86_400_000),
  )
}
