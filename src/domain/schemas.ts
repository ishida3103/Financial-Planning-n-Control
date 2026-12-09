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
  /** VR/VA: monthly top-up handled by a recurrence (RF-52). Groups this account is shared with (RF-34). */
  shared_group_ids: z.array(z.string().uuid()).default([]),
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
  /** Monthly budget for shared spending (RF-36), BRL minor units; each member's part follows the split rule. */
  monthly_budget_minor: minor.min(0).default(0),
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

/* ───────────── Fase 1–4: lançamentos, cartões, recorrências, planejamento, patrimônio, grupos ───────────── */

const isoMonth = z.string().regex(/^\d{4}-\d{2}$/, 'Use o formato AAAA-MM')
const optionalId = z.string().uuid().nullable().default(null)

export const CardSchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome ao cartão').max(60),
  institution: z.string().trim().max(60).optional(),
  currency,
  limit_minor: minor.min(0),
  closing_day: z.number().int().min(1).max(31),
  due_day: z.number().int().min(1).max(31),
  payment_account_id: optionalId,
  archived: z.boolean().default(false),
})
export type Card = z.infer<typeof CardSchema>

export const TRANSACTION_KINDS = ['expense', 'income', 'transfer'] as const
export type TransactionKind = (typeof TRANSACTION_KINDS)[number]

/**
 * One money movement. Amounts are always positive; `kind` gives the direction.
 * - expense: leaves `account_id` or goes on `card_id` (lands on invoice `invoice_month`).
 * - income: enters `account_id`.
 * - transfer: leaves `account_id` (or `from_goal_id`) and enters `to_account_id`, `to_goal_id`
 *   or pays `to_card_id` (invoice payment). Transfers never count as income or expense (RF-08).
 */
export const TransactionSchema = z.object({
  ...owned,
  kind: z.enum(TRANSACTION_KINDS),
  status: z.enum(['done', 'planned']).default('done'),
  date: isoDate,
  description: z.string().trim().min(1, 'Descreva o lançamento').max(120),
  amount_minor: minor.min(1, 'O valor precisa ser maior que zero'),
  currency,
  /** Value of 1 unit of `currency` in BRL at the date, ×1e6, when currency ≠ BRL (RF-58). */
  fx_to_brl_micros: z.number().int().positive().nullable().default(null),
  account_id: optionalId,
  card_id: optionalId,
  invoice_month: isoMonth.nullable().default(null),
  to_account_id: optionalId,
  to_amount_minor: minor.nullable().default(null),
  to_card_id: optionalId,
  to_goal_id: optionalId,
  from_goal_id: optionalId,
  category_id: optionalId,
  installment: z
    .object({ series_id: z.string().uuid(), number: z.number().int().min(1), total: z.number().int().min(2) })
    .nullable()
    .default(null),
  recurrence_id: optionalId,
  debt_id: optionalId,
  /** Account movement created together with an investment trade (aporte/resgate). */
  asset_trade_id: optionalId,
  trip_id: optionalId,
  group_id: optionalId,
  import_id: z.string().max(200).nullable().default(null),
  notes: z.string().max(500).default(''),
})
export type Transaction = z.infer<typeof TransactionSchema>

export const FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly'] as const
export type Frequency = (typeof FREQUENCIES)[number]
export const RecurrenceSchema = z.object({
  ...owned,
  kind: z.enum(['expense', 'income']),
  description: z.string().trim().min(1).max(120),
  amount_minor: minor.min(1),
  currency,
  account_id: optionalId,
  card_id: optionalId,
  category_id: optionalId,
  frequency: z.enum(FREQUENCIES),
  start_date: isoDate,
  end_date: isoDate.nullable().default(null),
  is_subscription: z.boolean().default(false),
  group_id: optionalId,
  active: z.boolean().default(true),
  /** Occurrence dates the user deleted; the sync never recreates them. */
  skipped_dates: z.array(isoDate).default([]),
})
export type Recurrence = z.infer<typeof RecurrenceSchema>

export const BudgetSchema = z.object({
  ...owned,
  month: isoMonth,
  category_id: z.string().uuid(),
  planned_minor: minor.min(0),
})
export type Budget = z.infer<typeof BudgetSchema>

export const GoalSchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome à meta').max(60),
  target_minor: minor.min(1),
  currency,
  due_date: isoDate.nullable().default(null),
  account_id: optionalId,
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#047857'),
  archived: z.boolean().default(false),
})
export type Goal = z.infer<typeof GoalSchema>

export const DebtSchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome ao financiamento').max(60),
  principal_minor: minor.min(1),
  currency,
  /** Monthly interest rate in basis points ×100 (1% a.m. = 10_000). */
  monthly_rate_ppm: z.number().int().min(0).max(1_000_000),
  installments: z.number().int().min(1).max(600),
  system: z.enum(['price', 'sac']),
  first_due_date: isoDate,
  account_id: optionalId,
  category_id: optionalId,
  extra_payments: z.array(z.object({ date: isoDate, amount_minor: minor.min(1) })).default([]),
  /** Installments already paid before the debt was registered in Trilha. */
  paid_before: z.number().int().min(0).default(0),
})
export type Debt = z.infer<typeof DebtSchema>

