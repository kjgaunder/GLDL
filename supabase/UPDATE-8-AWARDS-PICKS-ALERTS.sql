-- GLDL update 8: award winners, weekly picks, league trivia scores, the trade block and phone alerts. Paste all of this into Supabase → SQL Editor → New query → Run.
-- Run UPDATE-6-LIVE.sql first (it turns on pg_net and pg_cron). Safe to run more than once. It only adds new tables and functions.

-- GLDL update 8 (Dec 2026): award winners, weekly picks, league trivia scores, the trade block and phone alerts.
-- Needs pg_net and pg_cron, which GLDL LIVE (update 6) already turned on. Safe to run more than once.
-- Nothing here touches existing tables' data. Every table has row level security; owners write only through the
-- functions below, and only League Officials can record award winners or set lock times.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- 1) Award winners (B2) -----------------------------------------------------------------------------------------
-- One row per season and award. winners is a list of {people: [person ids], player_id?, player?, team?}; ties
-- can share an award. The site shows its own leaders as a guide; these rows are the official result.
create table if not exists public.award_winners (
  season text not null check (season ~ '^[0-9]{4}$'),
  award text not null check (award in ('MVP', 'Manager of the Year', 'Most Improved Team', 'Unluckiest Team', 'Trade Maker',
                                         'Free Agent Acquisition', 'Rookie of the Year', 'Playoff MVP')),
  winners jsonb not null check (jsonb_typeof(winners) = 'array' and jsonb_array_length(winners) between 1 and 4),
  note text check (note is null or length(note) <= 300),
  updated_by uuid references public.members(id),
  updated_at timestamptz not null default now(),
  primary key (season, award)
);
alter table public.award_winners enable row level security;
drop policy if exists award_winners_read on public.award_winners;
create policy award_winners_read on public.award_winners for select using (true);
revoke all on public.award_winners from anon, authenticated;
grant select on public.award_winners to anon, authenticated;

create or replace function public.set_award_winners(p_season text, p_award text, p_winners jsonb, p_note text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; w jsonb;
begin
  m := public.require_official();
  if p_winners is null or jsonb_typeof(p_winners) <> 'array' or jsonb_array_length(p_winners) = 0 then
    delete from public.award_winners where season = p_season and award = p_award;
    perform public.log_action('clear_award', jsonb_build_object('season', p_season, 'award', p_award));
    return;
  end if;
  for w in select value from jsonb_array_elements(p_winners) loop
    if jsonb_typeof(w -> 'people') is distinct from 'array' or jsonb_array_length(w -> 'people') = 0 then
      raise exception 'Each winner needs the manager it goes to';
    end if;
    if length(w::text) > 400 then raise exception 'That winner entry is too long'; end if;
  end loop;
  insert into public.award_winners (season, award, winners, note, updated_by, updated_at)
  values (p_season, p_award, p_winners, nullif(trim(coalesce(p_note, '')), ''), m.id, now())
  on conflict (season, award) do update set winners = excluded.winners, note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
  perform public.log_action('set_award', jsonb_build_object('season', p_season, 'award', p_award, 'winners', p_winners));
end $$;

-- 2) Weekly picks -----------------------------------------------------------------------------------------------
-- Owners pick the winner of each GLDL game before the week's first NFL kickoff. A game is named by its two roster
-- ids, smaller first ("3-8"). Picks stay private until the lock; after it everyone's picks show.
create table if not exists public.pick_locks (
  season text not null check (season ~ '^[0-9]{4}$'),
  week int not null check (week between 1 and 18),
  lock_at timestamptz not null,
  source text not null default 'official' check (source in ('official', 'espn')),
  updated_at timestamptz not null default now(),
  primary key (season, week)
);
create table if not exists public.picks (
  member_id uuid not null references public.members(id) on delete cascade,
  season text not null check (season ~ '^[0-9]{4}$'),
  week int not null check (week between 1 and 18),
  game text not null check (game ~ '^[0-9]{1,2}-[0-9]{1,2}$'),
  pick int not null,
  updated_at timestamptz not null default now(),
  primary key (member_id, season, week, game)
);
alter table public.pick_locks enable row level security;
alter table public.picks enable row level security;
drop policy if exists pick_locks_read on public.pick_locks;
create policy pick_locks_read on public.pick_locks for select using (true);
-- picks: no policies, so they are read only through week_picks and season_picks (which hide picks until the lock).
revoke all on public.pick_locks, public.picks from anon, authenticated;
grant select on public.pick_locks to anon, authenticated;

