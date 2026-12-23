-- Checks for update 8 on a local Postgres: apply auth_stub.sql, net_stub.sql and every migration (dropping the
-- pg_net/pg_cron 'create extension' lines), then run this file. Expected errors are the refusals noted beside each step.

\set ON_ERROR_STOP 0
\pset pager off
insert into public.teams values ('t1', 'Team 1', 1), ('t2', 'Team 2', 2) on conflict do nothing;
insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'kyle@x', ''), ('00000000-0000-0000-0000-000000000002', 'alex@x', ''), ('00000000-0000-0000-0000-000000000003', 'jake@x', '');
insert into public.members (id, user_id, email, person_id, display_name, team_id, official_rank) values
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'kyle@x', 'kyle-gaunder', 'Kyle Gaunder', 't1', 3),
 ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'alex@x', 'alex-warman', 'Alex Warman', 't2', null),
 ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', 'jake@x', 'jake-taylor', 'Jake Taylor', 't2', null);
create function pg_temp.as_user(n int) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', case when n = 0 then '' else '00000000-0000-0000-0000-00000000000' || n end, false); end $$;

\echo '--- awards: owner refused, official saves, everyone reads'
select pg_temp.as_user(2); set role authenticated;
select public.set_award_winners('2026', 'MVP', '[{"people":["alex-warman"],"player_id":"4984","player":"Josh Allen"}]', null);
reset role; select pg_temp.as_user(1); set role authenticated;
select public.set_award_winners('2026', 'MVP', '[{"people":["alex-warman"],"player_id":"4984","player":"Josh Allen"}]', 'Clear winner');
select public.set_award_winners('2026', 'Best Hair', '[{"people":["alex-warman"]}]', null);
select public.set_award_winners('2026', 'Trade Maker', '[{"player":"nobody"}]', null);
reset role; set role anon; select season, award, winners, note from public.award_winners;
reset role; select pg_temp.as_user(1); set role authenticated; select public.set_award_winners('2026', 'MVP', '[]', null); reset role; select count(*) as awards_after_clear from public.award_winners;

\echo '--- picks: closed until a lock is set'
select pg_temp.as_user(2); set role authenticated;
select public.submit_pick('2026', 16, '3-8', 3);
reset role; select pg_temp.as_user(2); set role authenticated;
select public.set_pick_locks('2026', jsonb_build_array(jsonb_build_object('week', 16, 'lock_at', now() + interval '2 days')));
reset role; select pg_temp.as_user(1); set role authenticated;
select public.set_pick_locks('2026', jsonb_build_array(jsonb_build_object('week', 16, 'lock_at', now() + interval '2 days'), jsonb_build_object('week', 15, 'lock_at', now() - interval '5 days'))) as locks_set;
reset role; select pg_temp.as_user(2); set role authenticated;
select public.submit_pick('2026', 16, '3-8', 3);
select public.submit_pick('2026', 16, '3-8', 5);
select public.submit_pick('2026', 16, '8-3', 8);
select public.submit_pick('2026', 16, '1-2', 2);
reset role; select pg_temp.as_user(3); set role authenticated;
select public.submit_pick('2026', 16, '3-8', 8);
select public.submit_pick('2026', 15, '3-8', 8);
\echo 'jake sees only his own before the lock:'
select public.week_picks('2026', 16);
reset role; set role anon; select public.week_picks('2026', 16) as anon_view; select * from public.picks;
select public.submit_pick('2026', 16, '3-8', 3);
reset role;
\echo '--- after the lock everyone sees them'
update public.pick_locks set lock_at = now() - interval '1 minute' where week = 16;
set role anon; select jsonb_array_length(public.week_picks('2026', 16) -> 'picks') as anon_sees, public.week_picks('2026', 16) ->> 'locked' as locked; select jsonb_array_length(public.season_picks('2026')) as season_picks;
reset role; select pg_temp.as_user(1); set role authenticated;
select public.set_pick_locks('2026', jsonb_build_array(jsonb_build_object('week', 16, 'lock_at', now() + interval '1 day'))) as relock_ignored;
reset role; select pg_temp.as_user(2); set role authenticated; select public.submit_pick('2026', 16, '3-8', 3);
reset role;

