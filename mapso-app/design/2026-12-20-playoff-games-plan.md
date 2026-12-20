# Last Season's Playoff Games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show Map-SO's four 2025-26 JBL playoff games in 2025-26 Results, in this season's rematch previews and on team pages, each with its game report.

**Architecture:** Playoff games go into the private `scorebook` tables through the existing importer, marked `game_type = 'playoff'` and `confirmed`. A new read-only view `v2_extra_games` lists released non-league games; the app merges it into last season's history. The four `v2_report_*` views already follow `release_status`, so reports need no new view.

**Tech Stack:** Expo SDK 58 / React Native / Expo Router, Supabase (Postgres views), Python 3 importer.

**Spec:** `design/2026-12-20-playoff-games-design.md`

## Global Constraints

- Never show or upload player names; the app shows team stats only. The importer's name checks must pass on every game.
- JBL first stays for league games. Non-league games are released only when `confirmed`.
- Production database changes: show the SQL to the owner and wait for an explicit OK before running.
- Commit, push and the over-the-air update each need the owner's OK.
- Layout standards in AGENTS.md: `CELL_TEXT`, `MAX_TEXT_SCALE`, `useTableMetrics().w()`; check iPhone SE at `extra-extra-extra-large` and iPad, then reset to `large`.
- Playoff game ID: `int('9' + date without dashes)`, e.g. 2026-02-18 → `920260218`.
- Round labels: "Round 1", "Round 2", "Round 3", "Final" (a note containing "Final" → "Final").
- Opponent names as JBL spells them: Clark Blue, Morristown Maroon, Chatham Blue, Westfield Blue.
- Copy: card line `Playoffs 3-1 · Runner-up` ("Champions" if the final was won); row label `Playoffs · Round 2`; empty preview text `These teams did not meet in 2025-26`.
- Documents updated in the same commit: DATA.md, CHANGELOG.md (1.2.0 over-the-air list).

## Review Focus

1. **Re-running the importer** on the same dataset must replace, not duplicate, playoff games (same IDs, existing `delete` covers them).
2. **A tagged game whose score differs from the dataset** must stop the import, not import it silently.
3. **History screen with no playoff games** (other seasons, or before upload) looks exactly as today: no empty Playoffs section or line.
4. **Westfield Blue met twice in 2025-26** (Feb 13 tournament is not imported; Mar 14 final is): preview series must count only the regular season + playoff games present.
5. **Opening a playoff report offline** uses the cached extra games, not a "Couldn't load this game" screen.

---

### Task 1: Database: playoff columns, release rule, `v2_extra_games`

**Files:**
- Create: `supabase/18_playoff_games.sql`

**Interfaces:**
- Produces: columns `scorebook.games.game_type text not null default 'league' check (game_type in ('league','playoff','tournament'))`, `round text`, `home_away text check (home_away in ('home','away'))`, `confirmed boolean not null default false`.
- Produces: view `public.v2_extra_games(season, league, game_id, game_type, round, game_date text 'YYYY-MM-DD', home, away, home_score, away_score)`; Map-SO appears as `Map-SO`.
- Produces: `scorebook.release_status.release` = `'released'` for a non-league game when `confirmed`, `'unconfirmed'` otherwise; league rule unchanged.

- [ ] **Step 1: Write `18_playoff_games.sql`** in one transaction, header comment in the style of `17_release_gate.sql` ("Run after 17. Safe to run again."), with `add column if not exists`.
  - `create or replace view scorebook.release_status`: keep every existing output column in the same order, then `release`, then append `game_type`, `confirmed` (Postgres allows only appended columns on replace, so list the outer columns explicitly instead of `s.*`). The `case` checks `s.game_type <> 'league'` first.
  - `v2_extra_games`: from `scorebook.games` where `game_type <> 'league'` and the key is `released`; home/away from `home_away`.
  - Revoke all from public/anon/authenticated, then grant select to anon, authenticated (as in 16).
  - End with the "where every game stands" select and an undo comment.
- [ ] **Step 2: Show the SQL to the owner and wait for OK.** Then run it.
- [ ] **Step 3: Verify:** `select release, count(*) from scorebook.release_status group by 1;` → same counts as before (9 released, 1 waiting); `select * from v2_extra_games;` → 0 rows.

### Task 2: Importer takes playoff games from `game-tags.json`

**Files:**
- Modify: `scripts/import_scorebook.py`
- Test: `scripts/test_import_scorebook.py`

**Interfaces:**
- Consumes: Task 1 columns.
- Produces: `load_playoffs(path: Path) -> dict[str, dict]` keyed by `YYYY-MM-DD`, values `{'round': str, 'home_away': 'home'|'away', 'score': (int, int)}`, from games tagged `"JBL playoffs"`.
- Produces: `build(data, schedules, names, playoffs=None)`; usage becomes `import_scorebook.py <dataset.zip> <output folder> [game-tags.json]`.

- [ ] **Step 1: Write failing tests**
  - `test_playoff_game`: dataset dated 2026-02-18 grade 5, empty schedule, `playoffs={'2026-02-18': {'round': 'Round 1', 'home_away': 'home', 'score': (5, 2)}}` → one summary row with game ID `920260218`; SQL contains `'playoff'`, `'Round 1'`, `'home'`, `true`; no names (`names.leaks(sql) == []`).
  - `test_playoff_score_must_match`: same with `'score': (6, 2)` → `SystemExit` matching `'tag says'`.
  - `test_round_from_note`: `imp.round_name('JBL Playoffs - Round 4 (Finals / Championship)') == 'Final'`, `imp.round_name('JBL Playoffs - Round 2') == 'Round 2'`.
  - Existing tests still pass with league games written as `'league'`, `null`, `null`, `false`.