create or replace function public.submit_pick(p_season text, p_week int, p_game text, p_pick int) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; l timestamptz; a int; b int;
begin
  m := public.current_member();
  if m.id is null then raise exception 'Sign in to make picks' using errcode = '42501'; end if;
  select lock_at into l from public.pick_locks where season = p_season and week = p_week;
  if l is null then raise exception 'Week % picks open once the week''s lock time is set', p_week; end if;
  if now() >= l then raise exception 'Week % picks locked at kickoff', p_week; end if;
  if p_game !~ '^[0-9]{1,2}-[0-9]{1,2}$' then raise exception 'That game isn''t on the schedule'; end if;
  a := split_part(p_game, '-', 1)::int; b := split_part(p_game, '-', 2)::int;
  if a >= b then raise exception 'That game isn''t on the schedule'; end if;
  if p_pick is null then
    delete from public.picks where member_id = m.id and season = p_season and week = p_week and game = p_game;
    return;
  end if;
  if p_pick not in (a, b) then raise exception 'Pick one of the two teams in that game'; end if;
  if (select count(*) from public.picks where member_id = m.id and season = p_season and week = p_week and game <> p_game) >= 12 then
    raise exception 'That''s more games than a GLDL week has';
  end if;
  insert into public.picks (member_id, season, week, game, pick, updated_at) values (m.id, p_season, p_week, p_game, p_pick, now())
  on conflict (member_id, season, week, game) do update set pick = excluded.pick, updated_at = now();
end $$;

-- One week: the lock time, how many owners have picked, and the picks (only your own until the lock).
create or replace function public.week_picks(p_season text, p_week int) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare l timestamptz; me uuid := (public.current_member()).id; locked boolean;
begin
  select lock_at into l from public.pick_locks where season = p_season and week = p_week;
  locked := l is not null and now() >= l;
  return jsonb_build_object(
    'lock_at', l, 'locked', locked,
    'pickers', (select count(distinct member_id) from public.picks where season = p_season and week = p_week),
    'picks', coalesce((
      select jsonb_agg(jsonb_build_object('person_id', mm.person_id, 'name', mm.display_name, 'game', p.game, 'pick', p.pick, 'mine', p.member_id is not distinct from me) order by mm.display_name, p.game)
      from public.picks p join public.members mm on mm.id = p.member_id
      where p.season = p_season and p.week = p_week and (locked or p.member_id = me)), '[]'::jsonb));
end $$;

-- A season's locked picks, for the leaderboard (the site scores them against the real results).
create or replace function public.season_picks(p_season text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(jsonb_build_object('person_id', mm.person_id, 'name', mm.display_name, 'week', p.week, 'game', p.game, 'pick', p.pick) order by p.week, mm.display_name, p.game), '[]'::jsonb)
  from public.picks p
  join public.members mm on mm.id = p.member_id
  join public.pick_locks k on k.season = p.season and k.week = p.week
  where p.season = p_season and now() >= k.lock_at
$$;

-- Officials: set or move lock times ([{week, lock_at}]). A week that has already locked stays locked.
create or replace function public.set_pick_locks(p_season text, p_locks jsonb) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare x jsonb; n int := 0; w int; t timestamptz; cur timestamptz;
begin
  perform public.require_official();
  if p_season !~ '^[0-9]{4}$' then raise exception 'Season should look like 2026'; end if;
  for x in select value from jsonb_array_elements(coalesce(p_locks, '[]'::jsonb)) loop
    w := (x ->> 'week')::int; t := (x ->> 'lock_at')::timestamptz;
    if w is null or w not between 1 and 18 or t is null then continue; end if;
    select lock_at into cur from public.pick_locks where season = p_season and week = w;
    if cur is not null and cur <= now() then continue; end if;
    insert into public.pick_locks (season, week, lock_at, source, updated_at) values (p_season, w, t, 'official', now())
    on conflict (season, week) do update set lock_at = excluded.lock_at, source = 'official', updated_at = now();
    n := n + 1;
  end loop;
  perform public.log_action('set_pick_locks', jsonb_build_object('season', p_season, 'locks', p_locks));
  return n;
end $$;