\echo '--- anon picks view without a user'
select pg_temp.as_user(0); set role anon; select public.week_picks('2026', 16) -> 'picks' -> 0 ->> 'mine'; reset role;
\echo '--- push: save, status, refuse junk, test before and after the sender is set'
select pg_temp.as_user(2); set role authenticated;
select public.save_push('https://fcm.googleapis.com/fcm/send/abc', repeat('B', 87), repeat('a', 22), '{"announcements": true, "matchup": true, "picks": "yes"}', 'L1', 3);
select public.save_push('http://evil/x', repeat('B', 87), repeat('a', 22), '{}', 'L1', 3);
select public.push_status('https://fcm.googleapis.com/fcm/send/abc');
select public.push_test();
reset role; select 'requests before sender: ' || count(*) from net.requests where method = 'POST';
select pg_temp.as_user(2); set role authenticated; select public.set_push_target('https://abcdefghijklmnopqrst.supabase.co/functions/v1/gldl-push', 'k3y-k3y-k3y-k3y-k3y-k3y-k3y'); reset role;
select pg_temp.as_user(1); set role authenticated;
select public.set_push_target('https://evil.example.com/x', 'k3y-k3y-k3y-k3y-k3y-k3y-k3y');
select public.set_push_target('https://abcdefghijklmnopqrst.supabase.co/functions/v1/gldl-push', 'k3y-k3y-k3y-k3y-k3y-k3y-k3y');
select public.save_push('https://web.push.apple.com/kyle', repeat('C', 87), repeat('d', 22), '{"matchup": false}', 'L1', 8);
reset role; select pg_temp.as_user(2); set role authenticated;
select public.push_test(); select public.push_test(); select public.push_test();
select public.claim_push_batch();
reset role;
select 'kicks: ' || count(*) || ' ' || max(url) || ' key=' || max(headers ->> 'x-gldl-key') from net.requests where method = 'POST';
\echo '--- lead changes'
insert into public.live_config (id, league_id, season, week, season_type) values (1, 'L1', '2026', 16, 'regular') on conflict (id) do update set league_id = 'L1', season = '2026', week = 16, season_type = 'regular';
insert into public.live_snapshots (league_id, week, digest, body) values ('L1', 16, 'a', '[{"r":3,"m":1,"p":0},{"r":8,"m":1,"p":0},{"r":1,"m":2,"p":0},{"r":2,"m":2,"p":0}]');
insert into public.live_snapshots (league_id, week, digest, body) values ('L1', 16, 'b', '[{"r":3,"m":1,"p":10.2},{"r":8,"m":1,"p":4},{"r":1,"m":2,"p":3},{"r":2,"m":2,"p":0}]');
select 'after kickoff scoring: ' || count(*) from public.push_outbox where kind = 'matchup';
insert into public.live_snapshots (league_id, week, digest, body) values ('L1', 16, 'c', '[{"r":3,"m":1,"p":40.44},{"r":8,"m":1,"p":40.47},{"r":1,"m":2,"p":9},{"r":2,"m":2,"p":2}]');
select kind, audience, title, body from public.push_outbox where kind = 'matchup' order by id;
insert into public.live_snapshots (league_id, week, digest, body) values ('L1', 16, 'd', '[{"r":3,"m":1,"p":60},{"r":8,"m":1,"p":50},{"r":1,"m":2,"p":9},{"r":2,"m":2,"p":2}]');
select 'throttled (still 2): ' || count(*) from public.push_outbox where kind = 'matchup';
update public.push_outbox set created_at = created_at - interval '10 minutes' where kind = 'matchup';
insert into public.live_snapshots (league_id, week, digest, body) values ('L1', 15, 'e', '[{"r":3,"m":1,"p":100},{"r":8,"m":1,"p":101},{"r":1,"m":2,"p":9},{"r":2,"m":2,"p":2}]');
insert into public.live_snapshots (league_id, week, digest, body) values ('L1', 15, 'f', '[{"r":3,"m":1,"p":102.5},{"r":8,"m":1,"p":101},{"r":1,"m":2,"p":9},{"r":2,"m":2,"p":2}]');
select title, body from public.push_outbox where kind = 'matchup' order by id desc limit 2;
\echo '--- the sender claims a batch with its devices (Alex has matchup alerts for roster 3; Kyle turned them off)'
set role service_role; select public.claim_push_batch(); reset role;
select pg_temp.as_user(2); set role authenticated; select public.claim_push_batch(); reset role;
\echo '--- report: 410 removes a device, failures count up'
set role service_role; select public.push_report('[{"id": 1, "sent": 1, "failed": 0}]', '[{"endpoint": "https://fcm.googleapis.com/fcm/send/abc", "status": 201}, {"endpoint": "https://web.push.apple.com/kyle", "status": 410}]'); reset role;
select endpoint, fails, last_ok_at is not null from public.push_subscriptions;
\echo '--- alerts tick: asks ESPN, reads the answer, announcements, picks reminder'
delete from public.pick_locks;
select public.alerts_tick();
select 'espn asks: ' || string_agg(url, ' | ') from net.requests where method = 'GET';
insert into net._http_response select request_id, 200, '{"events":[{"date":"2026-12-26T18:00Z"},{"date":"2026-12-25T01:15Z"},{"date":"2026-12-27T21:25Z"}]}' from public.pick_requests where week = 16;
insert into net._http_response select request_id, 200, '{"events":[]}' from public.pick_requests where week = 17;
select public.alerts_tick();
select season, week, lock_at, source from public.pick_locks;
select 'espn asks after answer (still 2): ' || count(*) from net.requests where method = 'GET';
insert into public.announcements (body, publish_at) values ('Draft order lottery is Saturday at noon.', now() - interval '1 minute'), ('Future one', now() + interval '1 day');
update public.pick_locks set lock_at = now() + interval '2 hours' where week = 16;
select public.alerts_tick(); select public.alerts_tick();
select kind, audience, title, body from public.push_outbox where kind in ('announcement', 'picks') order by id;
\echo '--- privileges'
select pg_temp.as_user(0); set role anon; select public.claim_push_batch(); select public.push_test(); select * from public.push_subscriptions; reset role;
select pg_temp.as_user(3); set role authenticated; select public.push_overview(); select * from public.push_outbox; reset role;
select pg_temp.as_user(1); set role authenticated; select public.push_overview() ->> 'devices'; reset role;

