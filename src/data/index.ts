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
import { createLocalRepository } from './local/repository'
import { createLocalStore } from './local/storage'
import { getActiveProfileId } from './session'

export const store = createLocalStore(window.localStorage)

const owned = { store, scope: getActiveProfileId }
const shared = { store, scope: null }

export const repositories = {
  profiles: createLocalRepository({ ...shared, collection: 'profiles', schema: ProfileSchema }),
  groupMembers: createLocalRepository({ ...shared, collection: 'group_members', schema: GroupMemberSchema }),
  fxRates: createLocalRepository({ ...shared, collection: 'fx_rates', schema: FxRateSchema }),
  accounts: createLocalRepository({ ...owned, collection: 'accounts', schema: AccountSchema }),
  categories: createLocalRepository({ ...owned, collection: 'categories', schema: CategorySchema }),
  groups: createLocalRepository({ ...owned, collection: 'groups', schema: GroupSchema }),
  cards: createLocalRepository({ ...owned, collection: 'cards', schema: CardSchema }),
  transactions: createLocalRepository({ ...owned, collection: 'transactions', schema: TransactionSchema }),
  recurrences: createLocalRepository({ ...owned, collection: 'recurrences', schema: RecurrenceSchema }),
  budgets: createLocalRepository({ ...owned, collection: 'budgets', schema: BudgetSchema }),
  goals: createLocalRepository({ ...owned, collection: 'goals', schema: GoalSchema }),
  debts: createLocalRepository({ ...owned, collection: 'debts', schema: DebtSchema }),
  assets: createLocalRepository({ ...owned, collection: 'assets', schema: AssetSchema }),
  assetTrades: createLocalRepository({ ...owned, collection: 'asset_trades', schema: AssetTradeSchema }),
  wishLists: createLocalRepository({ ...owned, collection: 'wish_lists', schema: WishListSchema }),
  wishItems: createLocalRepository({ ...owned, collection: 'wish_items', schema: WishItemSchema }),
  scenarios: createLocalRepository({ ...owned, collection: 'scenarios', schema: ScenarioSchema }),
  trips: createLocalRepository({ ...owned, collection: 'trips', schema: TripSchema }),
  tripExpenses: createLocalRepository({ ...owned, collection: 'trip_expenses', schema: TripExpenseSchema }),
  settings: createLocalRepository({ ...owned, collection: 'settings', schema: SettingsSchema }),
  importProfiles: createLocalRepository({ ...owned, collection: 'import_profiles', schema: ImportProfileSchema }),
}

export type Repositories = typeof repositories

/** Collections not scoped to a profile. */
export const SHARED_ENTITIES: (keyof Repositories)[] = ['profiles', 'groupMembers', 'fxRates']