-- Lock times on their own: a few times a day during the season the database asks ESPN's public schedule for this
-- week's and next week's first kickoff (the same feed GLDL LIVE reads). It never moves a time an official set, or
-- a week that has locked.
create table if not exists public.pick_requests (
  request_id bigint primary key,
  season text not null,
  week int not null,
  created_at timestamptz not null default now()
);
alter table public.pick_requests enable row level security; -- no policies: only the database uses it

-- 3) League trivia scores --------------------------------------------------------------------------------------
-- Today's eight trivia questions are the same for everyone, so scores compare. Each owner's first score of the day
-- counts; replays don't change it.
create table if not exists public.trivia_scores (
  member_id uuid not null references public.members(id) on delete cascade,
  day date not null,
  score int not null check (score between 0 and 8),
  created_at timestamptz not null default now(),
  primary key (member_id, day)
);
alter table public.trivia_scores enable row level security; -- no policies: read through trivia_board
revoke all on public.trivia_scores from anon, authenticated;

create or replace function public.submit_trivia(p_day date, p_score int) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; today date := (now() at time zone 'America/Detroit')::date;
begin
  m := public.current_member();
  if m.id is null then raise exception 'Sign in to save your score' using errcode = '42501'; end if;
  if p_day is null or p_day not between today - 1 and today then raise exception 'That day''s quiz is over'; end if;
  if p_score is null or p_score not between 0 and 8 then raise exception 'Scores run from 0 to 8'; end if;
  insert into public.trivia_scores (member_id, day, score) values (m.id, p_day, p_score) on conflict (member_id, day) do nothing;
end $$;

-- One day's scores, and the leaders over the 30 days up to it.
create or replace function public.trivia_board(p_day date) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'day', (select coalesce(jsonb_agg(jsonb_build_object('person_id', mm.person_id, 'name', mm.display_name, 'score', t.score) order by t.score desc, t.created_at), '[]'::jsonb)
            from public.trivia_scores t join public.members mm on mm.id = t.member_id where t.day = p_day),
    'leaders', (select coalesce(jsonb_agg(s.x order by s.total desc, s.days, s.name), '[]'::jsonb) from (
        select mm.display_name as name, sum(t.score) as total, count(*) as days,
               jsonb_build_object('person_id', mm.person_id, 'name', mm.display_name, 'days', count(*), 'total', sum(t.score), 'perfect', count(*) filter (where t.score = 8)) as x
        from public.trivia_scores t join public.members mm on mm.id = t.member_id
        where t.day > p_day - 30 and t.day <= p_day
        group by mm.person_id, mm.display_name) s),
    -- every day ever played, for the all-time board
    'alltime', (select coalesce(jsonb_agg(s.x order by s.total desc, s.days, s.name), '[]'::jsonb) from (
        select mm.display_name as name, sum(t.score) as total, count(*) as days,
               jsonb_build_object('person_id', mm.person_id, 'name', mm.display_name, 'days', count(*), 'total', sum(t.score), 'perfect', count(*) filter (where t.score = 8)) as x
        from public.trivia_scores t join public.members mm on mm.id = t.member_id
        where t.day <= p_day
        group by mm.person_id, mm.display_name) s))
$$;

