-- Uma recorrência gera no máximo um lançamento por data.
--
-- Antes, a sincronização (useRecurrenceSync) só conferia no navegador se a ocorrência já existia. Duas abas ou
-- dois aparelhos abertos ao mesmo tempo gravavam a mesma ocorrência duas vezes. Agora quem decide é o banco:
-- a restrição única abaixo e o app grava com INSERT ... ON CONFLICT DO NOTHING.
--
-- Como aplicar: SQL Editor do Supabase → colar este arquivo inteiro → Run. Pode rodar de novo sem efeito.
-- Lançamentos sem recurrence_id não são afetados (no Postgres, NULL nunca conflita numa chave única).

begin;

-- 1. Apaga as cópias, deixando um lançamento por (recurrence_id, date).
with ranked as (
  select
    id,
    row_number() over (
      partition by recurrence_id, date
      order by
        -- A primeira da ordem fica: a já confirmada, depois a editada por último, depois a mais antiga.
        (status = 'done') desc,
        updated_at desc,
        created_at,
        id
    ) as n
  from public.transactions
  where recurrence_id is not null
)
delete from public.transactions t
using ranked r
where t.id = r.id and r.n > 1;

-- 2. Troca o índice comum pela restrição única (que já serve de índice para as mesmas consultas).
drop index if exists public.transactions_recurrence_id_date_idx;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_recurrence_occurrence_key') then
    alter table public.transactions
      add constraint transactions_recurrence_occurrence_key unique (recurrence_id, date);
  end if;
end $$;

commit;