\echo '--- trivia: first try counts, today and yesterday only, 0-8'
select pg_temp.as_user(1); set role authenticated;
select public.submit_trivia((now() at time zone 'America/Detroit')::date, 6);
select public.submit_trivia((now() at time zone 'America/Detroit')::date, 8);
select public.submit_trivia((now() at time zone 'America/Detroit')::date - 1, 8);
select public.submit_trivia((now() at time zone 'America/Detroit')::date - 5, 8);
select public.submit_trivia((now() at time zone 'America/Detroit')::date, 9);
reset role; select pg_temp.as_user(2); set role authenticated;
select public.submit_trivia((now() at time zone 'America/Detroit')::date, 7);
reset role; select pg_temp.as_user(0); set role anon;
select public.submit_trivia((now() at time zone 'America/Detroit')::date, 8);
select jsonb_pretty(public.trivia_board((now() at time zone 'America/Detroit')::date));
select * from public.trivia_scores;
reset role;
\echo '--- long announcement is cut with an ellipsis'
insert into public.announcements (body, publish_at) values (repeat('Draft lottery news. ', 15), now() - interval '1 minute');
select public.alerts_tick();
select length(body), right(body, 3) from public.push_outbox where kind = 'announcement';

\echo '--- trade block: your own team only, players and known wants only, empty clears it, everyone reads'
select pg_temp.as_user(2); set role authenticated;
select public.set_trade_block('["4984", "BUF"]', '["RB", "Picks"]', true, 'Selling vets for youth');
select public.set_trade_block('["<script>"]', '[]', false, null);
select public.set_trade_block('[]', '["Kickers please"]', false, null);
reset role; select pg_temp.as_user(0); set role anon;
select team_id, offering, wants, picks, note from public.trade_block;
select public.set_trade_block('["1"]', '[]', false, null);
reset role; select pg_temp.as_user(2); set role authenticated;
select public.set_trade_block('[]', '[]', false, '  ');
reset role; select count(*) as blocks_after_clear from public.trade_block;
