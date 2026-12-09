-- Trilha · esquema inicial no Supabase (v1)
-- Como aplicar: painel do Supabase → SQL Editor → colar este arquivo inteiro → Run.
-- Idempotente só na criação: rode uma vez em um projeto vazio.
--
-- Princípios (System-Design §14, ADR-14):
--  1. RLS ligada em TODAS as tabelas; nenhuma política para o papel `anon`.
--  2. Toda política exige sessão com MFA (aal2): sem o segundo fator, o banco não devolve nem aceita nada.
--  3. Cada linha pertence a `owner_id = auth.uid()`; outra pessoa só LÊ o que foi compartilhado com um grupo
--     do qual ela é membro. Escrever em dado alheio é sempre negado.
--  4. Não dá para "empurrar" dado para um grupo do qual você não participa (checagem no WITH CHECK).
--  5. Funções auxiliares ficam no schema `app`, que não é exposto pela API REST.

begin;

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated;

-- ───────────────────────── funções base ─────────────────────────

-- Sessão com segundo fator verificado.
create or replace function app.mfa_ok() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
$$;

-- Usuário atual, mas só quando a sessão passou pelo MFA. Sem MFA → null → nenhuma política casa.
create or replace function app.uid() returns uuid
language sql stable set search_path = '' as $$
  select case when app.mfa_ok() then auth.uid() else null end
$$;

-- Atualiza updated_at e impede alterar id, owner_id e created_at.
create or replace function app.touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.id := old.id;
  new.created_at := old.created_at;
  if to_jsonb(old) ? 'owner_id' then
    new := jsonb_populate_record(new, jsonb_build_object('owner_id', to_jsonb(old) -> 'owner_id'));
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ───────────────────────── tabelas ─────────────────────────
-- Colunas espelham src/domain/schemas.ts (mesmos nomes, snake_case). Dinheiro em bigint (menor unidade).

create table public.profiles (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  base_currency text not null default 'BRL' check (base_currency ~ '^[A-Z]{3,5}$'),
  monthly_income_minor bigint not null default 0 check (monthly_income_minor >= 0)
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  split_rule text not null check (split_rule in ('income_proportional', 'custom')),
  monthly_budget_minor bigint not null default 0 check (monthly_budget_minor >= 0)
);

create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  group_id uuid not null references public.groups (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  share_bps integer not null default 0 check (share_bps between 0 and 10000),
  unique (group_id, profile_id)
);

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  group_id uuid not null references public.groups (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  invited_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  unique (group_id, email)
);

create table public.accounts (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  type text not null check (type in ('checking', 'savings', 'wallet', 'brokerage', 'meal_voucher', 'food_voucher')),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  opening_balance_minor bigint not null,
  opening_date date not null,
  institution text check (char_length(institution) <= 60),
  archived boolean not null default false,
  shared_group_ids jsonb not null default '[]' check (jsonb_typeof(shared_group_ids) = 'array' and jsonb_array_length(shared_group_ids) <= 20)
);

create table public.cards (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  institution text check (char_length(institution) <= 60),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  limit_minor bigint not null check (limit_minor >= 0),
  closing_day integer not null check (closing_day between 1 and 31),
  due_day integer not null check (due_day between 1 and 31),
  payment_account_id uuid,
  archived boolean not null default false
);

create table public.categories (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind text not null check (kind in ('income', 'expense')),
  parent_id uuid,
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null check (char_length(icon) between 1 and 40)
);

create table public.trips (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  destination text not null default '' check (char_length(destination) <= 80),
  start_date date not null,
  end_date date not null,
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  budget_minor bigint not null check (budget_minor >= 0),
  group_id uuid references public.groups (id) on delete set null
);

