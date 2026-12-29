import { COLLECTIONS, repositories, type Repositories } from '.'
import type { CreateManyOptions } from './contracts'

type Row = Record<string, unknown>
export type ImportPlan = Partial<Record<keyof Repositories, Row[]>>

/** Local profiles found in a set of collections (the browser's data or a backup file). */
export function localProfiles(collections: Record<string, unknown[]>): { id: string; name: string; monthly_income_minor: number; rows: number }[] {
  const profiles = (collections.profiles ?? []) as Row[]
  return profiles.map((p) => ({
    id: String(p.id),
    name: String(p.name ?? 'Perfil'),
    monthly_income_minor: Number(p.monthly_income_minor ?? 0),
    rows: Object.entries(collections)
      .filter(([name]) => name !== 'profiles')
      .reduce((sum, [, list]) => sum + (list as Row[]).filter((r) => r.owner_id === p.id).length, 0),
  }))
}

/**
 * Picks what belongs to local profile `from` and rewrites it for the signed-in user (ADR-14):
 * - every owned row keeps its id (references between rows keep working) and gets the user as owner;
 * - only groups this profile owned come along, with the user as their only member (simulated profiles have no
 *   account to invite); links to any other group (`group_id`, `shared_group_ids`) are dropped, since the database
 *   refuses rows that point to a group the user is not in;
 * - exchange rates were shared between local profiles and become the user's.
 * - a local category with the same name and kind as one already in the account (e.g. the starter categories
 *   created at sign-up) is not duplicated: everything that pointed to it points to the account's category;
 * - settings: when the account already has its row, the runner updates it with the local values.
 * Rows whose id already exists in the cloud are skipped, so the import can be re-run after a failure.
 */
export interface CloudCategory {
  id: string
  name: string
  kind: string
}

const categoryKey = (c: { name?: unknown; kind?: unknown }) =>
  `${String(c.kind)}|${String(c.name ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()}`

export function planCloudImport(
  collections: Record<string, unknown[]>,
  from: string,
  existing: Partial<Record<keyof Repositories, Set<string>>> = {},
  cloudCategories: CloudCategory[] = [],
): ImportPlan {
  const ownedRaw = (name: string) => ((collections[name] ?? []) as Row[]).filter((r) => r.owner_id === from)
  // Local category id → account category id, for names that already exist in the account.
  const byKey = new Map(cloudCategories.map((c) => [categoryKey(c), c.id]))
  const remap = new Map<string, string>()
  for (const c of ownedRaw('categories')) {
    const target = byKey.get(categoryKey(c))
    if (target && target !== c.id) remap.set(String(c.id), target)
  }
  const cat = (id: unknown) => (typeof id === 'string' && remap.has(id) ? remap.get(id)! : id)
  const owned = (name: string): Row[] =>
    ownedRaw(name).map((r) => ('category_id' in r ? { ...r, category_id: cat(r.category_id) } : r))
  const groups = owned('groups')
  const myGroups = new Set(groups.map((g) => String(g.id)))
  const keepGroup = (id: unknown) => (typeof id === 'string' && myGroups.has(id) ? id : null)
  const trips: Row[] = owned('trips').map((t) => ({ ...t, group_id: keepGroup(t.group_id) }))
  const myTrips = new Set(trips.map((t) => String(t.id)))

  const plan: ImportPlan = {
    groups,
    groupMembers: ((collections.group_members ?? []) as Row[])
      .filter((m) => m.profile_id === from && myGroups.has(String(m.group_id)))
      .map((m) => ({ ...m, role: 'owner' })),
    fxRates: (collections.fx_rates ?? []) as Row[],
    accounts: owned('accounts').map((a) => ({ ...a, shared_group_ids: ((a.shared_group_ids ?? []) as string[]).filter((g) => myGroups.has(g)) })),
    categories: ownedRaw('categories')
      .filter((c) => !remap.has(String(c.id)))
      .map((c) => ({ ...c, parent_id: cat(c.parent_id) ?? null })),
    cards: owned('cards'),
    trips,
    transactions: owned('transactions').map((t) => ({
      ...t,
      group_id: keepGroup(t.group_id),
      trip_id: typeof t.trip_id === 'string' && myTrips.has(t.trip_id) ? t.trip_id : null,
    })),
    recurrences: owned('recurrences').map((r) => ({ ...r, group_id: keepGroup(r.group_id) })),
    budgets: owned('budgets'),
    goals: owned('goals'),
    debts: owned('debts'),
    assets: owned('assets'),
    assetTrades: owned('asset_trades'),
    wishLists: owned('wish_lists').map((w) => ({ ...w, group_id: keepGroup(w.group_id) })),
    wishItems: owned('wish_items'),
    scenarios: owned('scenarios'),
    tripExpenses: owned('trip_expenses').filter((e) => myTrips.has(String(e.trip_id))),
    settings: owned('settings').slice(0, 1),
    importProfiles: owned('import_profiles'),
  }
  for (const key of Object.keys(plan) as (keyof Repositories)[]) {
    const skip = existing[key]
    plan[key] = (plan[key] ?? [])
      .filter((r) => !skip?.has(String(r.id)))
      .map(({ owner_id: _o, created_at: _c, updated_at: _u, ...rest }) => (void _o, void _c, void _u, rest))
  }
  return plan
}

export function planSize(plan: ImportPlan): number {
  return Object.values(plan).reduce((sum, rows) => sum + (rows?.length ?? 0), 0)
}

/** Sends the plan in reference order (groups before members, trips before their expenses). */
export async function runCloudImport(plan: ImportPlan, onProgress?: (done: number, total: number) => void): Promise<number> {
  const total = planSize(plan)
  let done = 0
  for (const key of Object.keys(COLLECTIONS) as (keyof Repositories)[]) {
    const rows = plan[key]
    if (!rows?.length) continue
    if (key === 'settings') {
      // One settings row per user: update the account's row with the local values instead of inserting.
      const [current] = await repositories.settings.list()
      if (current) {
        const { id: _id, ...values } = rows[0]
        void _id
        await repositories.settings.update(current.id, values as never)
        done += rows.length
        onProgress?.(done, total)
        continue
      }
    }
    const repo = repositories[key] as unknown as { createMany(r: Row[], o: CreateManyOptions): Promise<unknown[]> }
    // A recurrence's lançamento may already exist in the account (created by the sync): keep that one.
    await repo.createMany(rows, { keepIds: true, ignoreConflictsOn: key === 'transactions' ? ['recurrence_id', 'date'] : undefined })
    done += rows.length
    onProgress?.(done, total)
  }
  return done
}

/** The account's categories, to reuse instead of duplicating. */
export async function existingCategories(): Promise<CloudCategory[]> {
  return (await repositories.categories.list()).map((c) => ({ id: c.id, name: c.name, kind: c.kind }))
}

/** Ids already in the cloud for this user, per repository (makes the import re-runnable). */
export async function existingIds(): Promise<Partial<Record<keyof Repositories, Set<string>>>> {
  const out: Partial<Record<keyof Repositories, Set<string>>> = {}
  for (const key of Object.keys(COLLECTIONS) as (keyof Repositories)[]) {
    if (key === 'profiles') continue
    const rows = (await repositories[key].list()) as { id: string }[]
    out[key] = new Set(rows.map((r) => r.id))
  }
  return out
}
