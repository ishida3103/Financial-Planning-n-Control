import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { repositories, SHARED_ENTITIES, type Repositories } from './index'
import { useSession } from './session'

export type Entity = keyof Repositories
export type RowOf<E extends Entity> = Awaited<ReturnType<Repositories[E]['list']>>[number]
export type InputOf<E extends Entity> = Parameters<Repositories[E]['create']>[0]

/** Query keys include the active profile, so switching profiles never shows stale rows of another one. */
export function collectionKey(entity: Entity, profileId: string | null) {
  return [entity, profileId] as const
}

const byName = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

/**
 * Categories always reach the screens in alphabetical order (pt-BR, ignoring case and accents),
 * so every picker lists a newly created one where the user expects it.
 */
const sortByName = <T,>(rows: T[]) =>
  [...rows].sort((a, b) => byName.compare((a as { name: string }).name, (b as { name: string }).name))

/** Stable reference, so TanStack Query only re-sorts when the rows change. */
function sorted<E extends Entity>(entity: E) {
  return entity === 'categories' ? (sortByName as (rows: RowOf<E>[]) => RowOf<E>[]) : undefined
}

export function useCollection<E extends Entity>(entity: E) {
  const profileId = useSession((s) => s.activeProfileId)
  return useQuery({
    queryKey: collectionKey(entity, profileId),
    queryFn: () => repositories[entity].list() as Promise<RowOf<E>[]>,
    select: sorted(entity),
    enabled: SHARED_ENTITIES.includes(entity) || profileId !== null,
  })
}

/** Rows of every profile (group views only). */
export function useAllProfilesCollection<E extends Entity>(entity: E) {
  return useQuery({
    queryKey: [entity, 'all-profiles'] as const,
    queryFn: () => repositories[entity].listAllProfiles() as Promise<RowOf<E>[]>,
    select: sorted(entity),
  })
}

type AnyRepo = {
  create(input: unknown): Promise<unknown>
  createMany(inputs: readonly unknown[]): Promise<unknown[]>
  update(id: string, patch: unknown): Promise<unknown>
  remove(id: string): Promise<void>
  removeMany(ids: readonly string[]): Promise<void>
}

export function useCollectionMutations<E extends Entity>(entity: E) {
  type Row = RowOf<E>
  type Input = InputOf<E>
  const client = useQueryClient()
  const repo = repositories[entity] as unknown as AnyRepo
  const invalidate = () => client.invalidateQueries({ queryKey: [entity] })
  return {
    create: useMutation({ mutationFn: (input: Input) => repo.create(input) as Promise<Row>, onSuccess: invalidate }),
    createMany: useMutation({
      mutationFn: (inputs: readonly Input[]) => repo.createMany(inputs) as Promise<Row[]>,
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: Partial<Input> }) => repo.update(id, patch) as Promise<Row>,
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: (id: string) => repo.remove(id), onSuccess: invalidate }),
    removeMany: useMutation({ mutationFn: (ids: readonly string[]) => repo.removeMany(ids), onSuccess: invalidate }),
  }
}
