# Non-JBL games (tournaments)

Agreed 2026-12-20. Ships as an over-the-air update to the TestFlight build (1.2.0).

## Why

Map-SO plays tournament games outside JBL. Families want the whole record in one place, and before a
rematch they want to see every earlier meeting, tournaments included.

| Season | Date | Opponent (as GameChanger lists it) | Result | Full stats |
|---|---|---|---|---|
| 2025-26 | 2026-02-13 | Westfield Blue 5th Grade Gold | L 19-26 | yes |
| 2025-26 | 2026-02-16 | North Brunswick | L 23-29 | score only |
| 2025-26 | 2026-02-20 | Nutley | W 26-10 | score only |
| 2025-26 | 2026-02-21 | Marlboro | W 23-22 | score only |
| 2026-27 | 2026-11-08 | Wall | L 21-30 | score only |
| 2026-27 | 2026-11-08 | Howell | L 20-35 | score only |
| 2026-27 | 2026-11-13 | Tinton Falls 6th Grade Travel 11U | L 30-40 | score only |
| 2026-27 | 2026-11-27 | Chatham | L 39-40 | score only |
| 2026-27 | 2026-11-27 | Westfield Blue 12U | L 23-25 | yes |
| 2026-27 | 2026-11-29 | Morristown | W 33-32 | score only |

The owner confirmed: Chatham = JBL's Chatham Blue, Morristown = Morristown Maroon, and both Westfield
Blue teams = JBL's Westfield Blue.

## Goals

- **More tab:** a "Non-JBL games" row (detail "Tournaments") under "2025-26 Results".
- **Non-JBL games screen:** a 2025-26 | 2026-27 switch (opens on the current season), a card with the
  record ("Tournaments 1-5"), then Map-SO's tournament games newest first: date, vs/@, opponent, W/L,
  score. Games with full stats open their game report; a caption says so.
- **G6 Gold game previews:** tournament meetings between the two teams appear under "Last season" and
  "This season", labeled "Non-JBL game". They are listed but not counted in the series summary.
- Tournament games never count in standings, records or Team stats averages.

## Non-goals

- Team pages ("Against Map-SO") and 2025-26 Results stay as they are.
- JBL playoff games stay in 2025-26 Results, not in this list.

## Approach

Same path as the playoff games: the private scorebook holds the games, a read-only view publishes
them, released once confirmed by the owner's tags. Score-only games are stored without box scores.

## Design

**Database** (`supabase/20_non_jbl_games.sql`, shown to the owner first):
- The game-shape columns of `scorebook.games` (`period_type`, `period_count`, `scoring_plays`,
  `lead_changes`, `ties`, `largest_mapso_lead`, `largest_opponent_lead`) allow nulls, so a score-only
  game can be stored. The app's report loader already skips games without team totals.
- `v2_extra_games` gains `has_report` at the end (true when the game has team totals).

**Importer:** with `game-tags.json`, every game tagged "Tournament" comes in as `game_type =
'tournament'`, confirmed. A tagged game in the dataset gets everything; one not in the dataset is
stored from its tag (date, home/away, score) as score-only. ID: `8` + date + a digit for the order of
that day's games (by GameChanger game ID), e.g. `8202611271`, since two games can share a day. The
opponent is stored under the JBL name when it matches exactly one team in that division (Westfield
Blue, Chatham Blue, Morristown Maroon); otherwise as GameChanger lists it, without grade or age suffixes
("Tinton Falls"). The summary prints each match. Tags removed later are cleaned up as for playoffs.

**App:**
- `useNonJblGames()` reads tournament rows of `v2_extra_games`, all seasons.
- New screen `src/app/non-jbl.tsx`, More tab row in `src/app/(tabs)/more.tsx`.
- Game report page `src/app/past/[season]/[league]/[id].tsx` also finds tournament games (both seasons);
  heading "Non-JBL game".
- Previews (`src/app/game/[league]/[id].tsx`): tournament meetings in Last season and This season, with
  a "Non-JBL game" caption, outside the series count. "These teams did not meet" shows only when there
  is no meeting of any kind.
- Layout standards as always; iPhone SE at the largest text size and iPad.

**Documents:** DATA.md, CHANGELOG.md.
