import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateInput, RowBase, UpdateInput } from './contracts'
import { repositories, type Repositories } from './index'
import { useSession } from './session'

type Entity = keyof Repositories
type RowOf<E extends Entity> = Repositories[E] extends { list(): Promise<(infer R)[]> } ? R : never

/** Query keys include the active profile, so switching profiles never shows stale rows of another one. */
export function collectionKey(entity: Entity, profileId: string | null) {
  return [entity, profileId] as const
}

export function useCollection<E extends Entity>(entity: E) {
  const profileId = useSession((s) => s.activeProfileId)
  const ownedEntities: Entity[] = ['accounts', 'categories', 'groups']
  return useQuery({
    queryKey: collectionKey(entity, profileId),
    queryFn: () => repositories[entity].list() as Promise<RowOf<E>[]>,
    enabled: !ownedEntities.includes(entity) || profileId !== null,
  })
}

export function useCollectionMutations<E extends Entity>(entity: E) {
  type Row = RowOf<E> & RowBase
  const client = useQueryClient()
  const repo = repositories[entity] as unknown as {
    create(input: CreateInput<Row>): Promise<Row>
    update(id: string, patch: UpdateInput<Row>): Promise<Row>
    remove(id: string): Promise<void>
  }
  const invalidate = () => client.invalidateQueries({ queryKey: [entity] })
  return {
    create: useMutation({ mutationFn: (input: CreateInput<Row>) => repo.create(input), onSuccess: invalidate }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: UpdateInput<Row> }) => repo.update(id, patch),
      onSuccess: invalidate,
    }),
    remove: useMutation({ mutationFn: (id: string) => repo.remove(id), onSuccess: invalidate }),
  }
}
