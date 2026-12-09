import type { Settings } from './schemas'

export type IndexKey = 'selic' | 'cdi' | 'ipca'

/**
 * Banco Central SGS series used as annual assumptions (RF-28):
 * 432 = meta Selic (% a.a.), 4389 = CDI anualizado base 252 (% a.a.), 13522 = IPCA acumulado em 12 meses (%).
 */
export const BCB_SERIES: Record<IndexKey, number> = { selic: 432, cdi: 4389, ipca: 13522 }

export const INDEX_FIELD = { selic: 'selic_annual_ppm', cdi: 'cdi_annual_ppm', ipca: 'ipca_annual_ppm' } as const satisfies Record<IndexKey, keyof Settings>

export interface IndexReading {
  /** Annual rate in ppm (13,65% → 136_500). */
  ppm: number
  /** Reference date of the value, ISO. */
  date: string
}

/** Last point of an SGS JSON answer (`[{"data":"08/12/2026","valor":"13.65"}]`), or null when it is not one. */
export function parseSgs(body: unknown): IndexReading | null {
  if (!Array.isArray(body) || body.length === 0) return null
  const last = body[body.length - 1] as { data?: unknown; valor?: unknown }
  const value = Number(last.valor)
  const m = typeof last.data === 'string' ? /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(last.data) : null
  if (!m || !Number.isFinite(value) || value < 0 || value > 1_000) return null
  return { ppm: Math.round(value * 10_000), date: `${m[3]}-${m[2]}-${m[1]}` }
}

/** Settings patch for the readings that arrived; indexes that failed keep their previous value. */
export function bcbPatch(
  current: Pick<Settings, 'indexes_ref'>,
  readings: Partial<Record<IndexKey, IndexReading>>,
  today: string,
): Partial<Settings> {
  const patch: Partial<Settings> = { indexes_source: 'bcb', indexes_fetched_on: today }
  const ref = { selic: null, cdi: null, ipca: null, ...(current.indexes_ref ?? {}) }
  for (const key of Object.keys(readings) as IndexKey[]) {
    const r = readings[key]
    if (!r) continue
    patch[INDEX_FIELD[key]] = r.ppm
    ref[key] = r.date
  }
  patch.indexes_ref = ref
  return patch
}

/** Indexes follow the Banco Central once the user chose it; refreshed at most once a day. */
export const indexesStale = (s: Pick<Settings, 'indexes_source' | 'indexes_fetched_on'>, today: string) =>
  s.indexes_source === 'bcb' && s.indexes_fetched_on !== today
