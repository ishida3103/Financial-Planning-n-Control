/**
 * The only module allowed to touch localStorage (System-Design §8.3).
 * Collections live under `fpc:v1:<collection>` as JSON arrays; `fpc:meta` holds the schema version.
 */
export const KEY_PREFIX = 'fpc:v1:'
export const META_KEY = 'fpc:meta'
export const SCHEMA_VERSION = 1
/** Browsers usually give ~5 MB per origin; used for the 70% warning (RNF-04). */
export const ESTIMATED_QUOTA_BYTES = 5 * 1024 * 1024

export class CorruptCollectionError extends Error {
  readonly collection: string
  constructor(collection: string, detail: string) {
    super(`Os dados de "${collection}" estão danificados (${detail}). Nada foi apagado; restaure um backup.`)
    this.name = 'CorruptCollectionError'
    this.collection = collection
  }
}

export class StorageFullError extends Error {
  constructor() {
    super('O armazenamento do navegador está cheio. Exporte um backup e remova dados antigos.')
    this.name = 'StorageFullError'
  }
}

export interface StoreMeta {
  schemaVersion: number
  lastBackupAt: string | null
}

export interface LocalStore {
  read(collection: string): unknown[]
  write(collection: string, rows: readonly unknown[]): void
  meta(): StoreMeta
  setMeta(patch: Partial<StoreMeta>): void
  collections(): string[]
  removeCollection(collection: string): void
  usage(): { bytes: number; ratio: number }
}

export function createLocalStore(storage: Storage): LocalStore {
  const key = (collection: string) => `${KEY_PREFIX}${collection}`

  function meta(): StoreMeta {
    const raw = storage.getItem(META_KEY)
    const fallback: StoreMeta = { schemaVersion: SCHEMA_VERSION, lastBackupAt: null }
    if (!raw) {
      storage.setItem(META_KEY, JSON.stringify(fallback))
      return fallback
    }
    try {
      return { ...fallback, ...(JSON.parse(raw) as Partial<StoreMeta>) }
    } catch {
      return fallback
    }
  }

  return {
    read(collection) {
      const raw = storage.getItem(key(collection))
      if (raw === null) return []
      let parsed: unknown
      try {
        parsed = JSON.parse(raw)
      } catch {
        throw new CorruptCollectionError(collection, 'JSON inválido')
      }
      if (!Array.isArray(parsed)) throw new CorruptCollectionError(collection, 'não é uma lista')
      return parsed
    },
    write(collection, rows) {
      try {
        storage.setItem(key(collection), JSON.stringify(rows))
      } catch (error) {
        if (error instanceof DOMException && /quota/i.test(error.name)) throw new StorageFullError()
        throw error
      }
      // Lets other tabs and listeners refresh (System-Design §14, concorrência).
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('fpc:changed', { detail: { collection } }))
      }
    },
    meta,
    setMeta(patch) {
      storage.setItem(META_KEY, JSON.stringify({ ...meta(), ...patch }))
    },
    collections() {
      const names: string[] = []
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i)
        if (k?.startsWith(KEY_PREFIX)) names.push(k.slice(KEY_PREFIX.length))
      }
      return names.sort()
    },
    removeCollection(collection) {
      storage.removeItem(key(collection))
    },
    usage() {
      let bytes = 0
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i)
        if (k?.startsWith('fpc:')) bytes += (k.length + (storage.getItem(k)?.length ?? 0)) * 2
      }
      return { bytes, ratio: bytes / ESTIMATED_QUOTA_BYTES }
    },
  }
}
