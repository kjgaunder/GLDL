-- GLDL update 9: untradeables. Paste all of this into Supabase → SQL Editor → New query → Run.
-- Run UPDATE-8-AWARDS-PICKS-ALERTS.sql first (it made the trade block). Safe to run more than once.

-- GLDL update 9 (Dec 2026): each team can mark up to 10 players it will not trade, next to its trade block.
-- Adds one column to the trade block and replaces the one function that saves a block. No existing data changes:
-- every block already saved keeps its players, wants, picks setting and note, with an empty not-for-trade list.

alter table public.trade_block add column if not exists keeping jsonb not null default '[]'::jsonb;
alter table public.trade_block drop constraint if exists trade_block_keeping_check;
alter table public.trade_block add constraint trade_block_keeping_check check (jsonb_typeof(keeping) = 'array' and jsonb_array_length(keeping) <= 10);

-- Save a team's block and its not-for-trade list together. p_keeping null means "leave that list as it is", which is
-- what the four-value version below passes, so a phone still showing the older site can't wipe the list.
create or replace function public.set_trade_block(p_offering jsonb, p_wants jsonb, p_picks boolean, p_note text, p_keeping jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; x jsonb; o jsonb := coalesce(p_offering, '[]'::jsonb); w jsonb := coalesce(p_wants, '[]'::jsonb); k jsonb;
begin
  m := public.current_member();
  if m.id is null then raise exception 'Sign in to edit your trade block' using errcode = '42501'; end if;
  if jsonb_typeof(o) <> 'array' or jsonb_array_length(o) > 20 then raise exception 'List up to 20 players'; end if;
  if jsonb_typeof(w) <> 'array' or jsonb_array_length(w) > 10 then raise exception 'Too many wants'; end if;
  for x in select value from jsonb_array_elements(o) loop
    if jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^([0-9]{1,8}|[A-Z]{2,3})$' then raise exception 'That isn''t a player'; end if;
  end loop;
  for x in select value from jsonb_array_elements(w) loop
    if jsonb_typeof(x) <> 'string' or (x #>> '{}') not in ('QB', 'RB', 'WR', 'TE', 'K', 'DEF', 'Picks', 'Youth', 'Win now', 'Depth') then raise exception 'Unknown want'; end if;
  end loop;
  if length(coalesce(p_note, '')) > 280 then raise exception 'Keep the note under 280 characters'; end if;

  if p_keeping is null then
    -- the older site: keep the saved list, minus anyone it has just put on the block
    select coalesce(jsonb_agg(e.value), '[]'::jsonb) into k
      from public.trade_block b, jsonb_array_elements(b.keeping) e where b.team_id = m.team_id and not o @> jsonb_build_array(e.value);
    k := coalesce(k, '[]'::jsonb);
  else
    k := p_keeping;
    if jsonb_typeof(k) <> 'array' or jsonb_array_length(k) > 10 then raise exception 'Mark up to 10 players not for trade'; end if;
    for x in select value from jsonb_array_elements(k) loop
      if jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^([0-9]{1,8}|[A-Z]{2,3})$' then raise exception 'That isn''t a player'; end if;
      if o @> jsonb_build_array(x) then raise exception 'A player can''t be on the block and not for trade at once'; end if;
    end loop;
  end if;

  if jsonb_array_length(o) = 0 and jsonb_array_length(w) = 0 and jsonb_array_length(k) = 0 and not coalesce(p_picks, false) and trim(coalesce(p_note, '')) = '' then
    delete from public.trade_block where team_id = m.team_id; -- nothing listed at all is no block
    return;
  end if;
  insert into public.trade_block (team_id, offering, wants, picks, note, keeping, updated_by, updated_at)
  values (m.team_id, o, w, coalesce(p_picks, false), nullif(trim(coalesce(p_note, '')), ''), k, m.id, now())
  on conflict (team_id) do update set offering = excluded.offering, wants = excluded.wants, picks = excluded.picks, note = excluded.note, keeping = excluded.keeping, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- The four-value version the site used before this update, kept so it still works.
create or replace function public.set_trade_block(p_offering jsonb, p_wants jsonb, p_picks boolean, p_note text) returns void
language sql security definer set search_path = public, extensions as $$
  select public.set_trade_block(p_offering, p_wants, p_picks, p_note, null::jsonb);
$$;

revoke all on function public.set_trade_block(jsonb, jsonb, boolean, text, jsonb), public.set_trade_block(jsonb, jsonb, boolean, text) from public, anon, authenticated;
grant execute on function public.set_trade_block(jsonb, jsonb, boolean, text, jsonb), public.set_trade_block(jsonb, jsonb, boolean, text) to authenticated;
notify pgrst, 'reload schema';
