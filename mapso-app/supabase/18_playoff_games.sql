-- Games JBL never posts (playoffs, tournaments). JBL first stays for league games:
-- a league game is still released only when JBL's final matches. A non-league game
-- has no JBL final to wait for, so it is released once it is marked confirmed.
-- The importer marks a game confirmed when the owner tags it (game-tags.json), and
-- running the reviewed upload.sql is that confirmation.
--
-- Run after 17_release_gate.sql. Safe to run again. Changes no JBL table or view.

begin;

alter table scorebook.games
  add column if not exists game_type text not null default 'league',
  add column if not exists round     text,
  add column if not exists home_away text,
  add column if not exists confirmed boolean not null default false;

alter table scorebook.games drop constraint if exists games_game_type_check;
alter table scorebook.games add constraint games_game_type_check
  check (game_type in ('league', 'playoff', 'tournament'));
alter table scorebook.games drop constraint if exists games_home_away_check;
alter table scorebook.games add constraint games_home_away_check
  check (home_away in ('home', 'away'));

-- Same columns as before, in the same order, then two new ones at the end.
--   released     league: JBL final equal. Other games: confirmed.
--   unconfirmed  a non-league game nobody has confirmed: hidden
create or replace view scorebook.release_status as
select s.season, s.league, s.game_id, s.game_date, s.opponent, s.mapso_score, s.opponent_score,
       s.league_status, s.league_mapso_score, s.league_opponent_score,
       case when s.game_type <> 'league' then case when s.confirmed then 'released' else 'unconfirmed' end
            when s.league_status is null then 'no game'
            when s.league_status <> 'Final' then 'waiting'
            when (s.league_mapso_score, s.league_opponent_score) = (s.mapso_score, s.opponent_score) then 'released'
            else 'mismatch'
       end as release,
       s.game_type, s.confirmed
from (
  select g.season, g.league, g.game_id, g.game_date, g.opponent, g.mapso_score, g.opponent_score,
         j.game_status as league_status,
         case when j.home = 'Map-SO' then j.home_score else j.visiting_score end as league_mapso_score,
         case when j.home = 'Map-SO' then j.visiting_score else j.home_score end as league_opponent_score,
         g.game_type, g.confirmed
  from scorebook.games g
  left join public.v2_games j
    on g.game_type = 'league'
   and j.season = g.season and j.league = g.league and j.game_id = g.game_id
   and 'Map-SO' in (j.home, j.visiting)
) s;
revoke all on scorebook.release_status from public, anon, authenticated;

-- What the app reads about these games: when, who, the score and the round. Team level only.
create or replace view public.v2_extra_games as
  select season, league, game_id, game_type, round,
         to_char(game_date, 'YYYY-MM-DD') as game_date,
         case when home_away = 'away' then opponent else 'Map-SO' end as home,
         case when home_away = 'away' then 'Map-SO' else opponent end as away,
         case when home_away = 'away' then opponent_score else mapso_score end as home_score,
         case when home_away = 'away' then mapso_score else opponent_score end as away_score
  from scorebook.games
  where game_type <> 'league'
    and (season, league, game_id) in (select season, league, game_id from scorebook.release_status where release = 'released');

revoke all on public.v2_extra_games from public, anon, authenticated;
grant select on public.v2_extra_games to anon, authenticated;

commit;

-- Where every game stands:
select season, game_date, game_type, opponent, mapso_score, opponent_score, league_status, release
from scorebook.release_status order by game_date;

-- To undo:
--   drop view public.v2_extra_games;
--   run the release_status view in 17_release_gate.sql again (drop this view first:
--   "drop view scorebook.release_status cascade" also drops the four v2_report_* views,
--   so then run those four from 17 as well);
--   alter table scorebook.games drop column game_type, drop column round,
--     drop column home_away, drop column confirmed;