create table public.transactions (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null check (kind in ('expense', 'income', 'transfer')),
  status text not null default 'done' check (status in ('done', 'planned')),
  date date not null,
  description text not null check (char_length(btrim(description)) between 1 and 120),
  amount_minor bigint not null check (amount_minor >= 1),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  fx_to_brl_micros bigint check (fx_to_brl_micros > 0),
  account_id uuid,
  card_id uuid,
  invoice_month text check (invoice_month ~ '^\d{4}-\d{2}$'),
  to_account_id uuid,
  to_amount_minor bigint,
  to_card_id uuid,
  to_goal_id uuid,
  from_goal_id uuid,
  category_id uuid,
  installment jsonb check (installment is null or jsonb_typeof(installment) = 'object'),
  recurrence_id uuid,
  debt_id uuid,
  asset_trade_id uuid,
  trip_id uuid,
  group_id uuid references public.groups (id) on delete set null,
  import_id text check (char_length(import_id) <= 200),
  notes text not null default '' check (char_length(notes) <= 500)
);

create table public.recurrences (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null check (kind in ('expense', 'income')),
  description text not null check (char_length(btrim(description)) between 1 and 120),
  amount_minor bigint not null check (amount_minor >= 1),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  account_id uuid,
  card_id uuid,
  category_id uuid,
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  start_date date not null,
  end_date date,
  is_subscription boolean not null default false,
  group_id uuid references public.groups (id) on delete set null,
  active boolean not null default true,
  skipped_dates jsonb not null default '[]' check (jsonb_typeof(skipped_dates) = 'array')
);

create table public.budgets (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  category_id uuid not null,
  planned_minor bigint not null check (planned_minor >= 0)
);

create table public.goals (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  target_minor bigint not null check (target_minor >= 1),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  due_date date,
  account_id uuid,
  color text not null default '#047857' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  archived boolean not null default false
);

create table public.debts (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  principal_minor bigint not null check (principal_minor >= 1),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  monthly_rate_ppm integer not null check (monthly_rate_ppm between 0 and 1000000),
  installments integer not null check (installments between 1 and 600),
  system text not null check (system in ('price', 'sac')),
  first_due_date date not null,
  account_id uuid,
  category_id uuid,
  extra_payments jsonb not null default '[]' check (jsonb_typeof(extra_payments) = 'array'),
  paid_before integer not null default 0 check (paid_before >= 0)
);

create table public.assets (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  ticker text not null default '' check (char_length(ticker) <= 20),
  asset_class text not null check (asset_class in ('fixed_income', 'stock', 'reit', 'etf', 'bdr', 'crypto', 'fund', 'international')),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  broker_account_id uuid,
  fixed_index text check (fixed_index in ('cdi', 'pre', 'ipca', 'selic')),
  fixed_rate_ppm integer check (fixed_rate_ppm >= 0),
  price_micros bigint check (price_micros >= 0),
  price_date date,
  price_source text check (price_source in ('manual', 'api')),
  archived boolean not null default false
);

create table public.asset_trades (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  asset_id uuid not null,
  kind text not null check (kind in ('buy', 'sell', 'income')),
  date date not null,
  quantity_e8 bigint not null default 0 check (quantity_e8 >= 0),
  amount_minor bigint not null check (amount_minor >= 1),
  income_type text check (income_type in ('dividend', 'jcp', 'reit_income', 'interest'))
);

create table public.wish_lists (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  group_id uuid references public.groups (id) on delete set null
);

create table public.wish_items (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  list_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  price_minor bigint not null check (price_minor >= 1),
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  link text not null default '' check (char_length(link) <= 500),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  installments integer not null default 1 check (installments between 1 and 48),
  purchased boolean not null default false
);

create table public.scenarios (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  adjustments jsonb not null default '[]' check (jsonb_typeof(adjustments) = 'array' and jsonb_array_length(adjustments) <= 200)
);

create table public.trip_expenses (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  description text not null check (char_length(btrim(description)) between 1 and 120),
  amount_minor bigint not null check (amount_minor >= 1),
  category_id uuid,
  date date,
  transaction_ids jsonb not null default '[]' check (jsonb_typeof(transaction_ids) = 'array')
);

