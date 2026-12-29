/**
 * Storage-agnostic contracts (ADR-02). Features depend on these only;
 * the localStorage adapter today and the Supabase adapter in v1 implement them.
 */
export interface RowBase {
  id: string
  created_at: string
  updated_at: string
}

type Managed = 'id' | 'created_at' | 'updated_at' | 'owner_id'
export type CreateInput<T> = Omit<T, Managed>
export type UpdateInput<T> = Partial<CreateInput<T>>

export interface CreateManyOptions {
  keepIds?: boolean
  ignoreConflictsOn?: readonly string[]
}

/** `I` is the create payload: the schema input type, where defaulted fields are optional. */
export interface Repository<T extends RowBase, I = CreateInput<T>> {
  list(): Promise<T[]>
  get(id: string): Promise<T | undefined>
  create(input: I): Promise<T>
  /**
   * `keepIds`: use the `id` present in each input instead of generating one. Only for moving existing data
   * (backup import, local → cloud migration), so references between rows keep working.
   * `ignoreConflictsOn`: columns of a unique key; an input whose values already exist (in the store or earlier
   * in the same call) is skipped instead of failing. Only the rows actually created come back.
   */
  createMany(inputs: readonly I[], opts?: CreateManyOptions): Promise<T[]>
  update(id: string, patch: Partial<I>): Promise<T>
  remove(id: string): Promise<void>
  removeMany(ids: readonly string[]): Promise<void>
  /** Unscoped read across all profiles: only for group views (in v1, RLS decides what comes back). */
  listAllProfiles(): Promise<T[]>
}

export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`Registro não encontrado em ${entity} (${id}).`)
    this.name = 'NotFoundError'
  }
}
