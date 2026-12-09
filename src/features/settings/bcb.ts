import { BCB_SERIES, parseSgs, type IndexKey, type IndexReading } from '@/domain/indexes'

const TIMEOUT_MS = 15_000

/**
 * Latest Selic, CDI and IPCA from the Banco Central's public SGS API (no key, CORS open). Nothing about the
 * user is sent. Each series is independent: the ones that fail or answer garbage come back in `failed`.
 */
export async function fetchBcbIndexes(): Promise<{ readings: Partial<Record<IndexKey, IndexReading>>; failed: IndexKey[] }> {
  const keys = Object.keys(BCB_SERIES) as IndexKey[]
  const results = await Promise.all(
    keys.map(async (key) => {
      try {
        const res = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${BCB_SERIES[key]}/dados/ultimos/1?formato=json`, {
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        return res.ok ? parseSgs(await res.json()) : null
      } catch {
        return null
      }
    }),
  )
  const readings: Partial<Record<IndexKey, IndexReading>> = {}
  const failed: IndexKey[] = []
  keys.forEach((key, i) => {
    const r = results[i]
    if (r) readings[key] = r
    else failed.push(key)
  })
  return { readings, failed }
}