-- Câmbio é por usuário na nuvem (no MVP local era compartilhado entre perfis): ninguém grava cotação que outro lê.
create table public.fx_rates (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  date date not null,
  currency text not null check (currency ~ '^[A-Z]{3,5}$'),
  brl_micros bigint not null check (brl_micros > 0),
  source text not null check (source in ('manual', 'api'))
);

create table public.import_profiles (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  date_column text not null check (char_length(date_column) <= 120),
  description_column text not null check (char_length(description_column) <= 120),
  amount_column text not null check (char_length(amount_column) <= 120),
  date_format text not null check (date_format in ('dd/MM/yyyy', 'yyyy-MM-dd', 'MM/dd/yyyy', 'dd/MM/yy')),
  invert_sign boolean not null default false
);

create table public.settings (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cdi_annual_ppm integer not null default 106500 check (cdi_annual_ppm >= 0),
  ipca_annual_ppm integer not null default 45000 check (ipca_annual_ppm >= 0),
  selic_annual_ppm integer not null default 107500 check (selic_annual_ppm >= 0),
  indexes_source text not null default 'manual' check (indexes_source in ('manual', 'bcb')),
  indexes_fetched_on date,
  indexes_ref jsonb check (indexes_ref is null or jsonb_typeof(indexes_ref) = 'object'),
  brapi_token text not null default '' check (char_length(brapi_token) <= 200)
);

-- ───────────────────────── índices ─────────────────────────
create index on public.groups (owner_id);
create index on public.group_members (profile_id);
create index on public.group_invites (email);
create index on public.accounts (owner_id);
create index on public.accounts using gin (shared_group_ids);
create index on public.cards (owner_id);
create index on public.categories (owner_id);
create index on public.trips (owner_id);
create index on public.trips (group_id);
create index on public.transactions (owner_id, date);
create index on public.transactions (group_id);
create index on public.transactions (account_id);
create index on public.transactions (to_account_id);
create index on public.transactions (category_id);
create index on public.transactions (recurrence_id, date);
create index on public.recurrences (owner_id);
create index on public.budgets (owner_id, month);
create index on public.goals (owner_id);
create index on public.debts (owner_id);
create index on public.assets (owner_id);
create index on public.asset_trades (owner_id);
create index on public.wish_lists (owner_id);
create index on public.wish_items (owner_id);
create index on public.scenarios (owner_id);
create index on public.trip_expenses (owner_id);
create index on public.trip_expenses (trip_id);
create index on public.fx_rates (owner_id);
create index on public.import_profiles (owner_id);
create unique index on public.settings (owner_id);

-- ───────────────────────── funções de visibilidade ─────────────────────────
-- SECURITY DEFINER para não depender (nem disparar) as próprias políticas; sempre amarradas a app.uid().

