# Last season's playoff games

Approved 2026-12-20. Ships as an over-the-air update to the TestFlight build (1.2.0).

## Why

Map-SO Girls 5th Gold played four JBL playoff games in 2025-26 and reached the final. JBL never posted
them, so the app does not know they happened. They belong in last season's story, and three of those
opponents are on this season's G6 Gold schedule (Westfield Blue, Morristown Maroon, Chatham Blue), so
the rematch previews should show them.

| Round | Date | Opponent | Result |
|---|---|---|---|
| Round 1 | 2026-02-18 | Clark Blue | W 51-25 |
| Round 2 | 2026-02-27 | Morristown Maroon | W 58-39 |
| Round 3 | 2026-03-05 | Chatham Blue | W 44-30 |
| Final | 2026-03-14 | Westfield Blue | L 30-34 |

All four are in the 16-game GameChanger dataset with box scores, quarter scores and score flow, so each
gets a full game report.

## Goals

- **2025-26 Results (More tab):** playoffs at the top, regular season below, kept separate.
  - Season card: a Playoffs line first ("Playoffs 3-1 · Runner-up"), then the regular-season Record,
    Finish and Pts / game as today. The regular-season numbers do not include playoff games.
  - A "Playoffs" games list first (each row labeled Round 1 / Round 2 / Round 3 / Final), then
    "Regular season" games, then Final standings (regular season only, from JBL as today).
  - Each playoff row opens its game report.
- **Game preview, "Last season":** a playoff meeting appears with the regular-season meetings, labeled
  "Playoffs · Round 2" etc., and counts in the series summary. The empty text no longer says
  "regular season".
- **Team page, "Against Map-SO":** the same playoff meetings appear there.
- **Game report page** for a playoff game: heading says "Playoffs · Final" (or the round).

## Non-goals

- Tournament games (four last season, six this season). The same path can carry them later.
- Changing JBL standings or records. Playoff games never enter standings.
- Anything about players. Team stats only, as everywhere else.

## Rules kept

- **JBL first stays for league games.** A playoff game has no JBL final to wait for; it is readable once
  it is marked confirmed. Running the reviewed `upload.sql` is that confirmation.
- Player names never leave the Mac. The importer's name checks run on playoff games too.

## Approach

Considered:

1. **Store playoff games in the private scorebook, publish them through a new read-only view** (chosen).
   Same importer, same report views; one new view lists released non-league games for the app.
2. Hard-code the four games in the app. Rejected: no reports, and data in the public repo by hand.
3. Insert fake rows into the JBL tables. Rejected: mixes sources and breaks "JBL first".

## Design

**Database** (`supabase/18_playoff_games.sql`, shown to the owner before running):
- `scorebook.games` gains `game_type` (`league` | `playoff` | `tournament`, default `league`),
  `round` (text, e.g. "Round 1", "Final"), `home_away` (`home` | `away`) and
  `confirmed` (boolean, default false).
- Playoff games need an ID; JBL gives none. They use `9` followed by the date, e.g. `920260218`.
  This cannot collide with JBL IDs (4 digits today) and stays stable on re-import. (Builder's call.)
- `scorebook.release_status`: non-league games are `released` when `confirmed`, `unconfirmed` otherwise.
  League games unchanged.
- New view `public.v2_extra_games`: season, league, game_id, game_type, round, game_date, home, away,
  home_score, away_score, for released non-league games only. Map-SO appears as `Map-SO`; opponents use
  their JBL names (Clark Blue, Morristown Maroon, Chatham Blue, Westfield Blue). Read-only for the app key.
- The four report views already filter on `release = 'released'`, so they pick the games up unchanged.

**Importer** (`scripts/import_scorebook.py`):
- New optional argument: the `game-tags.json` from the GameChanger Export (no player names in it; read
  on the Mac only). A dataset game tagged "JBL playoffs" is matched by date and score, takes its round
  from the note, and is imported as `game_type = 'playoff'`, `confirmed = true`, with the ID above.
- Every existing check applies (periods add up, final matches the tag's score, no names in the upload).
- Tests cover a playoff game in `scripts/test_import_scorebook.py`.

**App:**
- `PastGame` gains `kind` (`league` | `playoff`), `round` and, for playoff games, `id`.
  `fetchHistory` merges `v2_extra_games` into the JBL history.
- `src/app/history.tsx`: layout above.
- `lastSeasonMeetings` includes playoff games; the preview and team page label them.
- `src/app/past/[season]/[league]/[id].tsx`: finds a playoff game in the extra games when JBL does not
  have it; heading shows the round.
- Layout standards apply (iPhone SE at the largest text size, iPad).

**Documents:** DATA.md (the playoff release rule and the new view), CHANGELOG.md, this file.

## Left to the builder

- Exact wording and placement of the round label on narrow rows.
- "Champions" when the final is won (not the case for 2025-26, but the code should handle it).
