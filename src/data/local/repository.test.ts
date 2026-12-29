import { beforeEach, describe, expect, it } from 'vitest'
import { AccountSchema, ProfileSchema } from '@/domain/schemas'
import { CorruptCollectionError, createLocalStore, ESTIMATED_QUOTA_BYTES } from './storage'
import { createLocalRepository } from './repository'

const LUCAS = '11111111-1111-4111-8111-111111111111'
const ANA = '22222222-2222-4222-8222-222222222222'

function setup(active: string | null = LUCAS) {
  const store = createLocalStore(window.localStorage)
  let scope = active
  const accounts = createLocalRepository({
    store,
    collection: 'accounts',
    schema: AccountSchema,
    scope: () => scope,
  })
  return {
    store,
    accounts,
    switchTo: (id: string) => {
      scope = id
    },
  }
}

const inter = {
  name: 'Inter',
  type: 'checking' as const,
  currency: 'BRL',
  opening_balance_minor: 100000,
  opening_date: '2026-12-01',
  archived: false,
}

beforeEach(() => window.localStorage.clear())

describe('local repository', () => {
  it('ignoreConflictsOn skips inputs whose key already exists, in the store or in the same call', async () => {
    const { accounts } = setup()
    await accounts.create(inter)
    const created = await accounts.createMany([inter, { ...inter, name: 'C6' }, { ...inter, name: 'C6' }], { ignoreConflictsOn: ['name'] })
    expect(created.map((a) => a.name)).toEqual(['C6'])
    expect((await accounts.list()).map((a) => a.name).sort()).toEqual(['C6', 'Inter'])
  })

  it('ignoreConflictsOn never treats a missing key value as a conflict', async () => {
    const { accounts } = setup()
    const created = await accounts.createMany([inter, inter], { ignoreConflictsOn: ['name', 'institution'] })
    expect(created).toHaveLength(2)
  })

  it('creates rows with id, owner and timestamps', async () => {
    const { accounts } = setup()
    const created = await accounts.create(inter)
    expect(created.owner_id).toBe(LUCAS)
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(await accounts.get(created.id)).toEqual(created)
  })

  it('never shows another profile’s rows', async () => {
    const { accounts, switchTo } = setup()
    await accounts.create(inter)
    switchTo(ANA)
    expect(await accounts.list()).toEqual([])
    await accounts.create({ ...inter, name: 'Nubank' })
    switchTo(LUCAS)
    expect((await accounts.list()).map((a) => a.name)).toEqual(['Inter'])
  })

  it('updates and removes only own rows', async () => {
    const { accounts, switchTo } = setup()
    const a = await accounts.create(inter)
    const updated = await accounts.update(a.id, { name: 'Inter PJ' })
    expect(updated.name).toBe('Inter PJ')
    switchTo(ANA)
    await expect(accounts.update(a.id, { name: 'hack' })).rejects.toThrow(/não encontrad/i)
    await expect(accounts.remove(a.id)).rejects.toThrow(/não encontrad/i)
    switchTo(LUCAS)
    await accounts.remove(a.id)
    expect(await accounts.list()).toEqual([])
  })

  it('validates input with the schema', async () => {
    const { accounts } = setup()
    await expect(accounts.create({ ...inter, currency: 'reais' })).rejects.toThrow()
  })

  it('refuses writes without an active profile on owned collections', async () => {
    const { accounts } = setup(null)
    await expect(accounts.create(inter)).rejects.toThrow(/perfil/i)
  })

  it('works for collections without owner (profiles)', async () => {
    const store = createLocalStore(window.localStorage)
    const profiles = createLocalRepository({ store, collection: 'profiles', schema: ProfileSchema, scope: null })
    const p = await profiles.create({ name: 'Lucas', base_currency: 'BRL', monthly_income_minor: 0 })
    expect(await profiles.list()).toEqual([p])
  })
})

describe('local store', () => {
  it('isolates a corrupted collection without deleting it', async () => {
    window.localStorage.setItem('fpc:v1:accounts', '{not json')
    const { accounts } = setup()
    await expect(accounts.list()).rejects.toBeInstanceOf(CorruptCollectionError)
    expect(window.localStorage.getItem('fpc:v1:accounts')).toBe('{not json')
  })

  it('flags rows that no longer match the schema', async () => {
    window.localStorage.setItem('fpc:v1:accounts', JSON.stringify([{ id: 'x', owner_id: LUCAS }]))
    const { accounts } = setup()
    await expect(accounts.list()).rejects.toBeInstanceOf(CorruptCollectionError)
  })

  it('measures usage against the estimated quota', async () => {
    const { accounts, store } = setup()
    await accounts.create(inter)
    const usage = store.usage()
    expect(usage.bytes).toBeGreaterThan(100)
    expect(usage.ratio).toBeCloseTo(usage.bytes / ESTIMATED_QUOTA_BYTES)
  })

  it('records the schema version in meta', () => {
    const { store } = setup()
    expect(store.meta().schemaVersion).toBe(1)
  })
})
