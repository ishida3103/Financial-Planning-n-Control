import type { z } from 'zod'
import { NotFoundError, type CreateManyOptions, type Repository, type RowBase } from '../contracts'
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

type Managed = 'id' | 'created_at' | 'updated_at' | 'owner_id'
export type InputOf<S extends z.ZodType> = Omit<z.input<S>, Managed>

export function createLocalRepository<S extends z.ZodType<RowBase>>(opts: Options<S>): Repository<z.infer<S>, InputOf<S>> {
  type T = z.infer<S>
  type I = InputOf<S>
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
    async create(input: I) {
      const [row] = await this.createMany([input])
      return row
    },
    async createMany(inputs: readonly I[], createOpts?: CreateManyOptions) {
      const owner = currentOwner()
      const stamp = now()
      const all = readAll()
      const cols = createOpts?.ignoreConflictsOn ?? []
      // Same rule as a Postgres unique key: a key with any null never conflicts.
      const keyOf = (r: object) => {
        const values = cols.map((c) => (r as Record<string, unknown>)[c])
        return values.some((v) => v === null || v === undefined) ? null : JSON.stringify(values)
      }
      const taken = new Set(cols.length ? all.map(keyOf).filter((k): k is string => k !== null) : [])
      const fresh = cols.length
        ? inputs.filter((input) => {
            const key = keyOf(input as object)
            if (key === null) return true
            if (taken.has(key)) return false
            taken.add(key)
            return true
          })
        : inputs
      const rows = fresh.map(
        (input) =>
          schema.parse({
            ...(input as object),
            id: createOpts?.keepIds && (input as { id?: string }).id ? String((input as { id?: string }).id) : newId(),
            ...(owner ? { owner_id: owner } : {}),
            created_at: stamp,
            updated_at: stamp,
          }) as T,
      )
      if (rows.length) store.write(collection, [...all, ...rows])
      return rows
    },
    async removeMany(ids: readonly string[]) {
      const owner = currentOwner()
      const drop = new Set(ids)
      store.write(
        collection,
        readAll().filter((r) => !(drop.has(r.id) && (!owner || (r as { owner_id?: string }).owner_id === owner))),
      )
    },
    async listAllProfiles() {
      return readAll()
    },
    async update(id, patch: Partial<I>) {
      const rows = readAll()
      const index = findOwnIndex(rows, id)
      const current = rows[index]
      const next = schema.parse({
        ...current,
        ...(patch as object),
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
