// @vitest-environment node
/**
 * Runs the real migration on an in-memory Postgres (PGlite) with stubs of Supabase's `auth` schema and roles,
 * then plays users against each other. Every test is an attack that must fail, or a sharing that must work.
 */
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'

const MIGRATION = readFileSync(fileURLToPath(new URL('../migrations/20261209000001_init.sql', import.meta.url)), 'utf8')

const STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  -- Supabase grants everything on new public tables to anon/authenticated by default; the migration must revoke.
  alter default privileges in schema public grant all on tables to anon, authenticated;
`

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const C = '00000000-0000-4000-8000-00000000000c'
const EMAIL = { [A]: 'ana@example.com', [B]: 'beto@example.com', [C]: 'caio@example.com' }
const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`

let db: PGlite

/** Runs `sql` as `user` (null = anon), with or without the MFA level in the JWT, inside a rolled-back-on-error tx. */
async function as(user: string | null, sql: string, params: unknown[] = [], aal: 'aal1' | 'aal2' = 'aal2') {
  const claims = user ? JSON.stringify({ sub: user, email: EMAIL[user], aal, role: 'authenticated' }) : ''
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [claims])
    await tx.query(`set local role ${user ? 'authenticated' : 'anon'}`)
    return tx.query(sql, params)
  })
}
const rows = async (user: string | null, sql: string, params: unknown[] = [], aal: 'aal1' | 'aal2' = 'aal2') =>
  (await as(user, sql, params, aal)).rows as Record<string, unknown>[]
const denied = (p: Promise<unknown>) => expect(p).rejects.toThrow(/permission denied|row-level security|violates|mfa_required|invite_not_found/)

const tx = (n: number, owner: string, extra = '') =>
  `insert into public.transactions (id, owner_id, kind, date, description, amount_minor, currency${extra ? ', ' + extra.split('=')[0] : ''})
   values ('${id(n)}', '${owner}', 'expense', '2026-12-01', 'Compra ${n}', 1000, 'BRL'${extra ? ", '" + extra.split('=')[1] + "'" : ''})`

beforeAll(async () => {
  db = new PGlite()
  await db.exec(STUBS)
  await db.exec(MIGRATION)
  for (const u of [A, B, C]) await db.query(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [u, EMAIL[u]])
  for (const [u, name] of [[A, 'Ana'], [B, 'Beto'], [C, 'Caio']]) await as(u, `insert into public.profiles (name, monthly_income_minor) values ($1, 500000)`, [name])
  // Ana: uma conta privada, uma conta que será compartilhada, lançamentos e categorias.
  await as(A, `insert into public.accounts (id, owner_id, name, type, currency, opening_balance_minor, opening_date) values ('${id(1)}', '${A}', 'Privada', 'checking', 'BRL', 100000, '2026-01-01')`)
  await as(A, `insert into public.accounts (id, owner_id, name, type, currency, opening_balance_minor, opening_date) values ('${id(2)}', '${A}', 'Da casa', 'checking', 'BRL', 0, '2026-01-01')`)
  await as(A, `insert into public.categories (id, owner_id, name, kind, color, icon) values ('${id(3)}', '${A}', 'Mercado', 'expense', '#ff0000', 'cart'), ('${id(4)}', '${A}', 'Terapia', 'expense', '#00ff00', 'heart')`)
  await as(A, tx(10, A, `account_id=${id(1)}`))
  await as(A, `update public.transactions set category_id = '${id(4)}' where id = '${id(10)}'`)
  await as(A, tx(11, A, `account_id=${id(2)}`))
  await as(A, `update public.transactions set category_id = '${id(3)}' where id = '${id(11)}'`)
  await as(A, `insert into public.settings (id, owner_id, brapi_token) values ('${id(5)}', '${A}', 'segredo-da-ana')`)
}, 120_000)

