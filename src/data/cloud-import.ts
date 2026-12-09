import { COLLECTIONS, repositories, type Repositories } from '.'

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
 * Rows whose id already exists in the cloud are skipped, so the import can be re-run after a failure.
 */
export function planCloudImport(collections: Record<string, unknown[]>, from: string, existing: Partial<Record<keyof Repositories, Set<string>>> = {}): ImportPlan {
  const owned = (name: string) => ((collections[name] ?? []) as Row[]).filter((r) => r.owner_id === from)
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
    categories: owned('categories'),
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
  // The user already has a settings row (one per user): keep the cloud one.
  if (existing.settings?.size) plan.settings = []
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
    const repo = repositories[key] as unknown as { createMany(r: Row[], o: { keepIds: boolean }): Promise<unknown[]> }
    await repo.createMany(rows, { keepIds: true })
    done += rows.length
    onProgress?.(done, total)
  }
  return done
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
