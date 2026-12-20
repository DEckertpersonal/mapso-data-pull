-- JBL first: a GameChanger game is readable by the app only once the league has
-- posted that game as final with the same score. Until then it waits, privately.
-- It is released by itself on the next JBL update; nobody has to do anything.
--
-- Run after 16_scorebook.sql. Safe to run again. Changes no JBL table or view.

begin;

-- Columns the GameChanger export gained in December 2026. Private, like the rest.
alter table scorebook.games
  add column if not exists score_adjustments             smallint not null default 0,
  add column if not exists mapso_points_off_turnovers    smallint,
  add column if not exists opponent_points_off_turnovers smallint,
  add column if not exists mapso_second_chance_points    smallint,
  add column if not exists opponent_second_chance_points smallint,
  add column if not exists coverage_note                 text;
alter table scorebook.insights
  add column if not exists insight_source text;

-- One row per GameChanger game, with where it stands against the league.
--   released  league score is final and equal: the app can read it
--   waiting   the league has not posted the final yet
--   mismatch  both have a final and they differ: hidden until someone looks
--   no game   the league has no such game: hidden
create or replace view scorebook.release_status as
select s.*,
       case when s.league_status is null then 'no game'
            when s.league_status <> 'Final' then 'waiting'
            when (s.league_mapso_score, s.league_opponent_score) = (s.mapso_score, s.opponent_score) then 'released'
            else 'mismatch'
       end as release
from (
  select g.season, g.league, g.game_id, g.game_date, g.opponent, g.mapso_score, g.opponent_score,
         j.game_status as league_status,
         case when j.home = 'Map-SO' then j.home_score else j.visiting_score end as league_mapso_score,
         case when j.home = 'Map-SO' then j.visiting_score else j.home_score end as league_opponent_score
  from scorebook.games g
  left join public.v2_games j
    on j.season = g.season and j.league = g.league and j.game_id = g.game_id
   and 'Map-SO' in (j.home, j.visiting)
) s;
revoke all on scorebook.release_status from public, anon, authenticated;

-- The app's four views: same columns as before, released games only.
create or replace view public.v2_report_games as
  select season, league, game_id, opponent, mapso_score, opponent_score,
         period_type, period_count, lead_changes, ties,
         largest_mapso_lead, largest_opponent_lead
  from scorebook.games
  where (season, league, game_id) in (select season, league, game_id from scorebook.release_status where release = 'released');

create or replace view public.v2_report_periods as
  select season, league, game_id, period_number, mapso_points, opponent_points
  from scorebook.periods
  where (season, league, game_id) in (select season, league, game_id from scorebook.release_status where release = 'released');

create or replace view public.v2_report_team_totals as
  select season, league, game_id, side,
         pts, fgm, fga, three_pm, three_pa, ftm, fta,
         oreb, dreb, reb, ast, stl, blk, tov, pf
  from scorebook.box_scores
  where row_type = 'team_total'
    and (season, league, game_id) in (select season, league, game_id from scorebook.release_status where release = 'released');

create or replace view public.v2_report_score_flow as
  select season, league, game_id, flow_sequence, point_type, period_number,
         progress, mapso_score, opponent_score
  from scorebook.score_flow
  where (season, league, game_id) in (select season, league, game_id from scorebook.release_status where release = 'released');

commit;

-- Where every game stands:
select season, game_date, opponent, mapso_score, opponent_score, league_status, release
from scorebook.release_status order by game_date;

-- To undo: run the four "create view" statements in 16_scorebook.sql as "create or replace view",
-- then: drop view scorebook.release_status;
