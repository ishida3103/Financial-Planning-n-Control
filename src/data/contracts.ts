/**
 * Storage-agnostic contracts (ADR-02). Features depend on these only;
 * the localStorage adapter today and the Supabase adapter in v1 implement them.
 */
export interface RowBase {
  id: string
  created_at: string
  updated_at: string
}

export type CreateInput<T> = Omit<T, 'id' | 'created_at' | 'updated_at' | 'owner_id'>
export type UpdateInput<T> = Partial<CreateInput<T>>

export interface Repository<T extends RowBase> {
  list(): Promise<T[]>
  get(id: string): Promise<T | undefined>
  create(input: CreateInput<T>): Promise<T>
  update(id: string, patch: UpdateInput<T>): Promise<T>
  remove(id: string): Promise<void>
}

export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`Registro não encontrado em ${entity} (${id}).`)
    this.name = 'NotFoundError'
  }
}