create or replace function app.is_member(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select gid is not null and app.uid() is not null and exists (
    select 1 from public.group_members m where m.group_id = gid and m.profile_id = app.uid()
  )
$$;

create or replace function app.owns_group(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select gid is not null and app.uid() is not null and exists (
    select 1 from public.groups g where g.id = gid and g.owner_id = app.uid()
  )
$$;

-- Todos os grupos da lista são grupos dos quais eu participo (para gravar shared_group_ids).
create or replace function app.all_my_groups(ids jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select jsonb_typeof(ids) = 'array' and not exists (
    select 1 from jsonb_array_elements_text(ids) e
    where e.value !~ '^[0-9a-fA-F-]{36}$' or not app.is_member(e.value::uuid)
  )
$$;

-- Algum grupo da lista é meu (para LER contas compartilhadas).
create or replace function app.any_my_group(ids jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.uid() is not null and jsonb_typeof(ids) = 'array' and exists (
    select 1 from jsonb_array_elements_text(ids) e
    join public.group_members m on m.group_id::text = e.value and m.profile_id = app.uid()
  )
$$;

create or replace function app.account_shared_with_me(acc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select acc is not null and exists (
    select 1 from public.accounts a where a.id = acc and app.any_my_group(a.shared_group_ids)
  )
$$;

create or replace function app.trip_visible(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select tid is not null and app.uid() is not null and exists (
    select 1 from public.trips t where t.id = tid and (t.owner_id = app.uid() or app.is_member(t.group_id))
  )
$$;

-- Lançamento de outra pessoa visível para mim: marcado com um grupo meu, numa conta compartilhada comigo ou numa
-- viagem que eu vejo (só dá para ligar um lançamento a uma viagem visível ao autor, ver t_insert).
create or replace function app.tx_shared(t public.transactions) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_member(t.group_id) or app.account_shared_with_me(t.account_id) or app.account_shared_with_me(t.to_account_id)
    or app.trip_visible(t.trip_id)
$$;

-- Categoria alheia só aparece se algum lançamento ou gasto de viagem visível para mim a usa (só nome, cor e ícone).
create or replace function app.category_visible(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.uid() is not null and (
    exists (select 1 from public.transactions t where t.category_id = cid and t.owner_id <> app.uid() and app.tx_shared(t))
    or exists (select 1 from public.trip_expenses e where e.category_id = cid and e.owner_id <> app.uid() and app.trip_visible(e.trip_id))
  )
$$;

-- Perfis com quem divido algum grupo (nome e renda, usados na divisão proporcional).
create or replace function app.shares_group_with(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.uid() is not null and exists (
    select 1 from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.profile_id = app.uid() and theirs.profile_id = pid
  )
$$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated;

-- ───────────────────────── RLS ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'profiles','groups','group_members','group_invites','accounts','cards','categories','trips','transactions',
    'recurrences','budgets','goals','debts','assets','asset_trades','wish_lists','wish_items','scenarios',
    'trip_expenses','fx_rates','import_profiles','settings'
  ] loop
    -- Sem FORCE: as funções SECURITY DEFINER (dono das tabelas) precisam ler group_members sem cair nas
    -- próprias políticas (evita recursão). Os papéis do app (authenticated) nunca são donos: a RLS vale sempre.
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;

  -- Tabelas "só do dono": ler, criar, alterar e apagar apenas as próprias linhas.
  foreach t in array array[
    'cards','budgets','goals','debts','assets','asset_trades','wish_items','scenarios','fx_rates','import_profiles','settings'
  ] loop
    execute format('create policy owner_select on public.%I for select to authenticated using (owner_id = app.uid())', t);
    execute format('create policy owner_insert on public.%I for insert to authenticated with check (owner_id = app.uid())', t);
    execute format('create policy owner_update on public.%I for update to authenticated using (owner_id = app.uid()) with check (owner_id = app.uid())', t);
    execute format('create policy owner_delete on public.%I for delete to authenticated using (owner_id = app.uid())', t);
  end loop;

  -- Gatilho de updated_at em todas as tabelas com essa coluna.
  foreach t in array array[
    'profiles','groups','group_members','accounts','cards','categories','trips','transactions','recurrences','budgets',
    'goals','debts','assets','asset_trades','wish_lists','wish_items','scenarios','trip_expenses','fx_rates',
    'import_profiles','settings'
  ] loop
    execute format('create trigger touch before update on public.%I for each row execute function app.touch()', t);
  end loop;
end $$;

-- profiles: o meu; e, só para leitura, o de quem divide grupo comigo.
create policy own_select on public.profiles for select to authenticated using (id = app.uid() or app.shares_group_with(id));
create policy own_insert on public.profiles for insert to authenticated with check (id = app.uid());
create policy own_update on public.profiles for update to authenticated using (id = app.uid()) with check (id = app.uid());
create policy own_delete on public.profiles for delete to authenticated using (id = app.uid());

-- groups: dono gerencia; membros só leem.
create policy g_select on public.groups for select to authenticated using (owner_id = app.uid() or app.is_member(id));
create policy g_insert on public.groups for insert to authenticated with check (owner_id = app.uid());
create policy g_update on public.groups for update to authenticated using (owner_id = app.uid()) with check (owner_id = app.uid());
create policy g_delete on public.groups for delete to authenticated using (owner_id = app.uid());

-- group_members: membros veem o grupo; o dono se adiciona ao criar; outros entram só pelo convite (RPC);
-- o dono ajusta a divisão (só share_bps, ver grants abaixo); qualquer um pode sair; o dono pode remover.
create policy gm_select on public.group_members for select to authenticated using (app.is_member(group_id) or profile_id = app.uid());
create policy gm_insert on public.group_members for insert to authenticated
  with check (profile_id = app.uid() and role = 'owner' and app.owns_group(group_id));
create policy gm_update on public.group_members for update to authenticated using (app.owns_group(group_id)) with check (app.owns_group(group_id));
create policy gm_delete on public.group_members for delete to authenticated using (profile_id = app.uid() or app.owns_group(group_id));
revoke update on public.group_members from authenticated;
grant update (share_bps) on public.group_members to authenticated;

-- group_invites: o dono convida e cancela; o convidado (mesmo e-mail confirmado da sessão) vê e recusa.
create policy gi_select on public.group_invites for select to authenticated
  using (app.owns_group(group_id) or (app.uid() is not null and email = lower(auth.jwt() ->> 'email')));
create policy gi_insert on public.group_invites for insert to authenticated with check (app.owns_group(group_id) and invited_by = app.uid());
create policy gi_delete on public.group_invites for delete to authenticated
  using (app.owns_group(group_id) or (app.uid() is not null and email = lower(auth.jwt() ->> 'email')));
revoke update on public.group_invites from authenticated;

-- accounts: minhas; e as compartilhadas com um grupo meu (só leitura). Só compartilho com grupos dos quais participo.
create policy a_select on public.accounts for select to authenticated using (owner_id = app.uid() or app.any_my_group(shared_group_ids));
create policy a_insert on public.accounts for insert to authenticated with check (owner_id = app.uid() and app.all_my_groups(shared_group_ids));
create policy a_update on public.accounts for update to authenticated using (owner_id = app.uid())
  with check (owner_id = app.uid() and app.all_my_groups(shared_group_ids));
create policy a_delete on public.accounts for delete to authenticated using (owner_id = app.uid());

-- transactions: minhas; e as compartilhadas (grupo meu ou conta compartilhada comigo), só leitura.
create policy t_select on public.transactions for select to authenticated using (owner_id = app.uid() or app.tx_shared(transactions));
create policy t_insert on public.transactions for insert to authenticated with check (
  owner_id = app.uid() and (group_id is null or app.is_member(group_id)) and (trip_id is null or app.trip_visible(trip_id)));
create policy t_update on public.transactions for update to authenticated using (owner_id = app.uid()) with check (
  owner_id = app.uid() and (group_id is null or app.is_member(group_id)) and (trip_id is null or app.trip_visible(trip_id)));
create policy t_delete on public.transactions for delete to authenticated using (owner_id = app.uid());

-- categories: minhas; de outros, só as usadas em algo compartilhado comigo.
create policy c_select on public.categories for select to authenticated using (owner_id = app.uid() or app.category_visible(id));
create policy c_insert on public.categories for insert to authenticated with check (owner_id = app.uid());
create policy c_update on public.categories for update to authenticated using (owner_id = app.uid()) with check (owner_id = app.uid());
create policy c_delete on public.categories for delete to authenticated using (owner_id = app.uid());

-- trips: minhas; as de grupos meus, só leitura.
create policy tr_select on public.trips for select to authenticated using (owner_id = app.uid() or app.is_member(group_id));
create policy tr_insert on public.trips for insert to authenticated with check (owner_id = app.uid() and (group_id is null or app.is_member(group_id)));
create policy tr_update on public.trips for update to authenticated using (owner_id = app.uid())
  with check (owner_id = app.uid() and (group_id is null or app.is_member(group_id)));
create policy tr_delete on public.trips for delete to authenticated using (owner_id = app.uid());

-- trip_expenses: as minhas, em viagens que eu vejo; as de outros membros em viagens de grupo, só leitura.
create policy te_select on public.trip_expenses for select to authenticated using (owner_id = app.uid() or app.trip_visible(trip_id));
create policy te_insert on public.trip_expenses for insert to authenticated with check (owner_id = app.uid() and app.trip_visible(trip_id));
create policy te_update on public.trip_expenses for update to authenticated using (owner_id = app.uid())
  with check (owner_id = app.uid() and app.trip_visible(trip_id));
create policy te_delete on public.trip_expenses for delete to authenticated using (owner_id = app.uid());

-- recurrences e wish_lists: só do dono; o group_id gravado precisa ser de um grupo meu.
create policy r_select on public.recurrences for select to authenticated using (owner_id = app.uid());
create policy r_insert on public.recurrences for insert to authenticated with check (owner_id = app.uid() and (group_id is null or app.is_member(group_id)));
create policy r_update on public.recurrences for update to authenticated using (owner_id = app.uid())
  with check (owner_id = app.uid() and (group_id is null or app.is_member(group_id)));
create policy r_delete on public.recurrences for delete to authenticated using (owner_id = app.uid());

create policy w_select on public.wish_lists for select to authenticated using (owner_id = app.uid());
create policy w_insert on public.wish_lists for insert to authenticated with check (owner_id = app.uid() and (group_id is null or app.is_member(group_id)));
create policy w_update on public.wish_lists for update to authenticated using (owner_id = app.uid())
  with check (owner_id = app.uid() and (group_id is null or app.is_member(group_id)));
create policy w_delete on public.wish_lists for delete to authenticated using (owner_id = app.uid());

-- ───────────────────────── RPCs ─────────────────────────

-- Aceitar convite: só quem tem o e-mail convidado (confirmado, sessão com MFA) entra no grupo.
create or replace function public.accept_group_invite(invite_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv public.group_invites;
begin
  if app.uid() is null then raise exception 'mfa_required' using errcode = '42501'; end if;
  select * into inv from public.group_invites where id = invite_id;
  if inv.id is null or inv.email <> lower(auth.jwt() ->> 'email') then
    raise exception 'invite_not_found' using errcode = '42501';
  end if;
  if (select email_confirmed_at from auth.users where id = app.uid()) is null then
    raise exception 'email_not_confirmed' using errcode = '42501';
  end if;
  insert into public.group_members (group_id, profile_id, role, share_bps)
  values (inv.group_id, app.uid(), 'member', 0)
  on conflict (group_id, profile_id) do nothing;
  delete from public.group_invites where id = inv.id;
  return inv.group_id;
end $$;

-- Convites para o meu e-mail, com o nome do grupo e de quem convidou (o convidado ainda não lê a tabela groups).
create or replace function public.my_group_invites()
returns table (id uuid, group_id uuid, group_name text, invited_by_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, i.group_id, g.name, p.name, i.created_at
  from public.group_invites i
  join public.groups g on g.id = i.group_id
  join public.profiles p on p.id = i.invited_by
  where app.uid() is not null and i.email = lower(auth.jwt() ->> 'email')
  order by i.created_at
$$;

-- Excluir a própria conta (LGPD): apaga o usuário; o resto sai em cascata (profiles → todas as tabelas).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if app.uid() is null then raise exception 'mfa_required' using errcode = '42501'; end if;
  delete from auth.users where id = app.uid();
end $$;

revoke all on function public.accept_group_invite(uuid) from public, anon;
revoke all on function public.my_group_invites() from public, anon;
grant execute on function public.my_group_invites() to authenticated;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.accept_group_invite(uuid) to authenticated;
grant execute on function public.delete_my_account() to authenticated;

commit;
