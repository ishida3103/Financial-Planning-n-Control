import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { repositories } from '@/data'
import { bcbPatch, indexesStale } from '@/domain/indexes'
import { useFinance } from '@/features/finance/useFinance'
import { fetchBcbIndexes } from './bcb'

/**
 * Keeps Selic, CDI and IPCA current once the user chose the Banco Central as their source: at most one
 * fetch a day, silent. A failure keeps the last values and is not retried until the app opens again.
 */
export function useIndexesSync() {
  const f = useFinance()
  const client = useQueryClient()
  const tried = useRef(false)

  useEffect(() => {
    if (!f.ready || !f.settingsRow || tried.current || !indexesStale(f.settings, f.today)) return
    tried.current = true
    const row = f.settingsRow
    fetchBcbIndexes()
      .then(async ({ readings }) => {
        if (!Object.keys(readings).length) return
        await repositories.settings.update(row.id, bcbPatch(row, readings, f.today))
        await client.invalidateQueries({ queryKey: ['settings'] })
      })
      .catch(() => {})
  }, [f.ready, f.settingsRow, f.settings, f.today, client])
}
