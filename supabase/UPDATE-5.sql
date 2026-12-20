-- Update 5: rebuilt past player values (GLDL model only, no outside market), saved by an official from the
-- Official panel. Rows land on the week's own date with a model name starting "rebuilt-", so they never mix with
-- the live daily snapshots and can be removed together if the model changes.
create or replace function public.save_rebuilt_snapshot(p_day date, p_model text, p_rows jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  perform public.require_official();
  if p_model not like 'rebuilt-%' then raise exception 'Rebuilt values must use a model name starting with rebuilt-'; end if;
  if p_day < date '2022-08-01' or p_day > (now() at time zone 'America/Detroit')::date then raise exception 'Day out of range'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 1500 then raise exception 'Send an array of at most 1,500 players'; end if;
  insert into public.value_snapshots (day, pid, model, win, dyn, trade, rank, pos_rank, conf)
  select p_day, r->>'pid', left(p_model, 20), (r->>'win')::int, (r->>'dyn')::int, (r->>'trade')::int, nullif(r->>'rank', '')::int, nullif(r->>'pos_rank', '')::int, left(r->>'conf', 12)
  from jsonb_array_elements(p_rows) r
  where r->>'pid' is not null
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.rebuilt_days(p_model text) returns setof date
language sql security definer set search_path = public as $$
  select distinct day from public.value_snapshots where model = p_model order by day;
$$;

revoke all on function public.save_rebuilt_snapshot(date, text, jsonb) from public;
revoke all on function public.rebuilt_days(text) from public;
grant execute on function public.save_rebuilt_snapshot(date, text, jsonb) to authenticated;
grant execute on function public.rebuilt_days(text) to authenticated;
