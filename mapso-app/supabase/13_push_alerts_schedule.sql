-- 13_push_alerts_schedule.sql -- turn ON push alerts. Run in the Supabase SQL Editor (project "mapso")
-- only AFTER 12_push_alerts.sql has run, the push-alerts function is deployed, and a dry run looked right:
--   https://tfpmjybkehqacumxiyux.supabase.co/functions/v1/push-alerts?dry=1
--
-- Runs every 5 minutes, 2 minutes after each jbl-sync run, so new scores go out within about 7 minutes.
-- The function itself stays quiet from 10 PM to 7 AM New York time; anything that happened overnight
-- (late scores, schedule changes) goes out after 7 AM.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('push-alerts') where exists (select 1 from cron.job where jobname = 'push-alerts');

select cron.schedule(
  'push-alerts',
  '2-59/5 * * * *',
  $$
  select net.http_post(
    url := 'https://tfpmjybkehqacumxiyux.supabase.co/functions/v1/push-alerts',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  $$
);

-- Check: one row, active = true.
select jobid, jobname, schedule, active from cron.job where jobname = 'push-alerts';

-- ---------------------------------------------------------------------------------------------------
-- Useful later (run one at a time):
-- What was sent today:       select key, sent_at at time zone 'America/New_York' as at_ny, devices from public.push_sent where sent_at > now() - interval '1 day' order by sent_at desc;
-- Last runs:                 select started_at at time zone 'America/New_York' as at_ny, summary from public.push_runs order by id desc limit 10;
-- How many phones get alerts: select count(*) filter (where disabled_at is null) as active, count(*) as total from public.push_devices;
-- Stop alerts:               select cron.unschedule('push-alerts');
