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
