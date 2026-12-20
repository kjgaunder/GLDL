-- GLDL database setup: paste this whole file into Supabase → SQL Editor → New query, then press Run.
-- Safe to run once on a new, empty project. It creates everything the site needs.

-- GLDL stage 3: shared storage, roles, proposals, voting, punishment rounds, lottery, schedules, meeting.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to read top to bottom.
-- Every write goes through a SECURITY DEFINER function that checks the caller; tables are not writable directly.

create extension if not exists pgcrypto;

-- ---------- people, teams, roles ----------
create table public.teams (
  id text primary key,
  name text not null,
  division int check (division in (1, 2))
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text unique not null,
  person_id text unique not null,
  display_name text not null,
  team_id text not null references public.teams(id),
  official_rank int check (official_rank in (1, 2, 3)), -- A1: 1 Commissioner, 2 Co-Commissioner, 3 Assistant
  active boolean not null default true
);

create or replace function public.current_member() returns public.members
language sql stable security definer set search_path = public, extensions as $$
  select * from public.members where user_id = auth.uid() and active limit 1
$$;
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.members where user_id = auth.uid() and active)
$$;
create or replace function public.is_official() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.members where user_id = auth.uid() and active and official_rank is not null)
$$;

-- Link an invited auth user to the pre-seeded member row with the same email.
create or replace function public.link_member() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.members set user_id = new.id where lower(email) = lower(new.email) and user_id is null;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.link_member();

create table public.official_actions (
  id bigint generated always as identity primary key,
  member_id uuid references public.members(id),
  action text not null,
  detail jsonb,
  at timestamptz not null default now()
);
create or replace function public.log_action(p_action text, p_detail jsonb) returns void
language sql security definer set search_path = public, extensions as $$
  insert into public.official_actions (member_id, action, detail) values ((public.current_member()).id, p_action, p_detail)
$$;

create or replace function public.require_official() returns public.members
language plpgsql stable security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.current_member();
  if m.id is null or m.official_rank is null then raise exception 'League Officials only' using errcode = '42501'; end if;
  return m;
end $$;

create or replace function public.require_member() returns public.members
language plpgsql stable security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.current_member();
  if m.id is null then raise exception 'Sign in as a league owner' using errcode = '42501'; end if;
  return m;
end $$;

-- ---------- settings, dates, announcements ----------
create table public.settings (key text primary key, value jsonb not null);
insert into public.settings values
  ('keeper_tracker', 'true'), ('phase_override', 'null'), ('schedule_min_gap', '3'),
  ('punishment_round1_votes', '3'), ('punishment_round1_distinct', 'true');

create table public.calendar_overrides (
  event_id text primary key,
  season text,
  title text,
  date date,
  time time,
  certainty text check (certainty in ('confirmed', 'tentative', 'approximate')),
  note text,
  hidden boolean not null default false,
  updated_by uuid references public.members(id),
  updated_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  body text not null check (length(body) between 1 and 600),
  publish_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid references public.members(id),
  created_at timestamptz not null default now()
);

-- A4 windows per league season (Eastern times stored as timestamptz). Officials may move tentative dates.
create table public.proposal_windows (
  season text primary key,
  deadline timestamptz not null,
  posted_at timestamptz not null,
  meeting_at timestamptz not null,
  tentative boolean not null default true
);
insert into public.proposal_windows values
  ('2027', '2027-08-01 23:59:00 America/Detroit', '2027-08-04 20:00:00 America/Detroit', '2027-08-07 16:00:00 America/Detroit', true);

create table public.used_punishments (title text primary key, season text, note text);
insert into public.used_punishments values ('Beer Mile', '2024', 'B3'), ('Armpit Waxing', '2025', 'B3'), ('5K run', '2026', 'Sign up for and run in a 5K');

create or replace function public.set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  insert into public.settings values (p_key, p_value) on conflict (key) do update set value = excluded.value;
  perform public.log_action('set_setting', jsonb_build_object('key', p_key, 'value', p_value));
end $$;

