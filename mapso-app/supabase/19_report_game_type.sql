-- Game reports say what kind of game each one is (league, playoff or tournament), so the
-- app can keep playoff and tournament games out of season averages, which describe the
-- JBL regular season. Same view as in 17_release_gate.sql, with game_type added at the end.
--
-- Run after 18_playoff_games.sql. Safe to run again. Changes no table.

begin;

create or replace view public.v2_report_games as
  select season, league, game_id, opponent, mapso_score, opponent_score,
         period_type, period_count, lead_changes, ties,
         largest_mapso_lead, largest_opponent_lead,
         game_type
  from scorebook.games
  where (season, league, game_id) in (select season, league, game_id from scorebook.release_status where release = 'released');

commit;

-- Check: every released report and its kind.
select season, game_type, count(*) from public.v2_report_games group by 1, 2 order by 1, 2;

-- To undo: drop view public.v2_report_games; then run its "create view" from 17_release_gate.sql
-- and the revoke/grant lines for it from 16_scorebook.sql.