export const ASSET_CLASSES = ['fixed_income', 'stock', 'reit', 'etf', 'bdr', 'crypto', 'fund', 'international'] as const
export type AssetClass = (typeof ASSET_CLASSES)[number]
export const AssetSchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome ao investimento').max(80),
  ticker: z.string().trim().max(20).default(''),
  asset_class: z.enum(ASSET_CLASSES),
  currency,
  broker_account_id: optionalId,
  /** Fixed income only: index and rate (RF-28). Rates in ppm of a year (100% CDI = 1_000_000; 12% a.a. = 120_000). */
  fixed_index: z.enum(['cdi', 'pre', 'ipca', 'selic']).nullable().default(null),
  fixed_rate_ppm: z.number().int().min(0).nullable().default(null),
  /** Last known unit price (market assets) in minor units ×10_000 for sub-cent precision. */
  price_micros: z.number().int().min(0).nullable().default(null),
  price_date: isoDate.nullable().default(null),
  price_source: z.enum(['manual', 'api']).nullable().default(null),
  archived: z.boolean().default(false),
})
export type Asset = z.infer<typeof AssetSchema>

export const AssetTradeSchema = z.object({
  ...owned,
  asset_id: z.string().uuid(),
  kind: z.enum(['buy', 'sell', 'income']),
  date: isoDate,
  /** Quantity ×1e8 (fractions of shares and crypto). Ignored for 'income' and fixed income. */
  quantity_e8: z.number().int().min(0).default(0),
  /** Total value of the trade in the asset currency, minor units. */
  amount_minor: minor.min(1),
  income_type: z.enum(['dividend', 'jcp', 'reit_income', 'interest']).nullable().default(null),
})
export type AssetTrade = z.infer<typeof AssetTradeSchema>

export const WishListSchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome à lista').max(60),
  group_id: optionalId,
})
export type WishList = z.infer<typeof WishListSchema>

export const WishItemSchema = z.object({
  ...owned,
  list_id: z.string().uuid(),
  name: z.string().trim().min(1, 'Dê um nome ao item').max(80),
  price_minor: minor.min(1),
  currency,
  link: z.string().max(500).default(''),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  installments: z.number().int().min(1).max(48).default(1),
  purchased: z.boolean().default(false),
})
export type WishItem = z.infer<typeof WishItemSchema>

export const ScenarioAdjustmentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('wish'), item_id: z.string().uuid(), start_month: isoMonth, installments: z.number().int().min(1).max(48) }),
  z.object({
    type: z.literal('change'),
    description: z.string().trim().min(1).max(80),
    /** Positive adds income / removes expense; negative the opposite. Monthly, in BRL minor units. */
    monthly_delta_minor: minor,
    start_month: isoMonth,
    months: z.number().int().min(1).max(120).nullable().default(null),
  }),
])
export type ScenarioAdjustment = z.infer<typeof ScenarioAdjustmentSchema>
export const ScenarioSchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome ao cenário').max(60),
  adjustments: z.array(ScenarioAdjustmentSchema).default([]),
})
export type Scenario = z.infer<typeof ScenarioSchema>

export const TripSchema = z.object({
  ...owned,
  name: z.string().trim().min(1, 'Dê um nome à viagem').max(60),
  destination: z.string().trim().max(80).default(''),
  start_date: isoDate,
  end_date: isoDate,
  currency,
  budget_minor: minor.min(0),
  group_id: optionalId,
})
export type Trip = z.infer<typeof TripSchema>

/**
 * A spending the trip expects (hotel, passagens, passeios). It is only a plan: it does not touch
 * balances until it is efetivado, which creates real lançamentos tagged with the trip and keeps
 * their ids here. If those lançamentos are deleted the item goes back to pending.
 */
export const TripExpenseSchema = z.object({
  ...owned,
  trip_id: z.string().uuid(),
  description: z.string().trim().min(1, 'Descreva o gasto').max(120),
  /** Planned value in the trip currency. */
  amount_minor: minor.min(1, 'O valor precisa ser maior que zero'),
  category_id: optionalId,
  date: isoDate.nullable().default(null),
  transaction_ids: z.array(z.string().uuid()).default([]),
})
export type TripExpense = z.infer<typeof TripExpenseSchema>

/** Manual or fetched FX quotes: 1 unit of `currency` = rate BRL (×1e6). */
export const FxRateSchema = z.object({
  id: z.string().uuid(),
  ...timestamps,
  date: isoDate,
  currency,
  brl_micros: z.number().int().positive(),
  source: z.enum(['manual', 'api']),
})
export type FxRate = z.infer<typeof FxRateSchema>

/** Saved CSV/Excel column mapping per bank (RF-56). */
export const ImportProfileSchema = z.object({
  ...owned,
  name: z.string().trim().min(1).max(60),
  date_column: z.string(),
  description_column: z.string(),
  amount_column: z.string(),
  date_format: z.enum(['dd/MM/yyyy', 'yyyy-MM-dd', 'MM/dd/yyyy', 'dd/MM/yy']),
  invert_sign: z.boolean().default(false),
})
export type ImportProfile = z.infer<typeof ImportProfileSchema>

/** Per-profile preferences: index assumptions for fixed income (RF-28) and the optional B3 quote token (RF-27). */
export const SettingsSchema = z.object({
  ...owned,
  cdi_annual_ppm: z.number().int().min(0).default(106_500),
  ipca_annual_ppm: z.number().int().min(0).default(45_000),
  selic_annual_ppm: z.number().int().min(0).default(107_500),
  /** Where the index values came from: typed by the user, or the Banco Central (refreshed daily). */
  indexes_source: z.enum(['manual', 'bcb']).default('manual'),
  /** Day of the last Banco Central fetch. */
  indexes_fetched_on: isoDate.nullable().default(null),
  /** Reference date of each value from the Banco Central. */
  indexes_ref: z.object({ selic: isoDate.nullable(), cdi: isoDate.nullable(), ipca: isoDate.nullable() }).nullable().default(null),
  brapi_token: z.string().max(200).default(''),
})
export type Settings = z.infer<typeof SettingsSchema>
