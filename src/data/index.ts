/**
 * Composition root of the data layer (System-Design §8.2).
 * Features import repositories from here only; v1 swaps the adapter via VITE_DATA_BACKEND.
 */
import {
  AccountSchema,
  AssetSchema,
  AssetTradeSchema,
  BudgetSchema,
  CardSchema,
  CategorySchema,
  DebtSchema,
  FxRateSchema,
  GoalSchema,
  GroupMemberSchema,
  GroupSchema,
  ImportProfileSchema,
  ProfileSchema,
  RecurrenceSchema,
  SettingsSchema,
  ScenarioSchema,
  TransactionSchema,
  TripExpenseSchema,
  TripSchema,
  WishItemSchema,
  WishListSchema,
} from '@/domain/schemas'
import type { z } from 'zod'
import { BACKEND } from './backend'
import type { RowBase } from './contracts'
import { createLocalRepository } from './local/repository'
import { createLocalStore } from './local/storage'
import { getActiveProfileId } from './session'
import { supabase } from './supabase/client'
import { createSupabaseRepository } from './supabase/repository'

/** The browser store: the data itself in local mode; in Supabase mode, only the leftover local data to migrate. */
export const store = createLocalStore(window.localStorage)

/** One table: `owned` rows are scoped to the signed-in profile; the others rely on RLS alone (cloud) or are shared (local). */
function repo<S extends z.ZodType<RowBase>>(collection: string, schema: S, owned: boolean) {
  const scope = owned ? getActiveProfileId : null
  return BACKEND === 'supabase'
    ? createSupabaseRepository({ client: supabase, table: collection, schema, scope })
    : createLocalRepository({ store, collection, schema, scope })
}

export const repositories = {
  profiles: repo('profiles', ProfileSchema, false),
  groupMembers: repo('group_members', GroupMemberSchema, false),
  // Per-user in the cloud (nobody writes a rate another person reads); shared between simulated profiles locally.
  fxRates: repo('fx_rates', FxRateSchema, BACKEND === 'supabase'),
  accounts: repo('accounts', AccountSchema, true),
  categories: repo('categories', CategorySchema, true),
  groups: repo('groups', GroupSchema, true),
  cards: repo('cards', CardSchema, true),
  transactions: repo('transactions', TransactionSchema, true),
  recurrences: repo('recurrences', RecurrenceSchema, true),
  budgets: repo('budgets', BudgetSchema, true),
  goals: repo('goals', GoalSchema, true),
  debts: repo('debts', DebtSchema, true),
  assets: repo('assets', AssetSchema, true),
  assetTrades: repo('asset_trades', AssetTradeSchema, true),
  wishLists: repo('wish_lists', WishListSchema, true),
  wishItems: repo('wish_items', WishItemSchema, true),
  scenarios: repo('scenarios', ScenarioSchema, true),
  trips: repo('trips', TripSchema, true),
  tripExpenses: repo('trip_expenses', TripExpenseSchema, true),
  settings: repo('settings', SettingsSchema, true),
  importProfiles: repo('import_profiles', ImportProfileSchema, true),
}

export type Repositories = typeof repositories

/** Collections not scoped to a profile (query keys don't include the profile id). */
export const SHARED_ENTITIES: (keyof Repositories)[] = BACKEND === 'supabase' ? ['profiles', 'groupMembers'] : ['profiles', 'groupMembers', 'fxRates']

/** Collection name of each repository, in an order that respects references (parents first). */
export const COLLECTIONS: Record<keyof Repositories, string> = {
  profiles: 'profiles',
  groups: 'groups',
  groupMembers: 'group_members',
  fxRates: 'fx_rates',
  accounts: 'accounts',
  categories: 'categories',
  cards: 'cards',
  trips: 'trips',
  transactions: 'transactions',
  recurrences: 'recurrences',
  budgets: 'budgets',
  goals: 'goals',
  debts: 'debts',
  assets: 'assets',
  assetTrades: 'asset_trades',
  wishLists: 'wish_lists',
  wishItems: 'wish_items',
  scenarios: 'scenarios',
  tripExpenses: 'trip_expenses',
  settings: 'settings',
  importProfiles: 'import_profiles',
}