describe('sem login (anon)', () => {
  it.each(['profiles', 'transactions', 'accounts', 'settings', 'groups', 'group_invites'])('não lê %s', async (table) => {
    await denied(as(null, `select * from public.${table}`))
  })
  it('não grava nada', async () => {
    await denied(as(null, tx(90, A)))
  })
})

describe('MFA exigido no banco', () => {
  it('sessão só com senha (aal1) não vê nem os próprios dados', async () => {
    expect(await rows(A, `select id from public.transactions`, [], 'aal1')).toEqual([])
    expect(await rows(A, `select id from public.profiles`, [], 'aal1')).toEqual([])
  })
  it('sessão aal1 não grava', async () => {
    await denied(as(A, tx(91, A), [], 'aal1'))
  })
  it('RPCs recusam sessão sem MFA', async () => {
    await denied(as(A, `select public.delete_my_account()`, [], 'aal1'))
  })
})

describe('isolamento entre usuários', () => {
  it('cada um vê só o que é seu', async () => {
    expect((await rows(A, `select id from public.transactions`)).length).toBe(2)
    expect(await rows(B, `select id from public.transactions`)).toEqual([])
    expect(await rows(B, `select id from public.accounts`)).toEqual([])
    expect(await rows(B, `select id from public.categories`)).toEqual([])
  })
  it('token da brapi de outra pessoa é invisível', async () => {
    expect(await rows(B, `select brapi_token from public.settings`)).toEqual([])
  })
  it('não cria linha em nome de outra pessoa', async () => {
    await denied(as(B, tx(92, A)))
  })
  it('não altera nem apaga dado alheio (afeta 0 linhas)', async () => {
    await as(B, `update public.transactions set amount_minor = 1 where id = '${id(10)}'`)
    await as(B, `delete from public.transactions where id = '${id(10)}'`)
    expect(await rows(A, `select amount_minor from public.transactions where id = '${id(10)}'`)).toEqual([{ amount_minor: 1000 }])
  })
  it('não "rouba" nem "doa" uma linha trocando o owner_id: o gatilho mantém o dono original', async () => {
    await as(A, `update public.transactions set owner_id = '${B}' where id = '${id(10)}'`)
    expect(await rows(A, `select owner_id from public.transactions where id = '${id(10)}'`)).toEqual([{ owner_id: A }])
    expect(await rows(B, `select id from public.transactions`)).toEqual([])
  })
  it('perfil de quem não divide grupo é invisível', async () => {
    expect((await rows(B, `select id from public.profiles`)).map((r) => r.id)).toEqual([B])
  })
})

