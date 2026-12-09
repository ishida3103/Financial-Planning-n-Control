import { TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { store } from '@/data'

/** RNF: warn before the browser quota (≈5 MB) is reached, and point to the backup. */
export function StorageWarning() {
  const [ratio, setRatio] = useState(() => store.usage().ratio)
  useEffect(() => {
    const refresh = () => setRatio(store.usage().ratio)
    window.addEventListener('fpc:changed', refresh)
    return () => window.removeEventListener('fpc:changed', refresh)
  }, [])
  if (ratio < 0.8) return null
  return (
    <div role="status" className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-8 py-2 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
      <TriangleAlert className="size-4" aria-hidden />
      O armazenamento do navegador está {Math.round(ratio * 100)}% cheio.{' '}
      <Link to="/configuracoes#backup" className="font-semibold underline">
        Faça um backup
      </Link>
    </div>
  )
}
