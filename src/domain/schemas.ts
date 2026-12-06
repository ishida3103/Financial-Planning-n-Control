import { z } from 'zod'

/** Shared columns of every stored row, mirroring the future Postgres tables (ADR-06). */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD')
const minor = z.number().int()
const currency = z.string().regex(/^[A-Z]{3,5}$/, 'Moeda inválida')
const timestamps = {
  created_at: z.string(),
  updated_at: z.string(),
}
const owned = {
  id: z.string().uuid(),
  owner_id: z.string().uuid(),
  ...timestamps,
}

export const ProfileSchema = z.object({
  id: z.string().uuid(),
  ...timestamps,
  name: z.string().trim().min(1, 'Dê um nome ao perfil').max(60),
  base_currency: currency.default('BRL'),
  monthly_income_minor: minor.min(0).default(0),
})
export type Profile = z.infer<typeof ProfileSchema>

export const ACCOUNT_TYPES = ['checking', 'savings', 'wallet', 'brokerage', 'meal_voucher', 'food_voucher'] as const
export const AccountSchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome à conta').max(60),
  type: z.enum(ACCOUNT_TYPES),
  currency,
  opening_balance_minor: minor,
  opening_date: isoDate,
  institution: z.string().trim().max(60).optional(),
  archived: z.boolean().default(false),
})
export type Account = z.infer<typeof AccountSchema>
export type AccountType = (typeof ACCOUNT_TYPES)[number]

export const CATEGORY_KINDS = ['income', 'expense'] as const
export const CategorySchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome à categoria').max(40),
  kind: z.enum(CATEGORY_KINDS),
  parent_id: z.string().uuid().nullable().default(null),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  icon: z.string().min(1),
})
export type Category = z.infer<typeof CategorySchema>
export type CategoryKind = (typeof CATEGORY_KINDS)[number]

export const GroupSchema = z.object({
  ...owned,
  name: z.string().trim().min(1).max(60),
  split_rule: z.enum(['income_proportional', 'custom']),
})
export type Group = z.infer<typeof GroupSchema>

export const GroupMemberSchema = z.object({
  id: z.string().uuid(),
  ...timestamps,
  group_id: z.string().uuid(),
  profile_id: z.string().uuid(),
  role: z.enum(['owner', 'member']),
  share_bps: z.number().int().min(0).max(10_000),
})
export type GroupMember = z.infer<typeof GroupMemberSchema>
