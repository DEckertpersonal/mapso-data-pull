-- 15_standings_alerts.sql -- standings alerts (MAPSO Hoops 1.1). Run in the Supabase SQL Editor (project "mapso")
-- BEFORE deploying the push-alerts version that reads push_rank_snapshot.
--
--   push_rank_snapshot  last announced standings rank of each Map-SO division, plus a new rank waiting to be
--                       announced (it must hold for 30 minutes first, see RANK_STABLE_MINUTES in plan.ts)
--   push_register       now also keeps an optional "standings" switch per division
-- The first push-alerts run after this only records today's ranks; alerts start with the next real change.
-- RLS on, no policies: the app's public key cannot read or change the table.
--
-- Rollback: drop table if exists public.push_rank_snapshot;  (and re-run push_register from 12_push_alerts.sql)

begin;

create table if not exists public.push_rank_snapshot (
  league        text primary key,
  rank          int  not null,
  pending_rank  int,
  pending_since text,                                -- "2026-12-13T15:05" New York time
  updated_at    timestamptz not null default now()
);
alter table public.push_rank_snapshot enable row level security;
revoke all on public.push_rank_snapshot from anon, authenticated;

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
      'recap',   coalesce(v -> 'recap'   = 'true'::jsonb, false))
      -- 1.1+: standings switch. Left out when the app doesn't send it (1.0), so push-alerts falls back to "final".
      || case when v ? 'standings'
              then jsonb_build_object('standings', coalesce(v -> 'standings' = 'true'::jsonb, false))
              else '{}'::jsonb end);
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

commit;