- [ ] **Step 2: Run** `python3 -I scripts/test_import_scorebook.py` → the three new tests fail.
- [ ] **Step 3: Implement.** In `build`, when `info['game_date']` is in `playoffs`, skip `find_game`, check the final against the tag's score (`f'{tag}: final {final} but the tag says {score}'`), key `(season, league, int('9' + date.replace('-', '')))`, opponent = `LEAGUE_NAMES` mapping of `info['opponent']`, summary status `'playoff, confirmed'`. Append `game_type,round,home_away,confirmed` to `COLUMNS['games']` and the row. `to_sql` adds `select game_type from scorebook.games limit 0;` after the release-rule guard. Update the module docstring and DATA.md's import section.
- [ ] **Step 4: Run tests** → all pass.
- [ ] **Step 5: Dry run on the real data:** `python3 -I scripts/import_scorebook.py "$HOME/Gamechanger Export/recordings/2026-12-20 dataset 16 games.zip" "$HOME/MAPSO Scorebook Private" "$HOME/Gamechanger Export/data/game-tags.json"` → summary lists the 4 playoff games (IDs 920260218, 920260227, 920260305, 920260314) plus the league games; "All checks passed. No player names". Do not print player names in replies.
- [ ] **Step 6: Owner runs `upload.sql`** in the Supabase SQL editor. Verify `select * from v2_extra_games order by game_date;` → the 4 games, scores as in the spec table; `select count(*) from v2_report_games where game_id > 900000000;` → 4.

### Task 3: App data: playoff games in last season's history

**Files:**
- Modify: `src/lib/api.ts`, `src/lib/history.ts`, `src/hooks/use-data.ts`

**Interfaces:**
- Produces: `PastGame` gains `kind: 'league' | 'playoff'`, `round?: string`, `id?: string`.
- Produces: `fetchHistory()` returns JBL rows (`kind: 'league'`) plus `v2_extra_games` rows where `game_type = 'playoff'` (`kind: 'playoff'`, `id: String(game_id)`), sorted newest first as today.
- Produces: `usePastReportId()` returns `g.id` for playoff games.
- Produces: `pastAsGame(g: PastGame): Game` in `history.ts` (start = local noon of `g.date`, `rawStatus: 'Final'`, `location: ''`, `week: ''`).
- Produces: `playoffSummary(games: PastGame[]): { w: number; l: number; finish: 'Champions' | 'Runner-up' | null } | null` (null when no playoff games; finish from the game whose `round === 'Final'`).
- `lastSeasonMeetings` unchanged in signature; it now returns playoff meetings too, because they are in `history`.

- [ ] **Step 1: Implement** the above. `tsc --noEmit` and `eslint src` clean.

### Task 4: 2025-26 Results screen

**Files:**
- Modify: `src/app/history.tsx`

**Interfaces:**
- Consumes: `playoffSummary`, `PastGame.kind`, `PastGame.round` (Task 3).

- [ ] **Step 1: Implement.** Season card: Playoffs line first (`Playoffs 3-1 · Runner-up`, `T variant="label"`, `CELL_TEXT`), then the existing Record / Finish / Pts per game computed from league games only. Then `SectionTitle` "Playoffs" with rows in round order (Round 1 first) showing the round label in place of the date column (date as caption is fine if it fits), then `SectionTitle` "Regular season" with today's rows, then Final standings. No playoff games → screen exactly as today.
- [ ] **Step 2: Check** in the simulator: iPhone SE at `extra-extra-extra-large`, iPad portrait and landscape; each playoff row opens its report. Reset text size to `large`.

### Task 5: Preview, team page and playoff game page

**Files:**
- Modify: `src/app/game/[league]/[id].tsx`, `src/app/profile/[league]/[team].tsx`, `src/app/past/[season]/[league]/[id].tsx`

**Interfaces:**
- Consumes: Task 3.

- [ ] **Step 1: Implement.**
  - Preview "Last season": playoff rows carry a second caption line `Playoffs · Round 2`; series counts include them; empty text per Global Constraints.
  - Team page "Against Map-SO": same label on playoff rows.
  - Past game page: when the ID is not in `useDivisionGames`, look in `useHistory()` for a playoff game with that ID and use `pastAsGame`; heading caption `Playoffs · <round> · 2025-26 season`, no clock time.
- [ ] **Step 2: Check** with this season's G6 Gold games vs Westfield Blue (Jan 10), Morristown Maroon (Jan 24) and Chatham Blue (Feb 6), and the Westfield Blue team page; iPhone SE at the largest text and iPad. Airplane-mode check: a cached playoff report still opens (Review Focus 5).

### Task 6: Documents, checks, release

**Files:**
- Modify: `DATA.md`, `CHANGELOG.md`

- [ ] **Step 1:** DATA.md: playoff release rule (confirmed instead of JBL final), `v2_extra_games`, the `game-tags.json` argument, and the 2025-26 game count. CHANGELOG 1.2.0 over-the-air list: "2025-26 Results: last season's playoff run, with a report for each game; rematch previews include playoff meetings."
- [ ] **Step 2:** `npx tsc --noEmit`, `npx eslint src`, `python3 -I scripts/test_import_scorebook.py` all clean.
- [ ] **Step 3: Ask the owner** to commit and send the update. On OK: commit, push, wait for GitHub checks, `npx eas-cli@latest update --channel production --environment production --platform ios --message "..." --non-interactive`, then `git push origin HEAD:main; git branch -f main origin/main`.
