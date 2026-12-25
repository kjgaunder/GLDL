-- GLDL update 11: the draft lottery draws itself. Paste all of this into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once. It adds one empty column and three functions and changes no existing data.

-- GLDL update 11 (Dec 25, 2026): once an official has checked and LOCKED the lottery's entries, the draw happens by
-- itself at the time set for it. At or after that time the first page to ask makes the server draw, once, with the
-- same secure random numbers as the officials' button; everyone after that gets the saved result. Nothing is drawn
-- early (the server's clock decides, not the phone's), and nothing is drawn if the entries were never locked.
alter table public.lottery_draws add column if not exists draw_at timestamptz;

-- The draw itself, shared by the officials' button and the automatic draw. Not callable from the site.
create or replace function public.lottery_do_draw(p_season text, p_by uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare d public.lottery_draws; pool jsonb; res jsonb := '[]'; total int; ticket int; acc int; x jsonb; i int; win jsonb;
begin
  select * into d from public.lottery_draws where season = p_season for update; -- serializes simultaneous requests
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
  update public.lottery_draws set status = 'drawn', results = res, drawn_by = p_by, drawn_at = now() where season = p_season;
  insert into public.official_actions (member_id, action, detail) values (p_by, 'lottery_draw', jsonb_build_object('season', p_season, 'automatic', p_by is null));
  return res;
end $$;

-- The officials' button, as before.
create or replace function public.lottery_draw(p_season text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare m public.members;
begin
  m := public.require_official();
  return public.lottery_do_draw(p_season, m.id);
end $$;

-- Officials: when the locked lottery draws itself. No time = it waits for the button.
create or replace function public.lottery_set_time(p_season text, p_at timestamptz) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare d public.lottery_draws;
begin
  perform public.require_official();
  select * into d from public.lottery_draws where season = p_season for update;
  if d.season is null or d.status = 'prepared' then raise exception 'Lock the inputs first'; end if;
  if d.status = 'drawn' then raise exception 'The % lottery has already been drawn', p_season; end if;
  if p_at is not null and p_at <= now() then raise exception 'That time has already passed. Use the button to draw now'; end if;
  update public.lottery_draws set draw_at = p_at where season = p_season;
  perform public.log_action('lottery_time', jsonb_build_object('season', p_season, 'at', p_at));
end $$;

-- Anyone's page may ask; the server draws only if the entries are locked and the set time has come. True = drawn now.
-- A lock made after the set time never draws by itself (an unlock and a new lock can't set it off by surprise).
create or replace function public.lottery_draw_due(p_season text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
declare d public.lottery_draws;
begin
  select * into d from public.lottery_draws where season = p_season for update;
  if d.season is null or d.status <> 'locked' or d.draw_at is null or d.draw_at > now() or d.locked_at >= d.draw_at then return false; end if;
  perform public.lottery_do_draw(p_season, null);
  return true;
end $$;

revoke all on function public.lottery_do_draw(text, uuid) from public, anon, authenticated;
revoke all on function public.lottery_set_time(text, timestamptz) from public, anon;
grant execute on function public.lottery_set_time(text, timestamptz) to authenticated;
revoke all on function public.lottery_draw_due(text) from public;
grant execute on function public.lottery_draw_due(text) to anon, authenticated;
