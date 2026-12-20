-- GLDL update 3. For the live project that already ran SETUP.sql.
-- Supabase → SQL Editor → New query → paste this whole file → Run. Safe to run more than once.
-- Adds: safe lottery unlock, traded-pick lottery guard, password reset codes, keepers (max 20), retirement requests.
-- It doesn't change or delete any existing data.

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
