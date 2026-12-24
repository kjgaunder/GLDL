-- Checks for update 9 on a local Postgres: apply auth_stub.sql, net_stub.sql and every migration (dropping the
-- pg_net/pg_cron 'create extension' lines), then run this file. Expected errors are the refusals noted beside each step.
\set ON_ERROR_STOP 0
\pset pager off
insert into public.teams values ('t1', 'Team 1', 1), ('t2', 'Team 2', 2) on conflict do nothing;
insert into auth.users values ('00000000-0000-0000-0000-000000000001', 'kyle@x', ''), ('00000000-0000-0000-0000-000000000002', 'alex@x', '') on conflict do nothing;
insert into public.members (id, user_id, email, person_id, display_name, team_id, official_rank) values
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'kyle@x', 'kyle-gaunder', 'Kyle Gaunder', 't1', 3),
 ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'alex@x', 'alex-warman', 'Alex Warman', 't2', null) on conflict do nothing;
create function pg_temp.as_user(n int) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', case when n = 0 then '' else '00000000-0000-0000-0000-00000000000' || n end, false); end $$;

\echo '--- 1: a block saved the old way keeps working, with an empty not-for-trade list'
select pg_temp.as_user(1); set role authenticated;
select public.set_trade_block('["111","222"]', '["RB"]', true, 'old way');
reset role; select team_id, offering, keeping, picks, note from public.trade_block;

\echo '--- 2: the new way saves both lists'
select pg_temp.as_user(1); set role authenticated;
select public.set_trade_block('["111"]', '["RB"]', true, 'new way', '["333","444"]');
reset role; select team_id, offering, keeping from public.trade_block;

\echo '--- 3: refused: same player on both lists; more than 10; not a player; signed out'
select pg_temp.as_user(1); set role authenticated;
select public.set_trade_block('["111"]', '[]', false, null, '["111"]');
select public.set_trade_block('[]', '[]', false, null, '["1","2","3","4","5","6","7","8","9","10","11"]');
select public.set_trade_block('[]', '[]', false, null, '["drop table"]');
reset role; select pg_temp.as_user(0); set role anon;
select public.set_trade_block('[]', '[]', false, null, '["333"]');
reset role; select team_id, offering, keeping from public.trade_block;

\echo '--- 4: the old site saving again keeps the list, minus a player it just put on the block (333)'
select pg_temp.as_user(1); set role authenticated;
select public.set_trade_block('["111","333"]', '[]', false, null);
reset role; select team_id, offering, keeping from public.trade_block;

\echo '--- 5: only a not-for-trade list is still a row; everything empty removes it; anyone can read'
select pg_temp.as_user(2); set role authenticated;
select public.set_trade_block('[]', '[]', false, null, '["999"]');
reset role; set role anon; select team_id, offering, keeping from public.trade_block order by team_id;
reset role; select pg_temp.as_user(2); set role authenticated;
select public.set_trade_block('[]', '[]', false, '  ', '[]');
reset role; select count(*) as rows_left from public.trade_block;
