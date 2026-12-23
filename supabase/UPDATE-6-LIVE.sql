-- GLDL LIVE setup: paste all of this into Supabase → SQL Editor → New query → Run. Safe to run more than once.
-- GLDL LIVE collector. Runs inside Supabase every 30 seconds with pg_cron and pg_net (both free).
-- During live windows it asks Sleeper for the current week's matchups and stores a compact snapshot only when
-- something changed. The website reads these snapshots; nobody's browser has to stay open.
-- No secret key is involved: Sleeper is public and read-only, and only this database writes the tables.

create extension if not exists pg_net;
create extension if not exists pg_cron;

create table if not exists public.live_config (
  id int primary key default 1 check (id = 1),
  league_id text not null,
  season text,
  week int,
  season_type text,
  force_until timestamptz,          -- officials can switch collection on outside the normal windows
  state_checked_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.live_config add column if not exists prev_checked_at timestamptz; -- score corrections: last re-check of last week

create table if not exists public.live_snapshots (
  id bigserial primary key,
  league_id text not null,
  week int not null,
  taken_at timestamptz not null default now(),
  digest text not null,
  body jsonb not null
);
create index if not exists live_snapshots_week on public.live_snapshots (league_id, week, taken_at);

create table if not exists public.live_requests (
  request_id bigint primary key,
  kind text not null check (kind in ('state', 'matchups')),
  week int,
  created_at timestamptz not null default now()
);

alter table public.live_config enable row level security;
alter table public.live_snapshots enable row level security;
alter table public.live_requests enable row level security;
drop policy if exists live_config_read on public.live_config;
drop policy if exists live_snapshots_read on public.live_snapshots;
create policy live_config_read on public.live_config for select using (true);
create policy live_snapshots_read on public.live_snapshots for select using (true);
-- live_requests: no policies, so nobody outside the database can read or write it.
-- New Supabase projects don't let the website read a new table until it's allowed here.
grant select on public.live_config, public.live_snapshots to anon, authenticated;

-- Live windows: September through January, noon to 12:30 AM Eastern, every day (covers Thursday, Saturday,
-- holiday and Monday games). Outside them nothing is requested at all.
create or replace function public.live_in_window(t timestamptz default now()) returns boolean
language sql stable as $$
  select extract(month from (t at time zone 'America/Detroit')) in (9, 10, 11, 12, 1)
     and (extract(hour from (t at time zone 'America/Detroit')) >= 12
          or (extract(hour from (t at time zone 'America/Detroit')) = 0 and extract(minute from (t at time zone 'America/Detroit')) < 30));
$$;

create or replace function public.live_tick() returns void
language plpgsql security definer set search_path = public, net as $$
declare
  cfg public.live_config;
  r record;
  body jsonb;
  dig text;
  last_dig text;
begin
  select * into cfg from public.live_config where id = 1;
  if cfg is null then return; end if;

  -- 1) take in answers to earlier requests
  for r in select q.request_id, q.kind, q.week, h.status_code, h.content
           from public.live_requests q join net._http_response h on h.id = q.request_id loop
    if r.status_code = 200 and r.content is not null then
      if r.kind = 'state' then
        update public.live_config set season = (r.content::jsonb ->> 'league_season'),
          week = nullif((r.content::jsonb ->> 'week'), '')::int, season_type = r.content::jsonb ->> 'season_type',
          state_checked_at = now(), updated_at = now() where id = 1;
      elsif r.kind = 'matchups' and jsonb_typeof(r.content::jsonb) = 'array' then
        select coalesce(jsonb_agg(jsonb_build_object(
                 'r', m -> 'roster_id', 'm', nullif(m -> 'matchup_id', 'null'::jsonb),
                 'p', coalesce(nullif(m -> 'custom_points', 'null'::jsonb), nullif(m -> 'points', 'null'::jsonb), '0'::jsonb),
                 's', coalesce(nullif(m -> 'starters', 'null'::jsonb), '[]'::jsonb), 'pp', coalesce(nullif(m -> 'players_points', 'null'::jsonb), '{}'::jsonb)) order by (m ->> 'roster_id')::int), '[]'::jsonb)
          into body from jsonb_array_elements(r.content::jsonb) m;
        dig := md5(body::text);
        select s.digest into last_dig from public.live_snapshots s where s.league_id = cfg.league_id and s.week = r.week order by s.taken_at desc limit 1;
        if last_dig is distinct from dig then
          insert into public.live_snapshots (league_id, week, digest, body) values (cfg.league_id, r.week, dig, body);
        end if;
      end if;
    end if;
    delete from public.live_requests where request_id = r.request_id;
  end loop;
  delete from public.live_requests where created_at < now() - interval '5 minutes';
  select * into cfg from public.live_config where id = 1; -- pick up a week/season just read above

  -- 2) ask again, only while games can be on
  if not (public.live_in_window() or coalesce(cfg.force_until > now(), false)) then return; end if;
  if cfg.state_checked_at is null or cfg.state_checked_at < now() - interval '10 minutes' then
    insert into public.live_requests (request_id, kind) values (net.http_get('https://api.sleeper.app/v1/state/nfl'), 'state');
  end if;
  if cfg.week is not null and cfg.week between 1 and 18 then
    insert into public.live_requests (request_id, kind, week)
      values (net.http_get('https://api.sleeper.app/v1/league/' || cfg.league_id || '/matchups/' || cfg.week), 'matchups', cfg.week);
  end if;
  -- 3) score corrections: Tuesday to Friday, re-check last week's scores once an hour
  if cfg.week is not null and cfg.week between 2 and 18
     and extract(isodow from (now() at time zone 'America/Detroit')) between 2 and 5
     and (cfg.prev_checked_at is null or cfg.prev_checked_at < now() - interval '1 hour') then
    insert into public.live_requests (request_id, kind, week)
      values (net.http_get('https://api.sleeper.app/v1/league/' || cfg.league_id || '/matchups/' || (cfg.week - 1)), 'matchups', cfg.week - 1);
    update public.live_config set prev_checked_at = now() where id = 1;
  end if;
end $$;
revoke all on function public.live_tick() from public, anon, authenticated;

-- Officials: point the collector at a new season's league, or switch it on for the next few hours.
create or replace function public.set_live_league(p_league_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_official();
  insert into public.live_config (id, league_id) values (1, p_league_id)
    on conflict (id) do update set league_id = excluded.league_id, updated_at = now();
end $$;
create or replace function public.force_live(p_hours int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_official();
  update public.live_config set force_until = now() + make_interval(hours => greatest(0, least(p_hours, 12))), updated_at = now() where id = 1;
end $$;
grant execute on function public.set_live_league(text) to authenticated;
grant execute on function public.force_live(int) to authenticated;

-- Live updates in the browser (Supabase Realtime).
do $$ begin
  alter publication supabase_realtime add table public.live_snapshots;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- Point the collector at the current GLDL league (the site updates this automatically each new season
-- when an official opens GLDL LIVE).
insert into public.live_config (id, league_id) values (1, '1316434193596567552') on conflict (id) do nothing;

-- Run the collector every 30 seconds. It does nothing outside game windows.
select cron.unschedule('gldl-live-tick') where exists (select 1 from cron.job where jobname = 'gldl-live-tick');
select cron.schedule('gldl-live-tick', '30 seconds', 'select public.live_tick()');
