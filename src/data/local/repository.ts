import type { z } from 'zod'
import { NotFoundError, type CreateInput, type Repository, type RowBase, type UpdateInput } from '../contracts'
import { CorruptCollectionError, type LocalStore } from './storage'

interface Options<S extends z.ZodType<RowBase>> {
  store: LocalStore
  collection: string
  schema: S
  /**
   * Active profile id for owned collections (rows carry `owner_id`), or null for
   * shared collections like `profiles`. Mirrors the RLS policy of v1.
   */
  scope: (() => string | null) | null
  now?: () => string
  newId?: () => string
}

export function createLocalRepository<S extends z.ZodType<RowBase>>(opts: Options<S>): Repository<z.infer<S>> {
  type T = z.infer<S>
  const { store, collection, schema, scope } = opts
  const now = opts.now ?? (() => new Date().toISOString())
  const newId = opts.newId ?? (() => crypto.randomUUID())

  function readAll(): T[] {
    const rows = store.read(collection)
    return rows.map((row, index) => {
      const parsed = schema.safeParse(row)
      if (!parsed.success) throw new CorruptCollectionError(collection, `registro ${index + 1} fora do formato`)
      return parsed.data as T
    })
  }

  function currentOwner(): string | null {
    if (!scope) return null
    const owner = scope()
    if (!owner) throw new Error('Escolha um perfil antes de continuar.')
    return owner
  }

  function visible(rows: T[]): T[] {
    const owner = currentOwner()
    return owner ? rows.filter((r) => (r as { owner_id?: string }).owner_id === owner) : rows
  }

  function findOwnIndex(rows: T[], id: string): number {
    const owner = currentOwner()
    const index = rows.findIndex(
      (r) => r.id === id && (!owner || (r as { owner_id?: string }).owner_id === owner),
    )
    if (index < 0) throw new NotFoundError(collection, id)
    return index
  }

  return {
    async list() {
      return visible(readAll())
    },
    async get(id) {
      return visible(readAll()).find((r) => r.id === id)
    },
    async create(input: CreateInput<T>) {
      const owner = currentOwner()
      const stamp = now()
      const row = schema.parse({
        ...input,
        id: newId(),
        ...(owner ? { owner_id: owner } : {}),
        created_at: stamp,
        updated_at: stamp,
      }) as T
      store.write(collection, [...readAll(), row])
      return row
    },
    async update(id, patch: UpdateInput<T>) {
      const rows = readAll()
      const index = findOwnIndex(rows, id)
      const current = rows[index]
      const next = schema.parse({
        ...current,
        ...patch,
        id: current.id,
        created_at: current.created_at,
        updated_at: now(),
        ...('owner_id' in (current as object) ? { owner_id: (current as { owner_id: string }).owner_id } : {}),
      }) as T
      rows[index] = next
      store.write(collection, rows)
      return next
    },
    async remove(id) {
      const rows = readAll()
      const index = findOwnIndex(rows, id)
      rows.splice(index, 1)
      store.write(collection, rows)
    },
  }
}
