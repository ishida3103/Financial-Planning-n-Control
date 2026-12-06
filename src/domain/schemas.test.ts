import { describe, expect, it } from 'vitest'
import { AccountSchema, CategorySchema, ProfileSchema } from './schemas'

const base = {
  id: '6f1c5a3e-2b7d-4c1a-9e8f-0a1b2c3d4e5f',
  owner_id: '0b0f5a3e-2b7d-4c1a-9e8f-0a1b2c3d4e5f',
  created_at: '2026-12-06T12:00:00.000Z',
  updated_at: '2026-12-06T12:00:00.000Z',
}

describe('AccountSchema', () => {
  it('accepts a valid checking account', () => {
    const parsed = AccountSchema.parse({
      ...base,
      name: 'Inter',
      type: 'checking',
      currency: 'BRL',
      opening_balance_minor: 100000,
      opening_date: '2026-12-01',
      archived: false,
    })
    expect(parsed.name).toBe('Inter')
  })

  it('rejects an account without currency or with a float balance', () => {
    expect(() =>
      AccountSchema.parse({ ...base, name: 'X', type: 'checking', opening_balance_minor: 0, opening_date: '2026-12-01' }),
    ).toThrow()
    expect(() =>
      AccountSchema.parse({
        ...base,
        name: 'X',
        type: 'checking',
        currency: 'BRL',
        opening_balance_minor: 10.5,
        opening_date: '2026-12-01',
      }),
    ).toThrow()
  })

  it('rejects an invalid calendar date', () => {
    expect(() =>
      AccountSchema.parse({
        ...base,
        name: 'X',
        type: 'wallet',
        currency: 'BRL',
        opening_balance_minor: 0,
        opening_date: '06/12/2026',
      }),
    ).toThrow()
  })
})

describe('CategorySchema', () => {
  it('requires kind and a hex color', () => {
    expect(CategorySchema.parse({ ...base, name: 'Mercado', kind: 'expense', color: '#F2B705', icon: 'shopping-cart', parent_id: null }).kind).toBe('expense')
    expect(() => CategorySchema.parse({ ...base, name: 'Mercado', kind: 'other', color: '#F2B705', icon: 'x', parent_id: null })).toThrow()
  })
})

describe('ProfileSchema', () => {
  it('defaults the base currency to BRL', () => {
    const { owner_id: _ignored, ...rest } = base
    expect(ProfileSchema.parse({ ...rest, name: 'Lucas', monthly_income_minor: 0 }).base_currency).toBe('BRL')
  })
})
