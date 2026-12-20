-- Non-JBL games (tournaments). Some have only a score: no box score, periods or play-by-play.
-- Those are stored with the game-shape columns empty; the app's report loader skips any game
-- without team totals, so they never show a report. v2_extra_games says which games have one.
--
-- Run after 19_report_game_type.sql. Safe to run again. Removes no data.

begin;

alter table scorebook.games
  alter column period_type           drop not null,
  alter column period_count          drop not null,
  alter column scoring_plays         drop not null,
  alter column lead_changes          drop not null,
  alter column ties                  drop not null,
  alter column largest_mapso_lead    drop not null,
  alter column largest_opponent_lead drop not null;

-- Same view as in 18_playoff_games.sql, with has_report added at the end.
create or replace view public.v2_extra_games as
  select g.season, g.league, g.game_id, g.game_type, g.round,
         to_char(g.game_date, 'YYYY-MM-DD') as game_date,
         case when g.home_away = 'away' then g.opponent else 'Map-SO' end as home,
         case when g.home_away = 'away' then 'Map-SO' else g.opponent end as away,
         case when g.home_away = 'away' then g.opponent_score else g.mapso_score end as home_score,
         case when g.home_away = 'away' then g.mapso_score else g.opponent_score end as away_score,
         exists (select 1 from scorebook.box_scores b
                 where (b.season, b.league, b.game_id) = (g.season, g.league, g.game_id)
                   and b.row_type = 'team_total') as has_report
  from scorebook.games g
  where g.game_type <> 'league'
    and (g.season, g.league, g.game_id) in (select season, league, game_id from scorebook.release_status where release = 'released');

revoke all on public.v2_extra_games from public, anon, authenticated;
grant select on public.v2_extra_games to anon, authenticated;

commit;

-- Check:
select season, game_type, has_report, count(*) from public.v2_extra_games group by 1, 2, 3 order by 1, 2, 3;

-- To undo: run the v2_extra_games view from 18_playoff_games.sql (drop this one first), and, once
-- no score-only game is left, "alter column ... set not null" on the seven columns above.