-- 4) Trade block ------------------------------------------------------------------------------------------------
-- Each team's list of players it would trade and what it's looking for. Any owner of the team can edit it; everyone
-- can read it. Player ids only (the site checks they're still on the roster before showing them).
create table if not exists public.trade_block (
  team_id text primary key references public.teams(id),
  offering jsonb not null default '[]'::jsonb check (jsonb_typeof(offering) = 'array' and jsonb_array_length(offering) <= 20),
  wants jsonb not null default '[]'::jsonb check (jsonb_typeof(wants) = 'array' and jsonb_array_length(wants) <= 10),
  picks boolean not null default false,
  note text check (note is null or length(note) <= 280),
  updated_by uuid references public.members(id),
  updated_at timestamptz not null default now()
);
alter table public.trade_block enable row level security;
drop policy if exists trade_block_read on public.trade_block;
create policy trade_block_read on public.trade_block for select using (true);
revoke all on public.trade_block from anon, authenticated;
grant select on public.trade_block to anon, authenticated;

create or replace function public.set_trade_block(p_offering jsonb, p_wants jsonb, p_picks boolean, p_note text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; x jsonb; o jsonb := coalesce(p_offering, '[]'::jsonb); w jsonb := coalesce(p_wants, '[]'::jsonb);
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
  if jsonb_array_length(o) = 0 and jsonb_array_length(w) = 0 and not coalesce(p_picks, false) and trim(coalesce(p_note, '')) = '' then
    delete from public.trade_block where team_id = m.team_id; -- an empty block is no block
    return;
  end if;
  insert into public.trade_block (team_id, offering, wants, picks, note, updated_by, updated_at)
  values (m.team_id, o, w, coalesce(p_picks, false), nullif(trim(coalesce(p_note, '')), ''), m.id, now())
  on conflict (team_id) do update set offering = excluded.offering, wants = excluded.wants, picks = excluded.picks, note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- 5) Phone alerts -----------------------------------------------------------------------------------------------
-- A device that turned alerts on. Only the functions below and Supabase's own alert sender read these.
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  member_id uuid not null references public.members(id) on delete cascade,
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  prefs jsonb not null default '{"announcements": true, "matchup": true, "picks": true}'::jsonb,
  league_id text,
  roster_id int,
  fails int not null default 0,
  last_ok_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Messages waiting to go out. audience: {} = everyone with that kind turned on; {"members": [...]};
-- {"league_id": "...", "rosters": [3]}.
create table if not exists public.push_outbox (
  id bigserial primary key,
  kind text not null check (kind in ('announcement', 'matchup', 'picks', 'test')),
  audience jsonb not null default '{}'::jsonb,
  title text not null,
  body text not null,
  url text,
  ref text unique,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  result jsonb
);
create index if not exists push_outbox_unsent on public.push_outbox (id) where sent_at is null;
-- Where the alert sender lives (its address and the shared key it expects). Set from the Official panel.
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  function_url text,
  shared_key text,
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
alter table public.push_outbox enable row level security;
alter table public.push_config enable row level security;
-- no policies on these three: they are reached only through the functions below.
revoke all on public.push_subscriptions, public.push_outbox, public.push_config from anon, authenticated;

create or replace function public.save_push(p_endpoint text, p_p256dh text, p_auth text, p_prefs jsonb, p_league_id text, p_roster_id int) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; pr jsonb;
begin
  m := public.current_member();
  if m.id is null then raise exception 'Sign in to turn on alerts' using errcode = '42501'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000 or coalesce(length(p_p256dh), 0) not between 40 and 200 or coalesce(length(p_auth), 0) not between 10 and 100 then
    raise exception 'This browser didn''t give a usable alert address';
  end if;
  pr := jsonb_build_object(
    'announcements', coalesce((p_prefs ->> 'announcements')::boolean, true),
    'matchup', coalesce((p_prefs ->> 'matchup')::boolean, true),
    'picks', coalesce((p_prefs ->> 'picks')::boolean, true));
  insert into public.push_subscriptions (endpoint, member_id, p256dh, auth, prefs, league_id, roster_id, fails, updated_at)
  values (p_endpoint, m.id, p_p256dh, p_auth, pr, p_league_id, p_roster_id, 0, now())
  on conflict (endpoint) do update set member_id = excluded.member_id, p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs,
    league_id = excluded.league_id, roster_id = excluded.roster_id, fails = 0, updated_at = now();
  -- keep each owner's six most recent devices
  delete from public.push_subscriptions where member_id = m.id and endpoint in (
    select endpoint from public.push_subscriptions where member_id = m.id order by updated_at desc offset 6);
end $$;

create or replace function public.remove_push(p_endpoint text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from public.push_subscriptions where endpoint = p_endpoint and member_id = (public.current_member()).id;
end $$;

-- This device's alert settings (null when it isn't signed up, or belongs to someone else).
create or replace function public.push_status(p_endpoint text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('prefs', s.prefs, 'last_ok_at', s.last_ok_at, 'fails', s.fails,
    'sender', exists (select 1 from public.push_config c where c.function_url is not null and c.shared_key is not null))
  from public.push_subscriptions s where s.endpoint = p_endpoint and s.member_id = (public.current_member()).id
$$;

-- Officials: point the database at the alert sender, and see whether it is set up (never shows the key back).
create or replace function public.set_push_target(p_url text, p_key text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  if p_url !~ '^https://[a-z0-9-]+\.supabase\.co/functions/v1/[a-z0-9_-]+$' then raise exception 'That should be the function''s address, like https://abcd.supabase.co/functions/v1/gldl-push'; end if;
  if length(coalesce(p_key, '')) < 24 then raise exception 'The shared key should be the long one from the Official panel'; end if;
  insert into public.push_config (id, function_url, shared_key, updated_at) values (1, p_url, p_key, now())
  on conflict (id) do update set function_url = excluded.function_url, shared_key = excluded.shared_key, updated_at = now();
  perform public.log_action('set_push_target', jsonb_build_object('url', p_url));
end $$;
create or replace function public.push_overview() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  return jsonb_build_object(
    'sender_url', (select function_url from public.push_config where id = 1),
    'devices', (select count(*) from public.push_subscriptions),
    'owners', (select count(distinct member_id) from public.push_subscriptions),
    'waiting', (select count(*) from public.push_outbox where sent_at is null and created_at > now() - interval '1 day'),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'created_at', created_at, 'sent_at', sent_at, 'result', result) order by id desc)
                        from (select * from public.push_outbox order by id desc limit 8) o), '[]'::jsonb));
