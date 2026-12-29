// @vitest-environment node
/**
 * Runs the init migration, plants duplicated occurrences of a recurrence (what two devices syncing at once
 * produced), then runs the fix: one row per (recurrence_id, date) remains and a new copy is refused or ignored.
 */
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'

const read = (name: string) => readFileSync(fileURLToPath(new URL(`../migrations/${name}`, import.meta.url)), 'utf8')
const INIT = read('20261209000001_init.sql')
const FIX = read('20261228000001_unique_recurrence_occurrence.sql')

const STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
`

const OWNER = '00000000-0000-4000-8000-00000000000a'
const RULE = '20000000-0000-4000-8000-000000000001'
const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`

let db: PGlite

const insert = (n: number, date: string, status: 'planned' | 'done', createdAt: string, recurrence: string | null = RULE) =>
  db.query(
    `insert into public.transactions (id, owner_id, kind, status, date, description, amount_minor, currency, recurrence_id, created_at)
     values ($1, $2, 'expense', $3, $4, 'Youtube Premium', 2690, 'BRL', $5, $6)`,
    [id(n), OWNER, status, date, recurrence, createdAt],
  )

const count = async (where: string) =>
  Number(((await db.query(`select count(*)::int as n from public.transactions where ${where}`)).rows[0] as { n: number }).n)

beforeAll(async () => {
  db = new PGlite()
  await db.exec(STUBS)
  await db.exec(INIT)
  await db.query(`insert into auth.users (id, email) values ($1, 'ana@example.com')`, [OWNER])
  await db.query(`insert into public.profiles (id, name, monthly_income_minor) values ($1, 'Ana', 0)`, [OWNER])
  // 26/12: duas cópias previstas, gravadas por dois aparelhos com segundos de diferença.
  await insert(1, '2026-12-26', 'planned', '2026-12-01T10:00:00Z')
  await insert(2, '2026-12-26', 'planned', '2026-12-01T10:00:03Z')
  // 26/01: uma cópia já confirmada (done) e outra ainda prevista.
  await insert(3, '2027-01-26', 'planned', '2026-12-01T10:00:00Z')
  await insert(4, '2027-01-26', 'done', '2026-12-01T10:00:03Z')
  // Lançamentos avulsos (sem recorrência) na mesma data nunca são tocados.
  await insert(5, '2026-12-26', 'done', '2026-12-01T10:00:00Z', null)
  await insert(6, '2026-12-26', 'done', '2026-12-01T10:00:00Z', null)
  await db.exec(FIX)
}, 120_000)

describe('migração: uma ocorrência por recorrência e data', () => {
  it('deixa um lançamento por (recurrence_id, date)', async () => {
    expect(await count(`recurrence_id = '${RULE}' and date = '2026-12-26'`)).toBe(1)
    expect(await count(`recurrence_id = '${RULE}' and date = '2027-01-26'`)).toBe(1)
  })

  it('mantém o lançamento já confirmado quando uma das cópias é done', async () => {
    expect(await count(`id = '${id(4)}'`)).toBe(1)
  })

  it('não apaga lançamentos sem recorrência', async () => {
    expect(await count(`recurrence_id is null`)).toBe(2)
  })

  it('recusa uma cópia nova e aceita ON CONFLICT DO NOTHING', async () => {
    await expect(insert(7, '2026-12-26', 'planned', '2026-12-02T00:00:00Z')).rejects.toThrow(/duplicate key|unique/)
    await db.query(
      `insert into public.transactions (id, owner_id, kind, status, date, description, amount_minor, currency, recurrence_id)
       values ($1, $2, 'expense', 'planned', '2026-12-26', 'Youtube Premium', 2690, 'BRL', $3)
       on conflict (recurrence_id, date) do nothing`,
      [id(8), OWNER, RULE],
    )
    expect(await count(`recurrence_id = '${RULE}' and date = '2026-12-26'`)).toBe(1)
  })

  it('pode rodar de novo sem erro', async () => {
    await expect(db.exec(FIX)).resolves.toBeDefined()
  })
})
