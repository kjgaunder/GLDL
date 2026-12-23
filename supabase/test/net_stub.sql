-- local stand-ins for pg_net (records requests instead of sending them)
create schema if not exists net;
create table net.requests (id bigserial primary key, method text, url text, body jsonb, headers jsonb, at timestamptz default now());
create table net._http_response (id bigint primary key, status_code int, content text);
create function net.http_get(url text) returns bigint language sql as $$ insert into net.requests (method, url) values ('GET', url) returning id $$;
create function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb, headers jsonb default '{}'::jsonb, timeout_milliseconds int default 5000) returns bigint
  language sql as $$ insert into net.requests (method, url, body, headers) values ('POST', url, body, headers) returning id $$;
create schema if not exists cron;
create table cron.job (jobname text);
create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ select 1::bigint $$;
create function cron.unschedule(a text) returns boolean language sql as $$ select true $$;
create role service_role nologin;
create schema if not exists extensions;