end $$;

-- Ask Supabase's alert sender to go through the waiting messages. Quietly does nothing until it is set up.
create or replace function public.push_kick() returns void
language plpgsql security definer set search_path = public, net, extensions as $$
declare c public.push_config;
begin
  select * into c from public.push_config where id = 1;
  if c.function_url is null or c.shared_key is null then return; end if;
  perform net.http_post(url := c.function_url, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-gldl-key', c.shared_key), timeout_milliseconds := 20000);
end $$;

-- A test alert to your own devices (three every ten minutes at most).
create or replace function public.push_test() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.current_member();
  if m.id is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from public.push_outbox where kind = 'test' and audience -> 'members' ? m.id::text and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'That''s plenty of tests for now. Try again in a few minutes.';
  end if;
  insert into public.push_outbox (kind, audience, title, body, url)
  values ('test', jsonb_build_object('members', jsonb_build_array(m.id)), 'GLDL alerts are on', 'This is what a GLDL alert looks like on this device.', '/account');
  perform public.push_kick();
end $$;

-- Lead changes in GLDL LIVE: when a new live snapshot flips who leads a matchup, tell both teams. A flip in an
-- earlier week is a stat correction and says so. Kickoff (0 to 0) and ties don't count as lead changes.
create or replace function public.live_lead_alerts() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare prev jsonb; r record; cur_week int; dp int; hi text; lo text; corr boolean; sent boolean := false;
begin
  if not exists (select 1 from public.push_subscriptions s where s.league_id = new.league_id and coalesce((s.prefs ->> 'matchup')::boolean, true)) then return new; end if;
  select s.body into prev from public.live_snapshots s where s.league_id = new.league_id and s.week = new.week and s.id < new.id order by s.id desc limit 1;
  if prev is null then return new; end if;
  select week into cur_week from public.live_config where id = 1;
  corr := cur_week is not null and new.week < cur_week;
  for r in
    with cur as (select (x ->> 'r')::int rid, x ->> 'm' mid, coalesce((x ->> 'p')::numeric, 0) pts from jsonb_array_elements(new.body) x where coalesce(x ->> 'm', '') <> ''),
         old as (select (x ->> 'r')::int rid, coalesce((x ->> 'p')::numeric, 0) pts from jsonb_array_elements(prev) x),
         pairs as (select a.rid ra, b.rid rb, a.pts pa, b.pts pb, oa.pts opa, ob.pts opb
                   from cur a join cur b on a.mid = b.mid and a.rid < b.rid join old oa on oa.rid = a.rid join old ob on ob.rid = b.rid)
    select * from pairs where sign(opa - opb) <> 0 and sign(pa - pb) = -sign(opa - opb)
  loop
    dp := case when round(r.pa) <> round(r.pb) then 0 when round(r.pa, 1) <> round(r.pb, 1) then 1 else 2 end;
    hi := round(greatest(r.pa, r.pb), dp)::text; lo := round(least(r.pa, r.pb), dp)::text;
    -- the new leader, then the team that lost the lead (at most one alert per team every three minutes)
    insert into public.push_outbox (kind, audience, title, body, url, ref)
    select 'matchup', jsonb_build_object('league_id', new.league_id, 'rosters', jsonb_build_array(x.rid)), x.title, x.body, '/live', 'lead:' || new.id || ':' || x.rid
    from (values
      (case when r.pa > r.pb then r.ra else r.rb end,
       case when corr then 'Stat correction: you''re ahead' else 'You took the lead' end,
       format(case when corr then 'Week %s now has you ahead, %s to %s.' else 'Week %s: you lead %s to %s.' end, new.week, hi, lo)),
      (case when r.pa > r.pb then r.rb else r.ra end,
       case when corr then 'Stat correction: you''re behind' else 'You lost the lead' end,
       format(case when corr then 'Week %s now has you behind, %s to %s.' else 'Week %s: you trail %s to %s.' end, new.week, lo, hi))
    ) as x(rid, title, body)
    where not exists (select 1 from public.push_outbox o where o.kind = 'matchup' and o.audience -> 'rosters' @> to_jsonb(x.rid)
                        and o.audience ->> 'league_id' = new.league_id and o.created_at > now() - interval '3 minutes')
    on conflict (ref) do nothing;
    sent := true;
  end loop;
  if sent then perform public.push_kick(); end if;
  return new;
exception when others then
  return new; -- an alert problem must never stop GLDL LIVE from saving scores
end $$;
drop trigger if exists live_lead_alerts on public.live_snapshots;
create trigger live_lead_alerts after insert on public.live_snapshots for each row execute function public.live_lead_alerts();

-- Every five minutes: lock times from ESPN, published announcements, the picks reminder, then wake the sender.
create or replace function public.alerts_tick() returns void
language plpgsql security definer set search_path = public, net, extensions as $$
declare cfg public.live_config; r record; t timestamptz; last_ask timestamptz;
begin
  -- answers from ESPN about kickoff times
  for r in select q.request_id, q.season, q.week, h.status_code, h.content
           from public.pick_requests q join net._http_response h on h.id = q.request_id loop
    t := null;
    if r.status_code = 200 and r.content is not null then
      begin
        select min((e ->> 'date')::timestamptz) into t from jsonb_array_elements(r.content::jsonb -> 'events') e;
      exception when others then t := null;
      end;
    end if;
    if t is not null then
      insert into public.pick_locks (season, week, lock_at, source) values (r.season, r.week, t, 'espn')
      on conflict (season, week) do update set lock_at = excluded.lock_at, updated_at = now()
        where public.pick_locks.source = 'espn' and public.pick_locks.lock_at > now();
    end if;
    delete from public.pick_requests where request_id = r.request_id;
  end loop;
  delete from public.pick_requests where created_at < now() - interval '30 minutes';

  -- new questions every six hours while the NFL regular season is on (Sleeper's week, from GLDL LIVE)
  select * into cfg from public.live_config where id = 1;
  select max(created_at) into last_ask from public.pick_requests;
  if cfg.season is not null and cfg.week between 1 and 18 and cfg.season_type = 'regular'
     and coalesce((select max(updated_at) from public.pick_locks where source = 'espn' and season = cfg.season), 'epoch'::timestamptz) < now() - interval '6 hours'
     and (last_ask is null or last_ask < now() - interval '20 minutes') then
    insert into public.pick_requests (request_id, season, week)
    select net.http_get('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=' || cfg.season || '&seasontype=2&week=' || w), cfg.season, w
    from generate_series(cfg.week, least(cfg.week + 1, 18)) w;
  end if;

  -- announcements once they're published (each one once)
  insert into public.push_outbox (kind, title, body, url, ref)
  select 'announcement', 'GLDL announcement', case when length(a.body) > 180 then rtrim(left(a.body, 177)) || '…' else a.body end, '/', 'ann:' || a.id
  from public.announcements a
  where a.publish_at <= now() and a.publish_at > now() - interval '1 day' and (a.expires_at is null or a.expires_at > now())
  on conflict (ref) do nothing;

  -- picks reminder about three hours before the lock, to owners with alerts on who haven't picked that week
  insert into public.push_outbox (kind, audience, title, body, url, ref)
  select 'picks', jsonb_build_object('members', coalesce((
           select jsonb_agg(distinct s.member_id) from public.push_subscriptions s
           where not exists (select 1 from public.picks p where p.member_id = s.member_id and p.season = k.season and p.week = k.week)), '[]'::jsonb)),
         'Weekly picks lock soon',
         'Week ' || k.week || ' picks lock at kickoff, ' || trim(to_char(k.lock_at at time zone 'America/Detroit', 'FMDay FMHH12:MI AM')) || ' Eastern.',
         '/picks', 'picks:' || k.season || '-' || k.week
  from public.pick_locks k where k.lock_at > now() and k.lock_at <= now() + interval '3 hours'
  on conflict (ref) do nothing;

  if exists (select 1 from public.push_outbox where sent_at is null and created_at > now() - interval '1 day') then perform public.push_kick(); end if;
end $$;

-- Supabase's alert sender (the gldl-push Edge Function) calls these two with its own service key. They hand out
-- each waiting message once, with the devices it should reach, and take back what happened.
create or replace function public.claim_push_batch() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare out jsonb;
begin
  with batch as (
    update public.push_outbox o set sent_at = now()
    where o.id in (select id from public.push_outbox where sent_at is null and created_at > now() - interval '1 day' order by id limit 40 for update skip locked)
    returning o.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'kind', b.kind, 'title', b.title, 'body', b.body, 'url', b.url,
    'targets', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s
      where case b.kind
        when 'test' then b.audience -> 'members' ? s.member_id::text
        when 'announcement' then coalesce((s.prefs ->> 'announcements')::boolean, true)
        when 'picks' then coalesce((s.prefs ->> 'picks')::boolean, true) and b.audience -> 'members' ? s.member_id::text
        when 'matchup' then coalesce((s.prefs ->> 'matchup')::boolean, true) and s.league_id = b.audience ->> 'league_id' and b.audience -> 'rosters' @> to_jsonb(s.roster_id)
        else false end), '[]'::jsonb)) order by b.id), '[]'::jsonb)
  into out from batch b;
  return out;
