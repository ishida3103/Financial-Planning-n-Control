import type { SupabaseClient } from '@supabase/supabase-js'
import type { z } from 'zod'
import { NotFoundError, type CreateManyOptions, type Repository, type RowBase } from '../contracts'
import type { InputOf } from '../local/repository'

interface Options<S extends z.ZodType<RowBase>> {
  client: () => SupabaseClient
  table: string
  schema: S
  /**
   * Owner id for owned tables (rows carry `owner_id`), or null for tables whose visibility is decided only by RLS
   * (`profiles`, `group_members`). The filter is a convenience — the database enforces the same rule (RLS).
   */
  scope: (() => string | null) | null
  now?: () => string
  newId?: () => string
}

const PAGE = 1000
const CHUNK = 200

/** Postgres/PostgREST errors in words the user can act on; the original stays in `cause`. */
export class DataError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause })
    this.name = 'DataError'
  }
}

export function toDataError(error: { code?: string; message?: string } | null | undefined): DataError {
  const code = error?.code ?? ''
  if (code === '42501' || /row-level security|permission denied/i.test(error?.message ?? ''))
    return new DataError('Sem permissão para esta operação. Entre de novo e confirme o código do autenticador.', error)
  if (code === '23514' || code === '23502') return new DataError('Algum valor está fora do permitido. Confira o formulário.', error)
  if (code === '23505') return new DataError('Este registro já existe.', error)
  if (code === '23503') return new DataError('Este registro depende de outro que não existe mais.', error)
  if (code === 'PGRST301' || /JWT/i.test(error?.message ?? '')) return new DataError('Sua sessão expirou. Entre de novo.', error)
  if (/fetch|network/i.test(error?.message ?? '')) return new DataError('Sem conexão com o servidor. Tente de novo.', error)
  return new DataError('Não foi possível concluir a operação. Tente de novo.', error)
}

/**
 * Same contract as the localStorage adapter, over a Supabase table. Every row read is validated with the
 * domain schema (a row out of shape is an error, never silently used); every write is validated before it leaves.
 */
export function createSupabaseRepository<S extends z.ZodType<RowBase>>(opts: Options<S>): Repository<z.infer<S>, InputOf<S>> {
  type T = z.infer<S>
  type I = InputOf<S>
  const { table, schema, scope } = opts
  const now = opts.now ?? (() => new Date().toISOString())
  const newId = opts.newId ?? (() => crypto.randomUUID())
  const db = () => opts.client()
  const shape = (schema as unknown as { shape?: Record<string, z.ZodType> }).shape ?? {}

  function owner(): string | null {
    if (!scope) return null
    const id = scope()
    if (!id) throw new DataError('Entre na sua conta antes de continuar.')
    return id
  }

  /** Postgres returns null for empty optional columns; fields that are optional but not nullable want undefined. */
  function fromRow(row: Record<string, unknown>): T {
    const clean: Record<string, unknown> = { ...row }
    for (const [key, value] of Object.entries(clean)) {
      const field = shape[key]
      if (value === null && field && !field.safeParse(null).success && field.safeParse(undefined).success) delete clean[key]
    }
    const parsed = schema.safeParse(clean)
    if (!parsed.success) throw new DataError(`Um registro de ${table} veio fora do formato esperado.`, parsed.error)
    return parsed.data as T
  }

  /** Columns the server owns are never sent: timestamps come from defaults and the `touch` trigger. */
  function toRow(row: Record<string, unknown>): Record<string, unknown> {
    const { created_at: _c, updated_at: _u, ...rest } = row
    void _c
    void _u
    return rest
  }

  async function selectAll(filterOwner: boolean): Promise<T[]> {
    const own = filterOwner ? owner() : null
    const out: T[] = []
    for (let from = 0; ; from += PAGE) {
      let q = db().from(table).select('*')
      if (own) q = q.eq('owner_id', own)
      const { data, error } = await q.order('id').range(from, from + PAGE - 1)
      if (error) throw toDataError(error)
      out.push(...(data ?? []).map((r) => fromRow(r as Record<string, unknown>)))
      if (!data || data.length < PAGE) return out
    }
  }

  async function get(id: string): Promise<T | undefined> {
    const own = owner()
    let q = db().from(table).select('*').eq('id', id)
    if (own) q = q.eq('owner_id', own)
    const { data, error } = await q.maybeSingle()
    if (error) throw toDataError(error)
    return data ? fromRow(data as Record<string, unknown>) : undefined
  }

  return {
    list: () => selectAll(true),
    get,
    async create(input: I) {
      const [row] = await this.createMany([input])
      return row
    },
    async createMany(inputs: readonly I[], createOpts?: CreateManyOptions) {
      if (!inputs.length) return []
      const own = owner()
      const stamp = now()
      const rows = inputs.map((input) => {
        const given = (input as { id?: string }).id
        const parsed = schema.parse({
          ...(input as object),
          id: createOpts?.keepIds && given ? given : newId(),
          ...(own ? { owner_id: own } : {}),
          created_at: stamp,
          updated_at: stamp,
        }) as Record<string, unknown>
        // Tables like fx_rates keep owner_id only in the database (the domain schema has none).
        return toRow(own ? { ...parsed, owner_id: own } : parsed)
      })
      const conflict = createOpts?.ignoreConflictsOn
      const out: T[] = []
      for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i + CHUNK)
        // INSERT … ON CONFLICT DO NOTHING: the unique key in the database decides, even between two devices at once.
        const write = conflict?.length
          ? db().from(table).upsert(chunk, { onConflict: conflict.join(','), ignoreDuplicates: true })
          : db().from(table).insert(chunk)
        const { data, error } = await write.select('*')
        if (error) throw toDataError(error)
        out.push(...(data ?? []).map((r) => fromRow(r as Record<string, unknown>)))
      }
      return out
    },
    async update(id: string, patch: Partial<I>) {
      const current = await get(id)
      if (!current) throw new NotFoundError(table, id)
      // Validate the merged row, then send only the patched columns (column grants, e.g. group_members.share_bps).
      const merged = schema.parse({ ...current, ...(patch as object), id: current.id, created_at: current.created_at, updated_at: now() }) as Record<string, unknown>
      const changes: Record<string, unknown> = {}
      for (const key of Object.keys(patch as object)) {
        if (key === 'id' || key === 'owner_id' || key === 'created_at' || key === 'updated_at') continue
        changes[key] = merged[key] === undefined ? null : merged[key]
      }
      if (!Object.keys(changes).length) return current
      const own = owner()
      let q = db().from(table).update(changes).eq('id', id)
      if (own) q = q.eq('owner_id', own)
      const { data, error } = await q.select('*').maybeSingle()
      if (error) throw toDataError(error)
      if (!data) throw new NotFoundError(table, id)
      return fromRow(data as Record<string, unknown>)
    },
    async remove(id: string) {
      const own = owner()
      let q = db().from(table).delete().eq('id', id)
      if (own) q = q.eq('owner_id', own)
      const { error } = await q
      if (error) throw toDataError(error)
    },
    async removeMany(ids: readonly string[]) {
      const own = owner()
      for (let i = 0; i < ids.length; i += CHUNK) {
        let q = db().from(table).delete().in('id', ids.slice(i, i + CHUNK))
        if (own) q = q.eq('owner_id', own)
        const { error } = await q
        if (error) throw toDataError(error)
      }
    },
    /** Everything RLS lets this user read: own rows plus what groups share with them. */
    listAllProfiles: () => selectAll(false),
  }
}
