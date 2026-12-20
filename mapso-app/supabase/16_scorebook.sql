-- Post Game Report data for Map-SO Girls 6th Gold.
--
-- Private part: schema "scorebook". Holds everything, including stats by player
-- as jersey number + initials (never names). The app's public key cannot reach it.
-- Public part: four read-only views with team-level columns only.
--
-- Adds new objects only. Changes no existing table, view or function.

begin;

create schema scorebook;
revoke all on schema scorebook from public, anon, authenticated;

-- One row per game. Key matches "Season", "League" and "Game ID" in v2_schedule.
create table scorebook.games (
  season                text not null,
  league                text not null,
  game_id               bigint not null,
  game_date             date not null,
  opponent              text not null,
  mapso_score           smallint not null,
  opponent_score        smallint not null,
  period_type           text not null check (period_type in ('half', 'quarter')),
  period_count          smallint not null,
  scoring_plays         smallint not null,
  lead_changes          smallint not null,
  ties                  smallint not null,
  largest_mapso_lead    smallint not null,
  largest_opponent_lead smallint not null,
  venue                 text,
  scheduled_start       timestamp,
  recap_headline        text,
  recap_summary         text,
  recap_text            text,
  recap_source          text,
  imported_at           timestamptz not null default now(),
  primary key (season, league, game_id)
);

create table scorebook.periods (
  season             text not null,
  league             text not null,
  game_id            bigint not null,
  period_number      smallint not null,
  mapso_points       smallint not null,
  opponent_points    smallint not null,
  mapso_fouls        smallint,
  opponent_fouls     smallint,
  mapso_timeouts_30     smallint,
  opponent_timeouts_30  smallint,
  mapso_timeouts_full    smallint,
  opponent_timeouts_full smallint,
  primary key (season, league, game_id, period_number),
  foreign key (season, league, game_id) references scorebook.games on delete cascade
);

-- Players, "unassigned" entries and team totals. Percentages are not stored:
-- they are worked out from makes and attempts.
create table scorebook.box_scores (
  season     text not null,
  league     text not null,
  game_id    bigint not null,
  row_number smallint not null,
  side       text not null check (side in ('mapso', 'opponent')),
  row_type   text not null check (row_type in ('player', 'unassigned', 'team_total')),
  jersey     smallint,
  initials   text check (initials ~ '^[A-Z]{2,3}$'),
  pts smallint, fgm smallint, fga smallint, three_pm smallint, three_pa smallint,
  ftm smallint, fta smallint, oreb smallint, dreb smallint, reb smallint,
  ast smallint, stl smallint, blk smallint, tov smallint, pf smallint,
  plus_minus smallint,
  check ((row_type = 'player') = (initials is not null)),
  primary key (season, league, game_id, row_number),
  foreign key (season, league, game_id) references scorebook.games on delete cascade
);
create unique index on scorebook.box_scores (season, league, game_id, side) where row_type = 'team_total';

-- Running score, ready for the chart.
create table scorebook.score_flow (
  season          text not null,
  league          text not null,
  game_id         bigint not null,
  flow_sequence   smallint not null,
  point_type      text not null,
  event_type      text not null,
  period_number   smallint not null,
  progress        numeric(8, 6) not null,
  play_sequence   smallint,
  scoring_side    text check (scoring_side in ('mapso', 'opponent')),
  scorer_jersey   smallint,
  scorer_initials text check (scorer_initials ~ '^[A-Z]{2,3}$'),
  points_added    smallint not null,
  mapso_score     smallint not null,
  opponent_score  smallint not null,
  primary key (season, league, game_id, flow_sequence),
  foreign key (season, league, game_id) references scorebook.games on delete cascade
);

create table scorebook.plays (
  season          text not null,
  league          text not null,
  game_id         bigint not null,
  play_sequence   smallint not null,
  period_number   smallint not null,
  phase           text,
  event_type      text not null,
  side            text check (side in ('mapso', 'opponent')),
  jersey          smallint,
  initials        text check (initials ~ '^[A-Z]{2,3}$'),
  foul_count      smallint,
  description     text,
  points_added    smallint not null,
  mapso_score     smallint not null,
  opponent_score  smallint not null,
  primary key (season, league, game_id, play_sequence),
  foreign key (season, league, game_id) references scorebook.games on delete cascade
);

create table scorebook.insights (
  season      text not null,
  league      text not null,
  game_id     bigint not null,
  row_number  smallint not null,
  side        text not null check (side in ('mapso', 'opponent')),
  scope       text,
  category    text not null,
  insight     text not null,
  primary key (season, league, game_id, row_number),
  foreign key (season, league, game_id) references scorebook.games on delete cascade
);

-- Second lock: row security on, with no policies, so only the owner can read.
alter table scorebook.games      enable row level security;
alter table scorebook.periods    enable row level security;
alter table scorebook.box_scores enable row level security;
alter table scorebook.score_flow enable row level security;
alter table scorebook.plays      enable row level security;
alter table scorebook.insights   enable row level security;
revoke all on all tables in schema scorebook from public, anon, authenticated;

-- What the app can read. Columns are listed by name, so a column added to a
-- private table later does not show up here.
create view public.v2_report_games as
  select season, league, game_id, opponent, mapso_score, opponent_score,
         period_type, period_count, lead_changes, ties,
         largest_mapso_lead, largest_opponent_lead
  from scorebook.games;

create view public.v2_report_periods as
  select season, league, game_id, period_number, mapso_points, opponent_points
  from scorebook.periods;

create view public.v2_report_team_totals as
  select season, league, game_id, side,
         pts, fgm, fga, three_pm, three_pa, ftm, fta,
         oreb, dreb, reb, ast, stl, blk, tov, pf
  from scorebook.box_scores
  where row_type = 'team_total';

create view public.v2_report_score_flow as
  select season, league, game_id, flow_sequence, point_type, period_number,
         progress, mapso_score, opponent_score
  from scorebook.score_flow;

-- New public objects get full rights for the app key by default here, so take
-- everything away first, then allow reading only.
revoke all on public.v2_report_games, public.v2_report_periods,
              public.v2_report_team_totals, public.v2_report_score_flow
  from public, anon, authenticated;
grant select on public.v2_report_games, public.v2_report_periods,
                public.v2_report_team_totals, public.v2_report_score_flow
  to anon, authenticated;

commit;

-- To undo everything:
--   drop view public.v2_report_games, public.v2_report_periods,
--             public.v2_report_team_totals, public.v2_report_score_flow;
--   drop schema scorebook cascade;