describe('grupos com convite por e-mail', () => {
  const G = id(20)
  const OTHER = id(21)
  beforeAll(async () => {
    await as(A, `insert into public.groups (id, name, split_rule) values ('${G}', 'Casa', 'income_proportional')`)
    await as(A, `insert into public.group_members (group_id, profile_id, role, share_bps) values ('${G}', '${A}', 'owner', 10000)`)
    await as(C, `insert into public.groups (id, name, split_rule) values ('${OTHER}', 'Do Caio', 'custom')`)
    await as(C, `insert into public.group_members (group_id, profile_id, role, share_bps) values ('${OTHER}', '${C}', 'owner', 10000)`)
  })

  it('ninguém entra num grupo sozinho, nem como membro nem como dono', async () => {
    await denied(as(B, `insert into public.group_members (group_id, profile_id, role) values ('${G}', '${B}', 'member')`))
    await denied(as(B, `insert into public.group_members (group_id, profile_id, role) values ('${G}', '${B}', 'owner')`))
  })
  it('só o dono convida', async () => {
    await denied(as(B, `insert into public.group_invites (group_id, email) values ('${G}', 'beto@example.com')`))
    await as(A, `insert into public.group_invites (group_id, email) values ('${G}', 'beto@example.com')`)
  })
  it('convidado vê o convite com o nome do grupo; outros não', async () => {
    expect(await rows(B, `select group_name, invited_by_name from public.my_group_invites()`)).toEqual([{ group_name: 'Casa', invited_by_name: 'Ana' }])
    expect(await rows(C, `select * from public.my_group_invites()`)).toEqual([])
    expect(await rows(B, `select * from public.my_group_invites()`, [], 'aal1')).toEqual([])
  })
  it('convite só serve para o e-mail convidado', async () => {
    const [inv] = await rows(A, `select id from public.group_invites where group_id = '${G}'`)
    expect(await rows(C, `select id from public.group_invites`)).toEqual([])
    await denied(as(C, `select public.accept_group_invite($1)`, [inv.id]))
    await as(B, `select public.accept_group_invite($1)`, [inv.id])
    expect((await rows(B, `select profile_id from public.group_members where group_id = '${G}' order by role desc`)).length).toBe(2)
    expect(await rows(A, `select id from public.group_invites`)).toEqual([])
  })
  it('membro vê o perfil dos outros membros, não o de estranhos', async () => {
    expect((await rows(B, `select name from public.profiles order by name`)).map((r) => r.name)).toEqual(['Ana', 'Beto'])
  })
  it('conta compartilhada: membro vê a conta, seus lançamentos e a categoria usada; nada além', async () => {
    await as(A, `update public.accounts set shared_group_ids = '["${G}"]' where id = '${id(2)}'`)
    expect((await rows(B, `select name from public.accounts`)).map((r) => r.name)).toEqual(['Da casa'])
    expect((await rows(B, `select id from public.transactions`)).map((r) => r.id)).toEqual([id(11)])
    expect((await rows(B, `select name from public.categories`)).map((r) => r.name)).toEqual(['Mercado'])
  })
  it('membro não edita dado compartilhado de outro', async () => {
    await as(B, `update public.transactions set amount_minor = 1 where id = '${id(11)}'`)
    await as(B, `update public.accounts set name = 'hack' where id = '${id(2)}'`)
    expect(await rows(A, `select amount_minor from public.transactions where id = '${id(11)}'`)).toEqual([{ amount_minor: 1000 }])
    expect(await rows(A, `select name from public.accounts where id = '${id(2)}'`)).toEqual([{ name: 'Da casa' }])
  })
  it('não dá para empurrar dado para um grupo do qual não participo', async () => {
    await denied(as(B, tx(93, B, `group_id=${OTHER}`)))
    await denied(as(B, `insert into public.accounts (id, owner_id, name, type, currency, opening_balance_minor, opening_date, shared_group_ids)
      values ('${id(94)}', '${B}', 'x', 'checking', 'BRL', 0, '2026-01-01', '["${OTHER}"]')`))
    await denied(as(B, `insert into public.trips (id, owner_id, name, start_date, end_date, currency, budget_minor, group_id)
      values ('${id(95)}', '${B}', 'x', '2026-01-01', '2026-01-02', 'BRL', 0, '${OTHER}')`))
  })
  it('lançamento do membro marcado com o grupo aparece para o dono', async () => {
    await as(B, tx(30, B, `group_id=${G}`))
    expect((await rows(A, `select id from public.transactions where owner_id = '${B}'`)).map((r) => r.id)).toEqual([id(30)])
    expect(await rows(C, `select id from public.transactions`)).toEqual([])
  })
  it('viagem de grupo: membro vê a viagem e os lançamentos ligados a ela; viagem privada não pode ser usada por outro', async () => {
    await as(A, `insert into public.trips (id, owner_id, name, start_date, end_date, currency, budget_minor, group_id)
      values ('${id(40)}', '${A}', 'Praia', '2026-12-20', '2026-12-27', 'BRL', 500000, '${G}'),
             ('${id(41)}', '${A}', 'Particular', '2026-12-20', '2026-12-27', 'BRL', 0, null)`)
    await as(B, `insert into public.transactions (id, owner_id, kind, date, description, amount_minor, currency, trip_id)
      values ('${id(42)}', '${B}', 'expense', '2026-12-21', 'Pousada', 90000, 'BRL', '${id(40)}')`)
    expect((await rows(B, `select name from public.trips`)).map((r) => r.name)).toEqual(['Praia'])
    expect((await rows(A, `select id from public.transactions where trip_id = '${id(40)}'`)).map((r) => r.id)).toEqual([id(42)])
    await denied(as(B, `insert into public.transactions (id, owner_id, kind, date, description, amount_minor, currency, trip_id)
      values ('${id(43)}', '${B}', 'expense', '2026-12-21', 'x', 1, 'BRL', '${id(41)}')`))
    await denied(as(B, `insert into public.trip_expenses (id, owner_id, trip_id, description, amount_minor) values ('${id(44)}', '${B}', '${id(41)}', 'x', 1)`))
  })
  it('só o dono ajusta a divisão, e só a coluna share_bps', async () => {
    await as(B, `update public.group_members set share_bps = 9000 where profile_id = '${B}'`)
    expect(await rows(A, `select share_bps from public.group_members where profile_id = '${B}'`)).toEqual([{ share_bps: 0 }])
    await as(A, `update public.group_members set share_bps = 4000 where profile_id = '${B}'`)
    expect(await rows(A, `select share_bps from public.group_members where profile_id = '${B}'`)).toEqual([{ share_bps: 4000 }])
    await denied(as(A, `update public.group_members set profile_id = '${C}' where profile_id = '${B}'`))
  })
  it('membro não altera nem apaga o grupo', async () => {
    await as(B, `update public.groups set name = 'hack' where id = '${G}'`)
    await as(B, `delete from public.groups where id = '${G}'`)
    expect(await rows(A, `select name from public.groups where id = '${G}'`)).toEqual([{ name: 'Casa' }])
  })
  it('ao sair do grupo, o membro perde a visão compartilhada', async () => {
    await as(B, `delete from public.group_members where profile_id = '${B}' and group_id = '${G}'`)
    expect(await rows(B, `select id from public.accounts`)).toEqual([])
    expect((await rows(B, `select id from public.transactions order by id`)).map((r) => r.id)).toEqual([id(30), id(42)])
    expect(await rows(B, `select id from public.trips`)).toEqual([])
  })
})

