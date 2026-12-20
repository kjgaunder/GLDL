-- GLDL update 4. For the live project that already ran SETUP.sql and UPDATE-3.sql.
-- Supabase → SQL Editor → New query → paste this whole file → Run. Safe to run more than once. Changes no existing data.
-- Adds: daily player value snapshots (history charts and 30-day risers/fallers).

-- GLDL update 4: daily player value snapshots (valuation model v2). Additive; safe to run more than once.
-- A signed-in member's browser saves the day's values the first time anyone opens a values page that day.
-- Rows are never updated or deleted, so history stays intact; each row records the model version.

create table if not exists public.value_snapshots (
  day date not null,
  pid text not null,
  model text not null,
  win int not null check (win between 0 and 10000),
  dyn int not null check (dyn between 0 and 10000),
  trade int not null check (trade between 0 and 10000),
  rank int,
  pos_rank int,
  conf text,
  created_at timestamptz not null default now(),
  primary key (day, pid, model)
);
alter table public.value_snapshots enable row level security; -- no policies: read and write through functions only

-- Save one day's snapshot. Only today's date (league time) is accepted, so nobody can rewrite the past.
create or replace function public.save_value_snapshot(p_model text, p_rows jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; d date := (now() at time zone 'America/Detroit')::date; n int;
begin
  m := public.require_member();
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 1500 then raise exception 'Send an array of at most 1,500 players'; end if;
  insert into public.value_snapshots (day, pid, model, win, dyn, trade, rank, pos_rank, conf)
  select d, r->>'pid', left(p_model, 20), (r->>'win')::int, (r->>'dyn')::int, (r->>'trade')::int, nullif(r->>'rank', '')::int, nullif(r->>'pos_rank', '')::int, left(r->>'conf', 12)
  from jsonb_array_elements(p_rows) r
  where r->>'pid' is not null
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.snapshot_exists(p_model text) returns boolean
language sql security definer set search_path = public as $$
  select exists (select 1 from public.value_snapshots where day = (now() at time zone 'America/Detroit')::date and model = p_model);
$$;

create or replace function public.value_history(p_pid text) returns setof public.value_snapshots
language sql security definer set search_path = public as $$
  select * from public.value_snapshots where pid = p_pid order by day, model;
$$;

-- Trade value now versus the closest snapshot at least p_days ago, same model version only.
create or replace function public.value_changes(p_days int, p_model text) returns table (pid text, trade_now int, trade_then int, day_then date)
language sql security definer set search_path = public as $$
  with latest as (select distinct on (pid) pid, trade, day from public.value_snapshots where model = p_model order by pid, day desc),
  past as (select distinct on (pid) pid, trade, day from public.value_snapshots where model = p_model and day <= (now() at time zone 'America/Detroit')::date - p_days order by pid, day desc)
  select l.pid, l.trade, p.trade, p.day from latest l join past p using (pid);
$$;

revoke all on function public.save_value_snapshot(text, jsonb) from public;
revoke all on function public.snapshot_exists(text) from public;
revoke all on function public.value_history(text) from public;
revoke all on function public.value_changes(int, text) from public;
grant execute on function public.save_value_snapshot(text, jsonb) to authenticated;
grant execute on function public.snapshot_exists(text) to authenticated;
grant execute on function public.value_history(text) to authenticated;
grant execute on function public.value_changes(int, text) to authenticated;
