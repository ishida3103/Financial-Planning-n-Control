import { describe, expect, it } from 'vitest'
import { localProfiles, planCloudImport, planSize } from './cloud-import'

const ME = 'aaaaaaaa-0000-4000-8000-000000000001'
const OTHER = 'aaaaaaaa-0000-4000-8000-000000000002'
const G_MINE = 'bbbbbbbb-0000-4000-8000-000000000001'
const G_OTHER = 'bbbbbbbb-0000-4000-8000-000000000002'
const T_MINE = 'cccccccc-0000-4000-8000-000000000001'
const T_OTHER = 'cccccccc-0000-4000-8000-000000000002'

const data = {
  profiles: [
    { id: ME, name: 'Lucas', monthly_income_minor: 800000 },
    { id: OTHER, name: 'Ana', monthly_income_minor: 500000 },
  ],
  groups: [
    { id: G_MINE, owner_id: ME, name: 'Casa' },
    { id: G_OTHER, owner_id: OTHER, name: 'Da Ana' },
  ],
  group_members: [
    { id: 'm1', group_id: G_MINE, profile_id: ME, role: 'owner', share_bps: 6000 },
    { id: 'm2', group_id: G_MINE, profile_id: OTHER, role: 'member', share_bps: 4000 },
    { id: 'm3', group_id: G_OTHER, profile_id: ME, role: 'member', share_bps: 0 },
  ],
  accounts: [{ id: 'a1', owner_id: ME, shared_group_ids: [G_MINE, G_OTHER], created_at: 'x', updated_at: 'y' }],
  trips: [
    { id: T_MINE, owner_id: ME, group_id: G_OTHER },
    { id: T_OTHER, owner_id: OTHER, group_id: G_OTHER },
  ],
  transactions: [
    { id: 't1', owner_id: ME, group_id: G_OTHER, trip_id: T_OTHER },
    { id: 't2', owner_id: ME, group_id: G_MINE, trip_id: T_MINE },
    { id: 't3', owner_id: OTHER, group_id: null, trip_id: null },
  ],
  trip_expenses: [
    { id: 'e1', owner_id: ME, trip_id: T_MINE },
    { id: 'e2', owner_id: ME, trip_id: T_OTHER },
  ],
  settings: [{ id: 's1', owner_id: ME }],
  fx_rates: [{ id: 'f1', currency: 'USD' }],
}

describe('planCloudImport', () => {
  const plan = planCloudImport(data, ME)

  it('only brings rows of the chosen profile, without owner or timestamps', () => {
    expect(plan.transactions!.map((t) => t.id)).toEqual(['t1', 't2'])
    expect(plan.accounts![0]).not.toHaveProperty('owner_id')
    expect(plan.accounts![0]).not.toHaveProperty('created_at')
  })
  it('keeps only own groups, with the user as sole owner member', () => {
    expect(plan.groups!.map((g) => g.id)).toEqual([G_MINE])
    expect(plan.groupMembers).toEqual([{ id: 'm1', group_id: G_MINE, profile_id: ME, role: 'owner', share_bps: 6000 }])
  })
  it('drops links to groups and trips that do not come along', () => {
    expect(plan.accounts![0].shared_group_ids).toEqual([G_MINE])
    expect(plan.transactions![0]).toMatchObject({ group_id: null, trip_id: null })
    expect(plan.transactions![1]).toMatchObject({ group_id: G_MINE, trip_id: T_MINE })
    expect(plan.trips).toEqual([{ id: T_MINE, group_id: null }])
    expect(plan.tripExpenses!.map((e) => e.id)).toEqual(['e1'])
  })
  it('brings the shared exchange rates', () => {
    expect(plan.fxRates).toEqual([{ id: 'f1', currency: 'USD' }])
  })
  it('skips what already exists, so it can be re-run', () => {
    const again = planCloudImport(data, ME, { transactions: new Set(['t1']), settings: new Set(['s1']) })
    expect(again.transactions!.map((t) => t.id)).toEqual(['t2'])
    expect(again.settings).toEqual([])
    expect(planSize(again)).toBe(planSize(plan) - 2)
  })
  it('reuses account categories with the same name and kind and re-points references', () => {
    const withCats = {
      ...data,
      categories: [
        { id: 'c-merc', owner_id: ME, name: 'Mercado', kind: 'expense', parent_id: null },
        { id: 'c-sub', owner_id: ME, name: 'Feira', kind: 'expense', parent_id: 'c-merc' },
        { id: 'c-sal', owner_id: ME, name: 'Salário', kind: 'income', parent_id: null },
      ],
      transactions: [{ id: 't9', owner_id: ME, category_id: 'c-merc' }],
      budgets: [{ id: 'b1', owner_id: ME, category_id: 'c-sub' }],
    }
    const p = planCloudImport(withCats, ME, {}, [
      { id: 'cloud-merc', name: 'mercado ', kind: 'expense' },
      { id: 'cloud-sal', name: 'Salario', kind: 'expense' },
    ])
    expect(p.categories!.map((c) => [c.id, c.parent_id])).toEqual([
      ['c-sub', 'cloud-merc'],
      ['c-sal', null],
    ])
    expect(p.transactions![0].category_id).toBe('cloud-merc')
    expect(p.budgets![0].category_id).toBe('c-sub')
  })
})

describe('localProfiles', () => {
  it('counts the rows of each profile', () => {
    expect(localProfiles(data).map((p) => [p.name, p.rows])).toEqual([
      ['Lucas', 8],
      ['Ana', 3],
    ])
  })
})