end $$;

-- p_results: [{id, sent, failed}] per message and [{endpoint, status}] per device that answered.
create or replace function public.push_report(p_messages jsonb, p_devices jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare x jsonb; st int;
begin
  for x in select value from jsonb_array_elements(coalesce(p_messages, '[]'::jsonb)) loop
    update public.push_outbox set result = jsonb_build_object('sent', (x ->> 'sent')::int, 'failed', (x ->> 'failed')::int) where id = (x ->> 'id')::bigint;
  end loop;
  for x in select value from jsonb_array_elements(coalesce(p_devices, '[]'::jsonb)) loop
    st := (x ->> 'status')::int;
    if st between 200 and 299 then
      update public.push_subscriptions set fails = 0, last_ok_at = now() where endpoint = x ->> 'endpoint';
    elsif st in (404, 410) then
      delete from public.push_subscriptions where endpoint = x ->> 'endpoint'; -- the device turned alerts off
    else
      update public.push_subscriptions set fails = fails + 1 where endpoint = x ->> 'endpoint';
      delete from public.push_subscriptions where endpoint = x ->> 'endpoint' and fails >= 8;
    end if;
  end loop;
  delete from public.push_outbox where created_at < now() - interval '30 days';
end $$;

-- Who may call what. New functions start out callable by everyone in Postgres, so this sets it explicitly.
revoke all on function public.set_award_winners(text, text, jsonb, text), public.submit_pick(text, int, text, int),
  public.submit_trivia(date, int), public.trivia_board(date), public.set_trade_block(jsonb, jsonb, boolean, text),
  public.week_picks(text, int), public.season_picks(text), public.set_pick_locks(text, jsonb),
  public.save_push(text, text, text, jsonb, text, int), public.remove_push(text), public.push_status(text),
  public.set_push_target(text, text), public.push_overview(), public.push_kick(), public.push_test(),
  public.live_lead_alerts(), public.alerts_tick(), public.claim_push_batch(), public.push_report(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.week_picks(text, int), public.season_picks(text), public.trivia_board(date) to anon, authenticated;
grant execute on function public.set_award_winners(text, text, jsonb, text), public.submit_pick(text, int, text, int), public.set_pick_locks(text, jsonb), public.submit_trivia(date, int), public.set_trade_block(jsonb, jsonb, boolean, text),
  public.save_push(text, text, text, jsonb, text, int), public.remove_push(text), public.push_status(text),
  public.set_push_target(text, text), public.push_overview(), public.push_test() to authenticated;
grant execute on function public.claim_push_batch(), public.push_report(jsonb, jsonb) to service_role;

-- Every five minutes: lock times, announcements and the picks reminder (cheap; it only asks ESPN a few times a day).
select cron.unschedule('gldl-alerts-tick') where exists (select 1 from cron.job where jobname = 'gldl-alerts-tick');
select cron.schedule('gldl-alerts-tick', '*/5 * * * *', 'select public.alerts_tick()');