create or replace function public.upsert_calendar_override(p_event_id text, p_season text, p_title text, p_date date, p_time time, p_certainty text, p_note text, p_hidden boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.require_official();
  insert into public.calendar_overrides values (p_event_id, p_season, p_title, p_date, p_time, p_certainty, p_note, coalesce(p_hidden, false), m.id, now())
  on conflict (event_id) do update set season = excluded.season, title = excluded.title, date = excluded.date, time = excluded.time,
    certainty = excluded.certainty, note = excluded.note, hidden = excluded.hidden, updated_by = m.id, updated_at = now();
  perform public.log_action('calendar_override', jsonb_build_object('event', p_event_id));
end $$;

create or replace function public.post_announcement(p_body text, p_publish_at timestamptz, p_expires_at timestamptz) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; v uuid;
begin
  m := public.require_official();
  insert into public.announcements (body, publish_at, expires_at, created_by) values (p_body, coalesce(p_publish_at, now()), p_expires_at, m.id) returning id into v;
  return v;
end $$;

create or replace function public.delete_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin perform public.require_official(); delete from public.announcements where id = p_id; end $$;

create or replace function public.set_proposal_window(p_season text, p_deadline timestamptz, p_posted timestamptz, p_meeting timestamptz, p_tentative boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  insert into public.proposal_windows values (p_season, p_deadline, p_posted, p_meeting, p_tentative)
  on conflict (season) do update set deadline = excluded.deadline, posted_at = excluded.posted_at, meeting_at = excluded.meeting_at, tentative = excluded.tentative;
  perform public.log_action('proposal_window', jsonb_build_object('season', p_season));
end $$;

create or replace function public.set_member_email(p_member uuid, p_email text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  update public.members set email = lower(trim(p_email)) where id = p_member;
  perform public.log_action('member_email', jsonb_build_object('member', p_member));
end $$;

-- ---------- proposals (A4, B3) ----------
create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  season text not null,
  kind text not null check (kind in ('rule', 'punishment')),
  source text not null check (source in ('official', 'public')), -- official = signed-in manager submission
  member_id uuid references public.members(id),
  submitter_name text check (length(submitter_name) <= 60),
  title text not null check (length(title) between 3 and 140),
  body text not null default '' check (length(body) <= 4000),
  status text not null default 'submitted' check (status in ('submitted', 'pending_moderation', 'published', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  client_hash text
);
create unique index one_punishment_per_manager on public.proposals (season, member_id)
  where kind = 'punishment' and source = 'official' and status <> 'withdrawn';

create or replace function public.norm_title(t text) returns text language sql immutable as $$ select regexp_replace(lower(t), '[^a-z0-9]+', '', 'g') $$;

create or replace function public.submit_proposal(p_season text, p_kind text, p_title text, p_body text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; w public.proposal_windows; v uuid;
begin
  m := public.require_member();
  select * into w from public.proposal_windows where season = p_season;
  if w.season is null then raise exception 'Proposals are not open for %', p_season; end if;
  if now() > w.deadline then raise exception 'The proposal deadline has passed (A4). Late submissions are excluded.'; end if;
  if p_kind = 'punishment' and exists (select 1 from public.used_punishments u where public.norm_title(u.title) = public.norm_title(p_title)) then
    raise exception 'That punishment has been used before and cannot repeat (B3).';
  end if;
  begin
    insert into public.proposals (season, kind, source, member_id, title, body) values (p_season, p_kind, 'official', m.id, trim(p_title), coalesce(p_body, '')) returning id into v;
  exception when unique_violation then
    raise exception 'You already have a punishment proposal for %. Withdraw it to send a different one.', p_season;
  end;
  return v;
end $$;

create or replace function public.withdraw_proposal(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; w public.proposal_windows; p public.proposals;
begin
  m := public.require_member();
  select * into p from public.proposals where id = p_id and member_id = m.id;
  if p.id is null then raise exception 'Not your proposal'; end if;
  select * into w from public.proposal_windows where season = p.season;
  if now() > w.deadline then raise exception 'Proposals are locked after the deadline'; end if;
  update public.proposals set status = 'withdrawn' where id = p_id;
end $$;

-- Public, unverified suggestions. Spam protection: honeypot, minimum fill time, per-client and daily caps.
create or replace function public.submit_public(p_season text, p_kind text, p_title text, p_body text, p_name text, p_honeypot text, p_elapsed_ms int, p_client text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid; h text; headers json;
begin
  if coalesce(p_honeypot, '') <> '' then raise exception 'Rejected'; end if;
  if coalesce(p_elapsed_ms, 0) < 3000 then raise exception 'Please take a moment before sending'; end if;
  begin headers := current_setting('request.headers', true)::json; exception when others then headers := null; end;
  h := encode(digest(coalesce(headers ->> 'x-forwarded-for', '') || '|' || coalesce(p_client, ''), 'sha256'), 'hex');
  if (select count(*) from public.proposals where client_hash = h and created_at > now() - interval '1 hour') >= 3 then raise exception 'Too many suggestions from this device. Try again later.'; end if;
  if (select count(*) from public.proposals where source = 'public' and created_at > now() - interval '1 day') >= 60 then raise exception 'Suggestions are paused for today.'; end if;
  insert into public.proposals (season, kind, source, submitter_name, title, body, status, client_hash)
  values (p_season, p_kind, 'public', nullif(trim(p_name), ''), trim(p_title), coalesce(p_body, ''), 'pending_moderation', h) returning id into v;
  return v;
end $$;

create or replace function public.moderate_public(p_id uuid, p_publish boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  update public.proposals set status = case when p_publish then 'published' else 'rejected' end where id = p_id and source = 'public';
  perform public.log_action('moderate', jsonb_build_object('proposal', p_id, 'publish', p_publish));
end $$;

-- Who can see what:
--  * public suggestions: everyone once published
--  * manager rule proposals: everyone after the posting time (A4), the author and officials before
--  * manager punishment proposals: the author and officials until the meeting reveal, then signed-in owners only
create table public.meetings (
  season text primary key,
  active boolean not null default false,
  stage text not null default 'agenda',
  current jsonb not null default '{}',
  punishments_revealed boolean not null default false,
  updated_at timestamptz not null default now()
);

create or replace function public.visible_proposals(p_season text)
returns table (id uuid, kind text, source text, title text, body text, status text, created_at timestamptz, author text, mine boolean)
language plpgsql stable security definer set search_path = public, extensions as $$
declare m public.members; official boolean; w public.proposal_windows; revealed boolean;
begin
  m := public.current_member();
  official := m.official_rank is not null;
  select * into w from public.proposal_windows where season = p_season;
  select coalesce(mt.punishments_revealed, false) into revealed from public.meetings mt where mt.season = p_season;
  return query
  select p.id, p.kind, p.source, p.title, p.body, p.status, p.created_at,
    case when p.source = 'public' then coalesce(p.submitter_name, 'Anonymous') when p.kind = 'rule' then (select display_name from public.members x where x.id = p.member_id) else null end,
    (m.id is not null and p.member_id = m.id)
  from public.proposals p
  where p.season = p_season and p.status <> 'withdrawn' and (
    (official) or
    (m.id is not null and p.member_id = m.id) or
    (p.source = 'public' and p.status = 'published') or
    (p.source = 'official' and p.kind = 'rule' and w.season is not null and now() >= w.posted_at) or
    (p.source = 'official' and p.kind = 'punishment' and m.id is not null and coalesce(revealed, false))
  )
  order by p.created_at;
end $$;

-- ---------- rule votes (A4): one ballot per team, anonymous choices ----------
create table public.ballot_items (
  id uuid primary key default gen_random_uuid(),
  season text not null,
  title text not null,
  description text not null default '',
  proposal_id uuid references public.proposals(id),
  kind text not null default 'pass_fail' check (kind in ('pass_fail', 'two_options')),
  option_a text not null default 'Pass',
  option_b text not null default 'Fail',
  status text not null default 'draft' check (status in ('draft', 'advance', 'open', 'closed')),
  text_vote boolean not null default false, -- Draft Lottery Day text vote, recorded manually
  opened_at timestamptz, closed_at timestamptz,
  result jsonb,
  created_at timestamptz not null default now()
);
-- Participation records WHO voted. Choices record WHAT was chosen. They share no key, team or timestamp.
create table public.ballot_participation (
  item_id uuid not null references public.ballot_items(id) on delete cascade,
  team_id text not null references public.teams(id),
  via text not null default 'app' check (via in ('app', 'manual')),
  primary key (item_id, team_id)
);
create table public.ballot_choices (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.ballot_items(id) on delete cascade,
  choice text not null check (choice in ('a', 'b'))
);

create or replace function public.create_ballot_item(p_season text, p_title text, p_description text, p_kind text, p_option_a text, p_option_b text, p_proposal uuid, p_text_vote boolean) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v uuid;
begin
  perform public.require_official();
  insert into public.ballot_items (season, title, description, kind, option_a, option_b, proposal_id, text_vote)
  values (p_season, p_title, coalesce(p_description, ''), coalesce(p_kind, 'pass_fail'), coalesce(nullif(p_option_a, ''), 'Pass'), coalesce(nullif(p_option_b, ''), 'Fail'), p_proposal, coalesce(p_text_vote, false))
  returning id into v;
  perform public.log_action('ballot_create', jsonb_build_object('item', v));
  return v;
end $$;

create or replace function public.set_ballot_status(p_item uuid, p_status text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare b public.ballot_items;
begin
  perform public.require_official();
  select * into b from public.ballot_items where id = p_item for update;
  if b.status = 'closed' then raise exception 'This vote is closed'; end if;
  if p_status not in ('draft', 'advance', 'open') then raise exception 'Use close_ballot to close'; end if;
  update public.ballot_items set status = p_status, opened_at = case when p_status = 'open' then now() else opened_at end where id = p_item;
  perform public.log_action('ballot_status', jsonb_build_object('item', p_item, 'status', p_status));
end $$;

create or replace function public.cast_rule_vote(p_item uuid, p_choice text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; b public.ballot_items;
begin
  m := public.require_member();
  select * into b from public.ballot_items where id = p_item;
  if b.id is null or b.status not in ('advance', 'open') then raise exception 'This vote is not open'; end if;
  if b.text_vote then raise exception 'This text vote is recorded by an official'; end if;
  if p_choice not in ('a', 'b') then raise exception 'Invalid choice'; end if;
  begin
    insert into public.ballot_participation (item_id, team_id) values (p_item, m.team_id);
  exception when unique_violation then
    raise exception 'Your team has already voted on this item' using errcode = '23505';
  end;
  insert into public.ballot_choices (item_id, choice) values (p_item, p_choice);
end $$;

-- Text votes or votes handed to an official in person. The official necessarily knows these choices.
create or replace function public.record_manual_vote(p_item uuid, p_team text, p_choice text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare b public.ballot_items;
begin
  perform public.require_official();
  select * into b from public.ballot_items where id = p_item;
  if b.id is null or b.status not in ('advance', 'open') then raise exception 'This vote is not open'; end if;
  begin
    insert into public.ballot_participation (item_id, team_id, via) values (p_item, p_team, 'manual');
  exception when unique_violation then raise exception 'That team has already voted' using errcode = '23505'; end;
  insert into public.ballot_choices (item_id, choice) values (p_item, p_choice);
  perform public.log_action('manual_vote', jsonb_build_object('item', p_item, 'team', p_team)); -- choice not logged
end $$;

create or replace function public.close_ballot(p_item uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare b public.ballot_items; a int; bb int; teams int; res jsonb; outcome text; flip text := null; r int;
begin
  perform public.require_official();
  select * into b from public.ballot_items where id = p_item for update;
  if b.status = 'closed' then return b.result; end if;
  select count(*) filter (where choice = 'a'), count(*) filter (where choice = 'b') into a, bb from public.ballot_choices where item_id = p_item;
  select count(*) into teams from public.teams;
  if b.kind = 'pass_fail' then
    outcome := case when a >= 6 then 'passed' else 'failed' end; -- six of ten Pass votes
  else
    if a >= 6 then outcome := 'a';
    elsif bb >= 6 then outcome := 'b';
    elsif a = 5 and bb = 5 then
      r := get_byte(gen_random_bytes(1), 0) % 2;
      flip := case when r = 0 then 'a' else 'b' end; outcome := flip; -- coin flip settles 5–5 between two options
    else outcome := 'no_decision';
    end if;
  end if;
  res := jsonb_build_object('a', a, 'b', bb, 'votes', a + bb, 'teams', teams, 'outcome', outcome, 'coin_flip', flip, 'threshold', 6);
  update public.ballot_items set status = 'closed', closed_at = now(), result = res where id = p_item;
  perform public.log_action('ballot_close', jsonb_build_object('item', p_item, 'outcome', outcome));
  return res;
end $$;

-- Public view of ballots: never partial totals; aggregates only after closing.
create or replace function public.ballot_summary(p_season text)
returns table (id uuid, title text, description text, kind text, option_a text, option_b text, status text, text_vote boolean, teams_voted int, my_team_voted boolean, result jsonb)
language sql stable security definer set search_path = public, extensions as $$
  select i.id, i.title, i.description, i.kind, i.option_a, i.option_b, i.status, i.text_vote,
    (select count(*)::int from public.ballot_participation p where p.item_id = i.id),
    exists (select 1 from public.ballot_participation p where p.item_id = i.id and p.team_id = (public.current_member()).team_id),
    case when i.status = 'closed' then i.result else null end
  from public.ballot_items i
  where i.season = p_season and (i.status <> 'draft' or public.is_official())
  order by i.created_at
$$;

create or replace function public.ballot_turnout(p_item uuid) returns table (team_id text, via text)
language sql stable security definer set search_path = public, extensions as $$
  select team_id, via from public.ballot_participation where item_id = p_item and public.is_member() order by team_id
$$;

-- ---------- punishment selection (B3): manager-level votes ----------
create table public.punishment_rounds (
  season text primary key,
  stage text not null default 'closed' check (stage in ('closed', 'round1', 'round2', 'round3', 'done')),
  candidates uuid[] not null default '{}',
  advanced uuid[] not null default '{}',
  eliminated uuid,
  finalists uuid[] not null default '{}',
  nfl_teams jsonb,
  winner uuid,
  tally jsonb not null default '{}',
  tiebreaks jsonb not null default '[]',
  updated_at timestamptz not null default now()
);
create table public.punishment_participation (season text, round int, member_id uuid references public.members(id), primary key (season, round, member_id));
create table public.punishment_choices (id uuid primary key default gen_random_uuid(), season text not null, round int not null, proposal_id uuid not null);

create or replace function public.secure_random_int(n int) returns int
language plpgsql volatile set search_path = public, extensions as $$
declare x bigint; lim bigint;
begin
  if n <= 0 then raise exception 'n must be positive'; end if;
  lim := (4294967296 / n) * n; -- rejection sampling: no modulo bias
  loop
    x := ('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint;
    if x < lim then return (x % n)::int; end if;
  end loop;
end $$;

create or replace function public.start_punishment_round1(p_season text) returns uuid[]
language plpgsql security definer set search_path = public, extensions as $$
declare c uuid[];
begin
  perform public.require_official();
  select array_agg(p.id order by p.created_at) into c from public.proposals p
  where p.season = p_season and p.kind = 'punishment' and p.source = 'official' and p.status in ('submitted', 'published')
    and not exists (select 1 from public.used_punishments u where public.norm_title(u.title) = public.norm_title(p.title));
  if coalesce(array_length(c, 1), 0) < 3 then raise exception 'At least three eligible punishment proposals are needed'; end if;
  insert into public.punishment_rounds (season, stage, candidates) values (p_season, 'round1', c)
  on conflict (season) do update set stage = 'round1', candidates = c, advanced = '{}', eliminated = null, finalists = '{}', nfl_teams = null, winner = null, tally = '{}', tiebreaks = '[]', updated_at = now()
  where public.punishment_rounds.stage = 'closed';
  if not found then raise exception 'Punishment selection already started'; end if;
  update public.meetings set punishments_revealed = true where season = p_season;
  perform public.log_action('punishment_round1', jsonb_build_object('season', p_season));
  return c;
end $$;

create or replace function public.cast_punishment_votes(p_season text, p_proposals uuid[]) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; pr public.punishment_rounds; rnd int; need int; distinct_req boolean; x uuid;
begin
  m := public.require_member();
  select * into pr from public.punishment_rounds where season = p_season;
  if pr.stage not in ('round1', 'round2') then raise exception 'No punishment vote is open'; end if;
  rnd := case when pr.stage = 'round1' then 1 else 2 end;
  need := case when rnd = 1 then (select value::int from public.settings where key = 'punishment_round1_votes') else 1 end;
  distinct_req := (select value::boolean from public.settings where key = 'punishment_round1_distinct');
  if coalesce(array_length(p_proposals, 1), 0) <> need then raise exception 'Cast exactly % vote(s) this round', need; end if;
  if rnd = 1 and distinct_req and (select count(distinct v) from unnest(p_proposals) v) <> need then raise exception 'Choose % different proposals', need; end if;
  foreach x in array p_proposals loop
    if rnd = 1 and not (x = any (pr.candidates)) then raise exception 'Not a candidate'; end if;
    if rnd = 2 and not (x = any (pr.advanced)) then raise exception 'Not a finalist'; end if;
  end loop;
  begin
    insert into public.punishment_participation values (p_season, rnd, m.id);
  exception when unique_violation then raise exception 'You already voted this round' using errcode = '23505'; end;
  insert into public.punishment_choices (season, round, proposal_id) select p_season, rnd, v from unnest(p_proposals) v;
end $$;

-- Picks the k items with most (or, for elimination, the 1 with most) votes; random draw among ties at the cutoff.
create or replace function public.advance_punishment(p_season text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare pr public.punishment_rounds; vt jsonb; ordered uuid[]; tied uuid[]; cutoff int; picked uuid[] := '{}'; draw uuid; t1 text; t2 text; teams text[];
begin
  perform public.require_official();
  select * into pr from public.punishment_rounds where season = p_season for update;
  if pr.stage = 'round1' then
    select coalesce(jsonb_object_agg(c, n), '{}') into vt from (select c, (select count(*) from public.punishment_choices pc where pc.season = p_season and pc.round = 1 and pc.proposal_id = c) n from unnest(pr.candidates) c) s;
    -- top three; ties at the cutoff drawn randomly
    while coalesce(array_length(picked, 1), 0) < 3 loop
      select max((vt ->> c::text)::int) into cutoff from unnest(pr.candidates) c where not (c = any (picked));
      select array_agg(c) into tied from unnest(pr.candidates) c where not (c = any (picked)) and (vt ->> c::text)::int = cutoff;
      if coalesce(array_length(picked, 1), 0) + array_length(tied, 1) <= 3 then picked := picked || tied;
      else
        draw := tied[1 + public.secure_random_int(array_length(tied, 1))];
        pr.tiebreaks := pr.tiebreaks || jsonb_build_object('round', 1, 'tied', to_jsonb(tied), 'drawn', draw);
        picked := picked || draw;
      end if;
    end loop;
    update public.punishment_rounds set stage = 'round2', advanced = picked, tally = jsonb_build_object('round1', vt), tiebreaks = pr.tiebreaks, updated_at = now() where season = p_season;
  elsif pr.stage = 'round2' then
    select coalesce(jsonb_object_agg(c, n), '{}') into vt from (select c, (select count(*) from public.punishment_choices pc where pc.season = p_season and pc.round = 2 and pc.proposal_id = c) n from unnest(pr.advanced) c) s;
    select max((vt ->> c::text)::int) into cutoff from unnest(pr.advanced) c;
    select array_agg(c) into tied from unnest(pr.advanced) c where (vt ->> c::text)::int = cutoff;
    if array_length(tied, 1) = 1 then draw := tied[1];
    else draw := tied[1 + public.secure_random_int(array_length(tied, 1))]; pr.tiebreaks := pr.tiebreaks || jsonb_build_object('round', 2, 'tied', to_jsonb(tied), 'drawn', draw); end if;
    select array_agg(c) into picked from unnest(pr.advanced) c where c <> draw;
    teams := array['ARI','ATL','BAL','BUF','CAR','CHI','CIN','CLE','DAL','DEN','DET','GB','HOU','IND','JAX','KC','LAC','LAR','LV','MIA','MIN','NE','NO','NYG','NYJ','PHI','PIT','SEA','SF','TB','TEN','WAS'];
    t1 := teams[1 + public.secure_random_int(32)];
    loop t2 := teams[1 + public.secure_random_int(32)]; exit when t2 <> t1; end loop;
    update public.punishment_rounds set stage = 'round3', eliminated = draw, finalists = picked,
      nfl_teams = jsonb_build_object(picked[1]::text, t1, picked[2]::text, t2), tally = pr.tally || jsonb_build_object('round2', vt), tiebreaks = pr.tiebreaks, updated_at = now() where season = p_season;
  else
    raise exception 'Nothing to advance';
  end if;
  perform public.log_action('punishment_advance', jsonb_build_object('season', p_season));
  select to_jsonb(r) into vt from public.punishment_rounds r where season = p_season;
  return vt;
end $$;

-- Round 3: the Xbox 360 Madden CPU game is played in the room; an official records the winning team.
create or replace function public.record_madden_winner(p_season text, p_proposal uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare pr public.punishment_rounds; t text;
begin
  perform public.require_official();
  select * into pr from public.punishment_rounds where season = p_season for update;
  if pr.stage <> 'round3' or not (p_proposal = any (pr.finalists)) then raise exception 'Record the winner of round 3 only'; end if;
  update public.punishment_rounds set stage = 'done', winner = p_proposal, updated_at = now() where season = p_season;
  select title into t from public.proposals where id = p_proposal;
  insert into public.used_punishments values (t, p_season, 'Selected at the meeting') on conflict do nothing;
  perform public.log_action('punishment_winner', jsonb_build_object('season', p_season));
end $$;

create or replace function public.punishment_state(p_season text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select case when public.is_member() then
    jsonb_build_object('round', to_jsonb(r) - case when r.stage in ('round1', 'round2') then 'tally' else '' end,
      'proposals', (select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'body', p.body)) from public.proposals p where p.id = any (r.candidates)),
      'voted', (select coalesce(jsonb_agg(round), '[]') from public.punishment_participation pp where pp.season = p_season and pp.member_id = (public.current_member()).id),
      'voters', (select jsonb_object_agg(round, n) from (select round, count(*) n from public.punishment_participation pp where pp.season = p_season group by round) z))
  else null end
  from public.punishment_rounds r where r.season = p_season
$$;

-- ---------- meeting mode ----------
create or replace function public.set_meeting(p_season text, p_active boolean, p_stage text, p_current jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  insert into public.meetings (season, active, stage, current) values (p_season, coalesce(p_active, false), coalesce(p_stage, 'agenda'), coalesce(p_current, '{}'))
  on conflict (season) do update set active = coalesce(p_active, meetings.active), stage = coalesce(p_stage, meetings.stage), current = coalesce(p_current, meetings.current), updated_at = now();
end $$;

create or replace function public.reveal_punishments(p_season text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  insert into public.meetings (season, punishments_revealed) values (p_season, true) on conflict (season) do update set punishments_revealed = true, updated_at = now();
  perform public.log_action('reveal_punishments', jsonb_build_object('season', p_season));
end $$;

-- ---------- draft lottery (G1) ----------
-- inputs: {"picks":[{"pick_id","original_team","current_team","rank","base","bonus","entries","traded":bool}], "notes":...}
create table public.lottery_draws (
  season text primary key, -- draft season
  status text not null check (status in ('prepared', 'locked', 'drawn')),
  inputs jsonb not null,
  flags jsonb not null default '[]',
  flags_cleared_note text,
  prepared_by uuid references public.members(id), prepared_at timestamptz,
  locked_by uuid references public.members(id), locked_at timestamptz,
  drawn_by uuid references public.members(id), drawn_at timestamptz,
  results jsonb
);

create or replace function public.lottery_prepare(p_season text, p_inputs jsonb, p_flags jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; n int; total int; bad int;
begin
  m := public.require_official();
  n := jsonb_array_length(p_inputs -> 'picks');
  if n <> 4 then raise exception 'G1 needs exactly four lottery picks (got %)', n; end if;
  select count(*) filter (where (x ->> 'entries')::int <> (x ->> 'base')::int + (x ->> 'bonus')::int or (x ->> 'entries')::int <= 0
                                 or (x ->> 'base')::int not between 11 and 14 or (x ->> 'bonus')::int not between 0 and 2),
         sum((x ->> 'entries')::int)
    into bad, total from jsonb_array_elements(p_inputs -> 'picks') x;
  if bad > 0 then raise exception 'Entries must equal base (11–14) plus bonus (0–2)'; end if;
  if (select count(distinct x ->> 'pick_id') from jsonb_array_elements(p_inputs -> 'picks') x) <> 4 then raise exception 'Duplicate pick'; end if;
  insert into public.lottery_draws (season, status, inputs, flags, prepared_by, prepared_at) values (p_season, 'prepared', p_inputs, coalesce(p_flags, '[]'), m.id, now())
  on conflict (season) do update set inputs = excluded.inputs, flags = excluded.flags, flags_cleared_note = null, prepared_by = m.id, prepared_at = now()
  where public.lottery_draws.status = 'prepared';
  if not found then raise exception 'The lottery inputs are locked'; end if;
  perform public.log_action('lottery_prepare', jsonb_build_object('season', p_season, 'total', total));
end $$;

create or replace function public.lottery_clear_flags(p_season text, p_note text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  if length(coalesce(p_note, '')) < 5 then raise exception 'Explain the ruling on the flagged items'; end if;
  update public.lottery_draws set flags_cleared_note = p_note where season = p_season and status = 'prepared';
  perform public.log_action('lottery_flags', jsonb_build_object('season', p_season, 'note', p_note));
end $$;

create or replace function public.lottery_lock(p_season text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; d public.lottery_draws;
begin
  m := public.require_official();
  select * into d from public.lottery_draws where season = p_season for update;
  if d.season is null or d.status <> 'prepared' then raise exception 'Nothing to lock'; end if;
  if jsonb_array_length(d.flags) > 0 and d.flags_cleared_note is null then raise exception 'Resolve flagged items before locking'; end if;
  update public.lottery_draws set status = 'locked', locked_by = m.id, locked_at = now() where season = p_season;
  perform public.log_action('lottery_lock', jsonb_build_object('season', p_season));
end $$;

-- Atomic, once per season. Weighted draw without replacement: after each pick, remove only the winning pick's entries.
create or replace function public.lottery_draw(p_season text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; d public.lottery_draws; pool jsonb; res jsonb := '[]'; total int; ticket int; acc int; x jsonb; i int; win jsonb;
begin
  m := public.require_official();
  select * into d from public.lottery_draws where season = p_season for update; -- serializes simultaneous clicks
  if d.season is null then raise exception 'Prepare and lock the lottery first'; end if;
  if d.status = 'drawn' then raise exception 'The % lottery has already been drawn', p_season using errcode = '23505'; end if;
  if d.status <> 'locked' then raise exception 'Lock the inputs before drawing'; end if;
  pool := d.inputs -> 'picks';
  for i in 1..4 loop
    select sum((e ->> 'entries')::int) into total from jsonb_array_elements(pool) e;
    ticket := public.secure_random_int(total);
    acc := 0; win := null;
    for x in select * from jsonb_array_elements(pool) loop
      acc := acc + (x ->> 'entries')::int;
      if ticket < acc then win := x; exit; end if;
    end loop;
    res := res || jsonb_build_array(jsonb_build_object('slot', '1.0' || i, 'pick_id', win ->> 'pick_id', 'original_team', win ->> 'original_team', 'current_team', win ->> 'current_team',
      'entries', (win ->> 'entries')::int, 'pool_total', total, 'ticket', ticket + 1));
    select coalesce(jsonb_agg(e), '[]') into pool from jsonb_array_elements(pool) e where e ->> 'pick_id' <> win ->> 'pick_id';
  end loop;
  update public.lottery_draws set status = 'drawn', results = res, drawn_by = m.id, drawn_at = now() where season = p_season;
  perform public.log_action('lottery_draw', jsonb_build_object('season', p_season));
  return res;
end $$;

-- ---------- schedules (C2) ----------
create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  season text not null,
  weeks jsonb not null, -- [[["teamA","teamB"], ...5], ...14]
  min_gap int not null default 3,
  status text not null default 'draft' check (status in ('draft', 'published')),
  revealed_weeks int not null default 0,
  created_by uuid references public.members(id),
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create unique index one_published_schedule on public.schedules (season) where status = 'published';

create or replace function public.validate_schedule(p_weeks jsonb, p_min_gap int) returns text[]
language plpgsql stable set search_path = public, extensions as $$
declare errs text[] := '{}'; w int; g jsonb; a text; b text; seen text[]; cnt int; rival jsonb := '{}'; t record; u record; want int; got int; last jsonb := '{}'; k text;
begin
  if jsonb_array_length(p_weeks) <> 14 then errs := errs || format('Expected 14 weeks, found %s', jsonb_array_length(p_weeks)); return errs; end if;
  for w in 0..13 loop
    seen := '{}';
    if jsonb_array_length(p_weeks -> w) <> 5 then errs := errs || format('Week %s has %s games', w + 1, jsonb_array_length(p_weeks -> w)); end if;
    for g in select * from jsonb_array_elements(p_weeks -> w) loop
      a := g ->> 0; b := g ->> 1;
      if a = any (seen) or b = any (seen) or a = b then errs := errs || format('Week %s: a team plays twice', w + 1); end if;
      seen := seen || a || b;
      if w = 0 then
        if (select division from public.teams where id = a) = (select division from public.teams where id = b) then errs := errs || format('Week 1: %s vs %s is not cross-division (Rivalry Week)', a, b); end if;
        rival := rival || jsonb_build_object(a, b, b, a);
      end if;
      k := least(a, b) || '|' || greatest(a, b);
      if last ? k and w - (last ->> k)::int - 1 < p_min_gap then errs := errs || format('%s vs %s: Weeks %s and %s are too close', a, b, (last ->> k)::int + 1, w + 1); end if;
      last := last || jsonb_build_object(k, w);
    end loop;
    if (select count(*) from public.teams where not (id = any (seen))) > 0 then errs := errs || format('Week %s: not every team plays', w + 1); end if;
  end loop;
  for t in select id, division from public.teams loop
    for u in select id, division from public.teams where id > t.id loop
      want := case when t.division = u.division then 2 when rival ->> t.id = u.id then 2 else 1 end;
      select count(*) into got from jsonb_array_elements(p_weeks) wk, jsonb_array_elements(wk) gg where (gg ->> 0 = t.id and gg ->> 1 = u.id) or (gg ->> 0 = u.id and gg ->> 1 = t.id);
      if got <> want then errs := errs || format('%s vs %s: %s meeting(s), expected %s', t.id, u.id, got, want); end if;
    end loop;
  end loop;
  return errs;
end $$;

create or replace function public.save_schedule(p_season text, p_weeks jsonb, p_min_gap int) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; errs text[]; v uuid;
begin
  m := public.require_official();
  errs := public.validate_schedule(p_weeks, coalesce(p_min_gap, 3));
  if array_length(errs, 1) > 0 then raise exception 'Schedule is not valid: %', array_to_string(errs[1:5], '; '); end if;
  insert into public.schedules (season, weeks, min_gap, created_by) values (p_season, p_weeks, coalesce(p_min_gap, 3), m.id) returning id into v;
  perform public.log_action('schedule_save', jsonb_build_object('season', p_season, 'id', v));
  return v;
end $$;

create or replace function public.publish_schedule(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare s public.schedules;
begin
  perform public.require_official();
  select * into s from public.schedules where id = p_id for update;
  if s.id is null then raise exception 'No such schedule'; end if;
  if exists (select 1 from public.schedules where season = s.season and status = 'published') then raise exception 'A schedule is already published for %', s.season; end if;
  update public.schedules set status = 'published', published_at = now() where id = p_id;
  perform public.log_action('schedule_publish', jsonb_build_object('id', p_id));
end $$;

create or replace function public.reveal_schedule_week(p_season text, p_weeks int) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare v int;
begin
  perform public.require_official();
  update public.schedules set revealed_weeks = greatest(0, least(14, p_weeks)) where season = p_season and status = 'published' returning revealed_weeks into v;
  return v;
end $$;

-- Public: published weeks up to the reveal point (officials see everything).
create or replace function public.published_schedule(p_season text) returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object('id', s.id, 'revealed_weeks', s.revealed_weeks, 'published_at', s.published_at,
    'weeks', case when public.is_official() then s.weeks else (select coalesce(jsonb_agg(w order by i), '[]') from jsonb_array_elements(s.weeks) with ordinality as x(w, i) where i <= s.revealed_weeks) end)
  from public.schedules s where s.season = p_season and s.status = 'published'
$$;

-- ---------- row level security ----------
alter table public.teams enable row level security;
alter table public.members enable row level security;
alter table public.official_actions enable row level security;
alter table public.settings enable row level security;
alter table public.calendar_overrides enable row level security;
alter table public.announcements enable row level security;
alter table public.proposal_windows enable row level security;
alter table public.used_punishments enable row level security;
alter table public.proposals enable row level security;
alter table public.meetings enable row level security;
alter table public.ballot_items enable row level security;
alter table public.ballot_participation enable row level security;
alter table public.ballot_choices enable row level security;
alter table public.punishment_rounds enable row level security;
alter table public.punishment_participation enable row level security;
alter table public.punishment_choices enable row level security;
alter table public.lottery_draws enable row level security;
alter table public.schedules enable row level security;

create policy teams_read on public.teams for select using (true);
create policy members_read on public.members for select to authenticated using (public.is_member());
create policy actions_read on public.official_actions for select to authenticated using (public.is_official());
create policy settings_read on public.settings for select using (true);
create policy cal_read on public.calendar_overrides for select using (true);
create policy ann_read on public.announcements for select using (publish_at <= now() and (expires_at is null or expires_at > now()) or public.is_official());
create policy windows_read on public.proposal_windows for select using (true);
create policy used_read on public.used_punishments for select using (true);
create policy meetings_read on public.meetings for select to authenticated using (public.is_member());
create policy lottery_read on public.lottery_draws for select using (status in ('locked', 'drawn') or public.is_official());
create policy schedules_read on public.schedules for select to authenticated using (public.is_official());
-- proposals, ballots, choices, punishment tables: no select policies (read through the functions above).

revoke all on all tables in schema public from anon, authenticated;
grant select on public.teams, public.settings, public.calendar_overrides, public.announcements, public.proposal_windows, public.used_punishments, public.lottery_draws to anon, authenticated;
grant select on public.members, public.meetings, public.official_actions, public.schedules to authenticated;
revoke execute on all functions in schema public from public;
grant execute on function public.submit_public, public.visible_proposals, public.ballot_summary, public.published_schedule, public.punishment_state, public.ballot_turnout, public.is_member, public.is_official to anon, authenticated;
grant execute on function public.submit_proposal, public.withdraw_proposal, public.cast_rule_vote, public.cast_punishment_votes, public.current_member,
  public.set_setting, public.upsert_calendar_override, public.post_announcement, public.delete_announcement, public.set_proposal_window, public.set_member_email,
  public.moderate_public, public.create_ballot_item, public.set_ballot_status, public.record_manual_vote, public.close_ballot,
  public.start_punishment_round1, public.advance_punishment, public.record_madden_winner, public.set_meeting, public.reveal_punishments,
  public.lottery_prepare, public.lottery_clear_flags, public.lottery_lock, public.lottery_draw,
  public.save_schedule, public.publish_schedule, public.reveal_schedule_week, public.validate_schedule to authenticated;

-- GLDL: join with a league code. Owners create their own account (email + their own password),
-- enter the league code once, and pick their name. Nothing is emailed, so no email service is needed.

create table public.league_secrets (id int primary key check (id = 1), join_hash text not null, updated_at timestamptz not null default now());
alter table public.league_secrets enable row level security; -- no policies: readable only inside the functions below

create table public.join_attempts (user_id uuid not null, at timestamptz not null default now());
alter table public.join_attempts enable row level security;

-- Run once from the Supabase SQL editor. Not callable from the website.
create or replace function public.admin_set_join_code(p_code text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if length(trim(coalesce(p_code, ''))) < 6 then raise exception 'Use a league code of at least 6 characters'; end if;
  insert into public.league_secrets values (1, crypt(trim(p_code), gen_salt('bf')), now())
  on conflict (id) do update set join_hash = excluded.join_hash, updated_at = now();
end $$;

-- Officials can change the code from the Official panel.
create or replace function public.set_join_code(p_code text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  perform public.admin_set_join_code(p_code);
  perform public.log_action('join_code', '{}'::jsonb);
end $$;

-- Names still waiting to be claimed. Shown on the sign-up form.
create or replace function public.open_spots() returns table (person_id text, display_name text, team_id text)
language sql stable security definer set search_path = public, extensions as $$
  select m.person_id, m.display_name, m.team_id from public.members m where m.user_id is null and m.active order by m.display_name
$$;

-- Link the signed-in account to an owner. One account per owner; a claimed name can't be claimed again.
-- A wrong code returns null (and counts toward the lockout) instead of an error.
create or replace function public.claim_member(p_code text, p_person text) returns public.members
language plpgsql security definer set search_path = public, extensions as $$
declare s public.league_secrets; m public.members; e text;
begin
  if auth.uid() is null then raise exception 'Create your account first'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'This account is already linked to an owner'; end if;
  if (select count(*) from public.join_attempts where user_id = auth.uid() and at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many wrong codes. Try again in an hour or ask a League Official.';
  end if;
  select * into s from public.league_secrets where id = 1;
  if s.id is null then raise exception 'The league code hasn''t been set up yet. Ask a League Official.'; end if;
  if crypt(trim(coalesce(p_code, '')), s.join_hash) <> s.join_hash then
    -- returning (not raising) keeps this attempt on record for the lockout; the site shows "wrong code" for an empty result
    insert into public.join_attempts (user_id) values (auth.uid());
    return null;
  end if;
  select * into m from public.members where person_id = p_person and active for update;
  if m.id is null then raise exception 'Pick your name from the list'; end if;
  if m.user_id is not null then raise exception '% already has an account. If that isn''t you, tell a League Official.', m.display_name; end if;
  select email into e from auth.users where id = auth.uid();
  update public.members set user_id = auth.uid(), email = lower(coalesce(e, m.email)) where id = m.id returning * into m;
  delete from public.join_attempts where user_id = auth.uid();
  insert into public.official_actions (member_id, action, detail) values (m.id, 'claim', jsonb_build_object('person', m.person_id));
  return m;
end $$;

-- Officials can free a name (wrong person claimed it, or an owner lost their password and is starting over).
create or replace function public.unlink_member(p_member uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform public.require_official();
  update public.members set user_id = null where id = p_member;
  perform public.log_action('unlink', jsonb_build_object('member', p_member));
end $$;

revoke execute on function public.admin_set_join_code(text) from public, anon, authenticated;
revoke execute on function public.set_join_code(text), public.open_spots(), public.claim_member(text, text), public.unlink_member(uuid) from public;
grant execute on function public.open_spots() to anon, authenticated;
grant execute on function public.claim_member(text, text), public.set_join_code(text), public.unlink_member(uuid) to authenticated;

-- GLDL seed: 10 teams and 11 owner spots. Owners claim their spot themselves with the league code
-- (see supabase/migrations/20261219000002_join_code.sql); the placeholder emails are replaced when they do.
insert into public.teams (id, name, division) values
  ('kyle-gaunder', 'Kyle Gaunder', 1), ('alex-warman', 'Alex Warman', 1), ('lucas-meyer', 'Lucas Meyer', 1),
  ('colin-brushwyler', 'Colin Brushwyler', 1), ('john-baird', 'John Baird', 1),
  ('ryan-gaunder', 'Ryan Gaunder', 2), ('jake-taylor', 'Jake Taylor', 2), ('kyle-krager', 'Kyle Krager', 2),
  ('creighton-lee', 'Creighton Lee', 2), ('curtis-josiah', 'Curtis Elliot & Josiah Goff', 2)
on conflict (id) do nothing;

insert into public.members (email, person_id, display_name, team_id, official_rank) values
  ('ryan-gaunder@invite.gldl.invalid', 'ryan-gaunder', 'Ryan Gaunder', 'ryan-gaunder', 1),
  ('alex-warman@invite.gldl.invalid', 'alex-warman', 'Alex Warman', 'alex-warman', 2),
  ('kyle-gaunder@invite.gldl.invalid', 'kyle-gaunder', 'Kyle Gaunder', 'kyle-gaunder', 3),
  ('lucas-meyer@invite.gldl.invalid', 'lucas-meyer', 'Lucas Meyer', 'lucas-meyer', null),
  ('colin-brushwyler@invite.gldl.invalid', 'colin-brushwyler', 'Colin Brushwyler', 'colin-brushwyler', null),
  ('john-baird@invite.gldl.invalid', 'john-baird', 'John Baird', 'john-baird', null),
  ('jake-taylor@invite.gldl.invalid', 'jake-taylor', 'Jake Taylor', 'jake-taylor', null),
  ('kyle-krager@invite.gldl.invalid', 'kyle-krager', 'Kyle Krager', 'kyle-krager', null),
  ('creighton-lee@invite.gldl.invalid', 'creighton-lee', 'Creighton Lee', 'creighton-lee', null),
  ('curtis-elliot@invite.gldl.invalid', 'curtis-elliot', 'Curtis Elliot', 'curtis-josiah', null),
  ('josiah-goff@invite.gldl.invalid', 'josiah-goff', 'Josiah Goff', 'curtis-josiah', null)
on conflict (person_id) do nothing;

-- ===== Update 3 (Dec 20, 2026): officials tools, keepers, password reset codes, retirement requests =====
-- GLDL update 3 (Dec 20, 2026): lottery safety, password reset codes, keepers, retirement requests.
-- Additive only: no existing rows are changed or removed. Safe to run on the live project.

-- ---------- lottery ----------
-- A traded lottery pick stays at its base entries: the server refuses any bonus on a traded pick.
create or replace function public.lottery_prepare(p_season text, p_inputs jsonb, p_flags jsonb) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; n int; total int; bad int; traded_bonus int;
begin
  m := public.require_official();
  n := jsonb_array_length(p_inputs -> 'picks');
  if n <> 4 then raise exception 'G1 needs exactly four lottery picks (got %)', n; end if;
  select count(*) filter (where (x ->> 'entries')::int <> (x ->> 'base')::int + (x ->> 'bonus')::int or (x ->> 'entries')::int <= 0
                                 or (x ->> 'base')::int not between 11 and 14 or (x ->> 'bonus')::int not between 0 and 2),
         count(*) filter (where coalesce((x ->> 'traded')::boolean, false) and (x ->> 'bonus')::int <> 0),
         sum((x ->> 'entries')::int)
    into bad, traded_bonus, total from jsonb_array_elements(p_inputs -> 'picks') x;
  if bad > 0 then raise exception 'Entries must equal base (11–14) plus bonus (0–2)'; end if;
  if traded_bonus > 0 then raise exception 'A traded lottery pick stays at its base entries; it cannot carry bonus entries'; end if;
  if (select count(distinct x ->> 'pick_id') from jsonb_array_elements(p_inputs -> 'picks') x) <> 4 then raise exception 'Duplicate pick'; end if;
  insert into public.lottery_draws (season, status, inputs, flags, prepared_by, prepared_at) values (p_season, 'prepared', p_inputs, coalesce(p_flags, '[]'), m.id, now())
  on conflict (season) do update set inputs = excluded.inputs, flags = excluded.flags, flags_cleared_note = null, prepared_by = m.id, prepared_at = now()
  where public.lottery_draws.status = 'prepared';
  if not found then raise exception 'The lottery inputs are locked'; end if;
  perform public.log_action('lottery_prepare', jsonb_build_object('season', p_season, 'total', total));
end $$;

-- Undo an accidental lock before the draw. A drawn lottery can never be unlocked or changed.
create or replace function public.lottery_unlock(p_season text, p_reason text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare d public.lottery_draws;
begin
  perform public.require_official();
  if length(coalesce(trim(p_reason), '')) < 5 then raise exception 'Say why the lock is being undone'; end if;
  select * into d from public.lottery_draws where season = p_season for update;
  if d.season is null then raise exception 'There is no % lottery to unlock', p_season; end if;
  if d.status = 'drawn' then raise exception 'The % lottery has been drawn. Official results are permanent.', p_season; end if;
  if d.status <> 'locked' then raise exception 'The % lottery is not locked', p_season; end if;
  update public.lottery_draws set status = 'prepared', locked_by = null, locked_at = null where season = p_season;
  perform public.log_action('lottery_unlock', jsonb_build_object('season', p_season, 'reason', p_reason));
end $$;

-- ---------- password reset codes ----------
-- An official issues a one-time code; the owner uses it with their email to choose a new password.
-- Officials never see or set the password. Codes are stored hashed and expire after 24 hours.
create table if not exists public.password_resets (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  code_hash text not null,
  issued_by uuid references public.members(id),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  used_at timestamptz,
  attempts int not null default 0
);
alter table public.password_resets enable row level security; -- no policies: functions only

create or replace function public.issue_password_reset(p_member uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; target public.members; code text;
begin
  m := public.require_official();
  select * into target from public.members where id = p_member;
  if target.id is null or target.user_id is null then raise exception 'That owner hasn’t created an account yet'; end if;
  code := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10));
  update public.password_resets set used_at = now() where member_id = p_member and used_at is null; -- one live code at a time
  insert into public.password_resets (member_id, code_hash, issued_by) values (p_member, crypt(code, gen_salt('bf')), m.id);
  perform public.log_action('password_reset_issued', jsonb_build_object('member', p_member));
  return code;
end $$;

create or replace function public.redeem_password_reset(p_email text, p_code text, p_new_password text) returns boolean
language plpgsql security definer set search_path = public, extensions, auth as $$
declare target public.members; r public.password_resets;
begin
  if length(coalesce(p_new_password, '')) < 8 then raise exception 'Use a password of at least 8 characters'; end if;
  select * into target from public.members where lower(email) = lower(trim(p_email)) and user_id is not null;
  if target.id is null then raise exception 'That email or code isn’t right'; end if;
  select * into r from public.password_resets where member_id = target.id and used_at is null and expires_at > now() order by issued_at desc limit 1 for update;
  if r.id is null then raise exception 'That email or code isn’t right, or the code has expired'; end if;
  if r.attempts >= 5 then raise exception 'Too many tries with this code. Ask a League Official for a new one.'; end if;
  if crypt(upper(trim(coalesce(p_code, ''))), r.code_hash) <> r.code_hash then
    update public.password_resets set attempts = attempts + 1 where id = r.id;
    return false; -- returning (not raising) keeps the attempt count
  end if;
  update auth.users set encrypted_password = crypt(p_new_password, gen_salt('bf')) where id = target.user_id;
  update public.password_resets set used_at = now() where id = r.id;
  insert into public.official_actions (member_id, action, detail) values (target.id, 'password_reset_used', '{}'::jsonb);
  return true;
end $$;

-- ---------- keepers (D2: up to 20, due June 30 at 11:59 PM ET) ----------
create table if not exists public.keeper_selections (
  season text not null, -- the upcoming season the keepers carry into
  team_id text not null references public.teams(id),
  player_ids jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft', 'submitted', 'final')),
  updated_by uuid references public.members(id),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  official_note text,
  primary key (season, team_id)
);
alter table public.keeper_selections enable row level security;
insert into public.settings values ('keepers_enabled', 'true') on conflict (key) do nothing;

create or replace function public.keeper_deadline(p_season text) returns timestamptz
language sql stable set search_path = public, extensions as $$
  select coalesce((select (value #>> '{}')::timestamptz from public.settings where key = 'keeper_deadline_' || p_season),
                  ((p_season || '-06-30 23:59:00')::timestamp at time zone 'America/Detroit'))
$$;

create or replace function public.save_keepers(p_season text, p_players jsonb, p_submit boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; n int; cur public.keeper_selections;
begin
  m := public.require_member();
  if now() > public.keeper_deadline(p_season) then raise exception 'The keeper deadline has passed (D2). Ask the Commissioner.'; end if;
  if jsonb_typeof(p_players) <> 'array' then raise exception 'Send a list of players'; end if;
  select count(distinct v) into n from jsonb_array_elements_text(p_players) v;
  if n <> jsonb_array_length(p_players) then raise exception 'A player is listed twice'; end if;
  if n > 20 then raise exception 'D2 allows at most 20 keepers (you picked %)', n; end if;
  select * into cur from public.keeper_selections where season = p_season and team_id = m.team_id;
  if cur.status = 'final' then raise exception 'Your keepers were finalized by a League Official'; end if;
  insert into public.keeper_selections (season, team_id, player_ids, status, updated_by, updated_at, submitted_at)
  values (p_season, m.team_id, p_players, case when p_submit then 'submitted' else 'draft' end, m.id, now(), case when p_submit then now() end)
  on conflict (season, team_id) do update set player_ids = excluded.player_ids, status = excluded.status, updated_by = m.id, updated_at = now(),
    submitted_at = case when p_submit then now() else keeper_selections.submitted_at end;
end $$;

-- Owners see their own team; everyone sees all teams after the deadline; officials always see all.
create or replace function public.visible_keepers(p_season text)
returns table (team_id text, player_ids jsonb, status text, updated_at timestamptz, submitted_at timestamptz, official_note text, mine boolean)
language plpgsql stable security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.current_member();
  return query select k.team_id, k.player_ids, k.status, k.updated_at, k.submitted_at, k.official_note, (m.id is not null and k.team_id = m.team_id)
  from public.keeper_selections k
  where k.season = p_season and (m.official_rank is not null or (m.id is not null and k.team_id = m.team_id) or now() > public.keeper_deadline(p_season));
end $$;

create or replace function public.official_set_keepers(p_season text, p_team text, p_players jsonb, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; n int;
begin
  m := public.require_official();
  if p_status not in ('draft', 'submitted', 'final') then raise exception 'Unknown status'; end if;
  select count(distinct v) into n from jsonb_array_elements_text(p_players) v;
  if n <> jsonb_array_length(p_players) then raise exception 'A player is listed twice'; end if;
  if n > 20 then raise exception 'D2 allows at most 20 keepers'; end if;
  insert into public.keeper_selections (season, team_id, player_ids, status, updated_by, updated_at, official_note)
  values (p_season, p_team, p_players, p_status, m.id, now(), p_note)
  on conflict (season, team_id) do update set player_ids = excluded.player_ids, status = excluded.status, updated_by = m.id, updated_at = now(), official_note = excluded.official_note;
  perform public.log_action('keepers_set', jsonb_build_object('season', p_season, 'team', p_team, 'status', p_status));
end $$;

-- ---------- retirement requests (A3) ----------
-- A request never removes access, the roster, picks or history. Officials review it; the handoff happens under league rules.
create table if not exists public.retire_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  team_id text not null references public.teams(id),
  reason text check (length(reason) <= 200),
  message text check (length(message) <= 2000),
  effective text check (length(effective) <= 120),
  status text not null default 'pending' check (status in ('pending', 'withdrawn', 'acknowledged', 'completed', 'declined')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.members(id),
  reviewed_at timestamptz,
  review_note text check (length(review_note) <= 2000)
);
alter table public.retire_requests enable row level security;
create unique index if not exists one_open_retire_request on public.retire_requests (member_id) where status in ('pending', 'acknowledged');

create or replace function public.request_retire(p_reason text, p_message text, p_effective text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members; v uuid;
begin
  m := public.require_member();
  insert into public.retire_requests (member_id, team_id, reason, message, effective) values (m.id, m.team_id, nullif(trim(p_reason), ''), nullif(trim(p_message), ''), nullif(trim(p_effective), ''))
  returning id into v;
  insert into public.official_actions (member_id, action, detail) values (m.id, 'retire_request', jsonb_build_object('id', v));
  return v;
exception when unique_violation then raise exception 'You already have an open request. Withdraw it first to send a new one.';
end $$;

create or replace function public.withdraw_retire(p_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.require_member();
  update public.retire_requests set status = 'withdrawn' where id = p_id and member_id = m.id and status in ('pending', 'acknowledged');
  if not found then raise exception 'Nothing to withdraw'; end if;
end $$;

create or replace function public.visible_retire_requests()
returns table (id uuid, member_name text, team_id text, reason text, message text, effective text, status text, created_at timestamptz, reviewed_at timestamptz, review_note text, mine boolean)
language plpgsql stable security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.current_member();
  if m.id is null then return; end if;
  return query select r.id, x.display_name, r.team_id, r.reason, r.message, r.effective, r.status, r.created_at, r.reviewed_at, r.review_note, r.member_id = m.id
  from public.retire_requests r join public.members x on x.id = r.member_id
  where m.official_rank is not null or r.member_id = m.id
  order by r.created_at desc;
end $$;

create or replace function public.review_retire(p_id uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.require_official();
  if p_status not in ('acknowledged', 'completed', 'declined') then raise exception 'Unknown status'; end if;
  update public.retire_requests set status = p_status, review_note = p_note, reviewed_by = m.id, reviewed_at = now() where id = p_id and status not in ('withdrawn');
  if not found then raise exception 'That request was withdrawn or does not exist'; end if;
  perform public.log_action('retire_review', jsonb_build_object('id', p_id, 'status', p_status));
end $$;

-- ---------- grants ----------
revoke execute on function public.lottery_unlock(text, text), public.issue_password_reset(uuid), public.redeem_password_reset(text, text, text),
  public.keeper_deadline(text), public.save_keepers(text, jsonb, boolean), public.visible_keepers(text), public.official_set_keepers(text, text, jsonb, text, text),
  public.request_retire(text, text, text), public.withdraw_retire(uuid), public.visible_retire_requests(), public.review_retire(uuid, text, text) from public;
grant execute on function public.redeem_password_reset(text, text, text), public.keeper_deadline(text) to anon, authenticated;
grant execute on function public.lottery_unlock(text, text), public.issue_password_reset(uuid), public.save_keepers(text, jsonb, boolean), public.visible_keepers(text),
  public.official_set_keepers(text, text, jsonb, text, text), public.request_retire(text, text, text), public.withdraw_retire(uuid), public.visible_retire_requests(),
  public.review_retire(uuid, text, text) to authenticated;

-- ===== Update 4 (Dec 20, 2026): daily player value snapshots =====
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

-- ===== Update 5 =====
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
