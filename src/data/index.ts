/**
 * Composition root of the data layer (System-Design §8.2).
 * Features import repositories from here only; v1 swaps the adapter via VITE_DATA_BACKEND.
 */
import { AccountSchema, CategorySchema, GroupMemberSchema, GroupSchema, ProfileSchema } from '@/domain/schemas'
import { createLocalRepository } from './local/repository'
import { createLocalStore } from './local/storage'
import { getActiveProfileId } from './session'

export const store = createLocalStore(window.localStorage)

const owned = { store, scope: getActiveProfileId }

export const repositories = {
  profiles: createLocalRepository({ store, collection: 'profiles', schema: ProfileSchema, scope: null }),
  accounts: createLocalRepository({ ...owned, collection: 'accounts', schema: AccountSchema }),
  categories: createLocalRepository({ ...owned, collection: 'categories', schema: CategorySchema }),
  groups: createLocalRepository({ ...owned, collection: 'groups', schema: GroupSchema }),
  groupMembers: createLocalRepository({ store, collection: 'group_members', schema: GroupMemberSchema, scope: null }),
}

export type Repositories = typeof repositories
