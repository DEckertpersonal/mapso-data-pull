-- 12_push_alerts.sql -- tables + one database function for the app's push alerts (Edge Function push-alerts).
-- Run ONCE in the Supabase SQL Editor (project "mapso"). Safe to re-run. Adds new tables only:
-- it does not touch any league table, view or the jbl-sync setup.
--
-- Creates:
--   push_devices        one row per phone that turned alerts on: anonymous Expo push token + which alerts
--                       it wants per division. No name, email or phone number.
--   push_sent           every alert already sent (so nothing is sent twice); kept 60 days
--   push_game_snapshot  last known time / gym / status of each Map-SO game (to spot schedule changes)
--   push_runs           one row per run of push-alerts (summary); kept 30 days
--   push_register(token, platform, prefs)   the ONLY thing the app's public key may call: saves this phone's
--                       choices (a phone with no alerts left on is removed)
-- RLS is on with no policies: the public key cannot read or change any of these tables directly.
--
-- Rollback (removes alerts completely):
--   select cron.unschedule('push-alerts');
--   drop function if exists public.push_register(text, text, jsonb);
--   drop table if exists public.push_devices, public.push_sent, public.push_game_snapshot, public.push_runs;

begin;

create table if not exists public.push_devices (
  token       text primary key,
  platform    text not null default 'ios' check (platform in ('ios', 'android')),
  prefs       jsonb not null default '{}'::jsonb,   -- {"G6-Gold": {"final": true, "gameday": true, "change": true, "recap": false}, ...}
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  disabled_at timestamptz,                          -- set when Expo says the app was deleted from the phone
  last_error  text
);

create table if not exists public.push_sent (
  key     text primary key,                         -- e.g. final:G6-Gold:15  gameday:G6-Gold:22  recap:2026-12-07
  sent_at timestamptz not null default now(),
  devices int
);

create table if not exists public.push_game_snapshot (
  league     text not null,
  game_id    text not null,
  start_ny   text,                                  -- "2026-12-06T10:15" New York time
  location   text,
  status     text,
  updated_at timestamptz not null default now(),
  primary key (league, game_id)
);

create table if not exists public.push_runs (
  id         bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  dry        boolean not null default false,
  summary    jsonb
);

alter table public.push_devices       enable row level security;
alter table public.push_sent          enable row level security;
alter table public.push_game_snapshot enable row level security;
alter table public.push_runs          enable row level security;

-- Called by the app. Checks everything it is given; unknown divisions and unknown keys are dropped.
create or replace function public.push_register(p_token text, p_platform text, p_prefs jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  k text;
  v jsonb;
  clean jsonb := '{}'::jsonb;
begin
  if p_token is null or p_token !~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$' then
    raise exception 'invalid push token';
  end if;
  if p_platform is null or p_platform not in ('ios', 'android') then
    raise exception 'invalid platform';
  end if;
  if p_prefs is null or jsonb_typeof(p_prefs) <> 'object' then
    raise exception 'invalid preferences';
  end if;

  for k, v in select * from jsonb_each(p_prefs) loop
    continue when jsonb_typeof(v) <> 'object';
    continue when not exists (select 1 from jbl_sync_divisions d where d.league = k);
    clean := clean || jsonb_build_object(k, jsonb_build_object(
      'final',   coalesce(v -> 'final'   = 'true'::jsonb, false),
      'gameday', coalesce(v -> 'gameday' = 'true'::jsonb, false),
      'change',  coalesce(v -> 'change'  = 'true'::jsonb, false),
      'recap',   coalesce(v -> 'recap'   = 'true'::jsonb, false)));
  end loop;

  if clean = '{}'::jsonb then
    delete from push_devices where token = p_token;   -- nothing left on: forget this phone
    return;
  end if;

  insert into push_devices (token, platform, prefs) values (p_token, p_platform, clean)
  on conflict (token) do update
    set prefs = excluded.prefs, platform = excluded.platform, updated_at = now(), disabled_at = null, last_error = null;
end;
$$;

revoke all on function public.push_register(text, text, jsonb) from public;
grant execute on function public.push_register(text, text, jsonb) to anon, authenticated;

commit;

-- Check: 4 tables with RLS on, and the function.
select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename like 'push_%' order by 1;
select proname from pg_proc where proname = 'push_register';