describe('validação no banco (defesa em profundidade)', () => {
  it('rejeita valor zero ou negativo e texto gigante', async () => {
    await expect(as(A, `insert into public.transactions (id, owner_id, kind, date, description, amount_minor, currency) values ('${id(96)}', '${A}', 'expense', '2026-12-01', 'x', 0, 'BRL')`)).rejects.toThrow(/check/)
    await expect(as(A, `insert into public.transactions (id, owner_id, kind, date, description, amount_minor, currency) values ('${id(97)}', '${A}', 'expense', '2026-12-01', $1, 10, 'BRL')`, ['x'.repeat(500)])).rejects.toThrow(/check/)
  })
  it('updated_at e created_at são do servidor', async () => {
    await as(A, `update public.transactions set created_at = '2000-01-01', description = 'Compra 10b' where id = '${id(10)}'`)
    const [r] = await rows(A, `select created_at from public.transactions where id = '${id(10)}'`)
    expect(new Date(r.created_at as string).getFullYear()).toBeGreaterThan(2000)
  })
})

describe('excluir a própria conta (LGPD)', () => {
  it('apaga o usuário e tudo dele em cascata, sem tocar nos outros', async () => {
    await as(C, `select public.delete_my_account()`)
    expect((await db.query(`select count(*)::int as n from auth.users where id = $1`, [C])).rows).toEqual([{ n: 0 }])
    expect((await db.query(`select count(*)::int as n from public.groups where owner_id = $1`, [C])).rows).toEqual([{ n: 0 }])
    expect((await db.query(`select count(*)::int as n from public.transactions where owner_id = $1`, [A])).rows).toEqual([{ n: 2 }])
  })
})
