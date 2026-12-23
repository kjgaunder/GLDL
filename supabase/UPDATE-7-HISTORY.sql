-- GLDL history snapshots (Time Machine): paste all of this into Supabase → SQL Editor → New query → Run.
-- Run UPDATE-6-LIVE.sql first (it turns on pg_net and pg_cron and sets the league). Safe to run more than once.

-- GLDL history snapshots: once a day, save the league's rosters (with IR and taxi), traded draft picks and
-- league settings, so the Time Machine can show what the league looked like on any later date.
-- Uses pg_net and pg_cron (already turned on for GLDL LIVE). Read-only for everyone; nothing writes from the site.
create table if not exists public.history_snapshots (
  id bigserial primary key,
  league_id text not null,
  kind text not null check (kind in ('rosters', 'traded_picks', 'league')),
  taken_on date not null,
  taken_at timestamptz not null default now(),
  body jsonb not null,
  unique (league_id, kind, taken_on)
);
create index if not exists history_snapshots_lookup on public.history_snapshots (league_id, kind, taken_on);

create table if not exists public.history_requests (
  request_id bigint primary key,
  kind text not null check (kind in ('rosters', 'traded_picks', 'league')),
  league_id text not null,
  created_at timestamptz not null default now()
);

alter table public.history_snapshots enable row level security;
alter table public.history_requests enable row level security;
-- New Supabase projects don't let the website read a new table until it's allowed here.
grant select on public.history_snapshots to anon, authenticated;
drop policy if exists history_snapshots_read on public.history_snapshots;
create policy history_snapshots_read on public.history_snapshots for select using (true);
-- history_requests: no policies, so nobody outside the database can read or write it.

create or replace function public.history_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare
  lid text;
  r record;
  today date := (now() at time zone 'America/Detroit')::date;
begin
  select league_id into lid from public.live_config where id = 1;
  if lid is null then return; end if;
  -- 1) store answers (one per kind per day; a later answer the same day replaces the earlier one)
  for r in select q.request_id, q.kind, q.league_id, h.status_code, h.content
           from public.history_requests q join net._http_response h on h.id = q.request_id loop
    if r.status_code = 200 and r.content is not null then
      insert into public.history_snapshots (league_id, kind, taken_on, body) values (r.league_id, r.kind, today, r.content::jsonb)
        on conflict (league_id, kind, taken_on) do update set body = excluded.body, taken_at = now();
    end if;
    delete from public.history_requests where request_id = r.request_id;
  end loop;
  delete from public.history_requests where created_at < now() - interval '1 hour';
  -- 2) ask for anything not saved yet today
  if not exists (select 1 from public.history_snapshots where league_id = lid and kind = 'rosters' and taken_on = today)
     and not exists (select 1 from public.history_requests where kind = 'rosters') then
    insert into public.history_requests (request_id, kind, league_id) values (net.http_get('https://api.sleeper.app/v1/league/' || lid || '/rosters'), 'rosters', lid);
  end if;
  if not exists (select 1 from public.history_snapshots where league_id = lid and kind = 'traded_picks' and taken_on = today)
     and not exists (select 1 from public.history_requests where kind = 'traded_picks') then
    insert into public.history_requests (request_id, kind, league_id) values (net.http_get('https://api.sleeper.app/v1/league/' || lid || '/traded_picks'), 'traded_picks', lid);
  end if;
  if not exists (select 1 from public.history_snapshots where league_id = lid and kind = 'league' and taken_on = today)
     and not exists (select 1 from public.history_requests where kind = 'league') then
    insert into public.history_requests (request_id, kind, league_id) values (net.http_get('https://api.sleeper.app/v1/league/' || lid), 'league', lid);
  end if;
end $$;
revoke all on function public.history_tick() from public, anon, authenticated;

-- Check every 15 minutes; it only asks Sleeper when today's copy is missing (3 small requests a day).
select cron.unschedule('gldl-history-tick') where exists (select 1 from cron.job where jobname = 'gldl-history-tick');
select cron.schedule('gldl-history-tick', '*/15 * * * *', 'select public.history_tick()');
