-- 14_rules_ask.sql -- daily question counts for the rules-ask Edge Function (rate limits). No question text is kept.
-- Only the function (service key) can use these; the app's publishable key cannot read or change them.

create table if not exists public.rules_ask_usage (
  day       date not null,
  device    text not null,          -- random id the app makes on first use; not tied to a person
  questions int  not null default 0,
  primary key (day, device)
);
alter table public.rules_ask_usage enable row level security;

-- Count one question for this phone today (New York day); returns this phone's and everyone's count so far.
create or replace function public.rules_ask_bump(p_device text)
returns table (device_count int, total_count int)
language plpgsql
set search_path = public
as $$
declare
  d date := (now() at time zone 'America/New_York')::date;
  mine int;
begin
  insert into rules_ask_usage (day, device, questions) values (d, p_device, 1)
  on conflict (day, device) do update set questions = rules_ask_usage.questions + 1
  returning questions into mine;
  delete from rules_ask_usage where day < d - 30;
  return query select mine, (select coalesce(sum(questions), 0)::int from rules_ask_usage where day = d);
end;
$$;

revoke all on function public.rules_ask_bump(text) from public, anon, authenticated;
grant execute on function public.rules_ask_bump(text) to service_role;
