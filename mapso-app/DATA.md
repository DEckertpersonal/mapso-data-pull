# Data guide

The app shows data from two sources. **JBL Hoops always comes first.**

| | JBL Hoops | GameChanger |
|---|---|---|
| What | Schedule, scores, standings | Box scores and play-by-play |
| Teams | Every Map-SO division | Girls 6th Gold only |
| Shown as | Scores, Standings, Season stats, ratings | Team stats, Score by period, Game flow, Recap |
| Arrives | Automatically | The owner supplies an export, which is imported by hand |
| Authority | Official. Its final score is the score. | Adds detail to a game JBL has already posted |

In the app, the "?" beside Season stats and Team stats names the source (`src/lib/data-sources.ts`).

## The release rule

A GameChanger game is visible only once JBL has posted that game as final **with the same score**. The database enforces this (`supabase/17_release_gate.sql`), so a game can be uploaded early and will appear by itself.

| Status | Meaning | What families see |
|---|---|---|
| `waiting` | JBL has not posted the final | Nothing new |
| `released` | Both scores agree | Everything |
| `mismatch` | Both have a final and they differ | JBL's score only, until someone resolves it |
| `no game` | JBL does not list the game | Nothing |

The rule keeps applying. If JBL later changes a score so that it no longer matches, the GameChanger detail is hidden again.

**Playoff games are the exception, because JBL never posts them.** A game the owner tags "JBL playoffs" in `game-tags.json` (in the GameChanger Export) comes in as a playoff game, marked confirmed, and is visible once its `upload.sql` has run (`supabase/18_playoff_games.sql`). Running the reviewed upload is the confirmation. Playoff games never count in JBL standings or records, and they stay out of the season's Team stats averages: `v2_report_games` says each game's type (`supabase/19_report_game_type.sql`), and the averages use league games only. A game report still shows a playoff game's own team stats. The app reads them from the view `v2_extra_games` (when, who, score and round), and their reports from the same `v2_report_*` views as league games.

| Status | Meaning | What families see |
|---|---|---|
| `released` | Confirmed | Everything |
| `unconfirmed` | Not confirmed | Nothing |

**Non-JBL games (tournaments) are the same kind of exception.** A game the owner tags "Tournament" comes in confirmed, as `game_type = 'tournament'` (`supabase/20_non_jbl_games.sql`). When the dataset has the game, it comes in with everything (box score, periods, plays) and its score must match the tag. Otherwise it comes in from the tag alone, score only: no box score, no report. `v2_extra_games` says which games have a report (`has_report`). The opponent is stored under the JBL name when it is exactly one team in Map-SO's division (the owner confirmed GameChanger's Chatham, Morristown and Westfield Blue are JBL's Chatham Blue, Morristown Maroon and Westfield Blue); otherwise as GameChanger lists it, without grade or age ("Tinton Falls"). Tournament games never count in JBL standings, records, series or Team stats averages. They show in More > Non-JBL games, and in the Head to head section of game previews, labeled "Non-JBL game".

A tournament game's ID is `8`, its date, then its place among that day's tournament games by GameChanger game ID (`8202611271`, `8202611272`), because two can share a day.

A playoff game's ID is `9` followed by its date (2026-02-18 is `920260218`), because JBL gives it none.

The round comes from the tag's note: "Round 2", "Semifinal", or "Final" (a note about the final or championship). When the importer is given `game-tags.json`, the tags are the list of playoff and tournament games: one already uploaded that is no longer tagged, in a division the upload covers, is removed. A tagged date with no game in the dataset is reported, not an error.

To see where every game stands, run this in the Supabase SQL editor:

```sql
select * from scorebook.release_status order by game_date;
```

For a `mismatch`, check the GameChanger recording first. If the export is wrong, correct it and import again. If JBL is wrong, the league has to fix it. Do not edit JBL tables by hand: the next sync would overwrite the change.

## JBL Hoops

`jbl-sync` (a Supabase function, started every 5 minutes by `pg_cron`) reads the league website. All times are New York time:

- **Quick check:** every 5 minutes from 7 AM to midnight (every 15 from 5 to 7 AM), for divisions with a recent game and no final. When a score appears, that division's standings are updated in the same run.
- **Full refresh:** after 5 AM, 1 PM and 7 PM. A refresh that looks incomplete is not saved, and the last good data stays.

Every run is logged in `jbl_sync_runs` and `jbl_sync_log`. The header of `supabase/functions/jbl-sync/index.ts` has the full rules. `push-alerts` sends final-score alerts from JBL data only.

## Adding GameChanger games

Work on the owner's Mac. The export contains children's names, so it never goes anywhere else.

1. Run the importer. It uploads nothing:
   ```bash
   python3 -I scripts/import_scorebook.py <export.zip> "$HOME/MAPSO Scorebook Private" "$HOME/Gamechanger Export/data/game-tags.json"
   ```
   The last argument is optional. Without it, playoff and tournament games are left out like any game JBL does not list. `game-tags.json` has no player names.
2. Read the summary. Each game says `posted`, `WAITING for the league`, `playoff <round>, confirmed`, `tournament, confirmed` or `tournament, score only, confirmed`. A game JBL does not list, and not tagged as a playoff game, is reported as `LEFT OUT`. The importer stops if:
   - points, shots, rebounds or periods do not add up
   - the final differs from a score JBL has posted, or from the score in a playoff or tournament tag
   - a playoff opponent is not exactly one team in that division's JBL schedule (the game is stored under JBL's spelling; add the pair to `LEAGUE_NAMES` if it stops here)
   - any part of a player's name is still in the upload
3. With the owner's approval, run `upload.sql` from that folder in the Supabase SQL editor. Importing a game again replaces it.
4. Run the status query above.

No app update is needed for new games.

**If a JBL game is reported as `LEFT OUT`,** the two sources probably spell the opponent differently. Add the pair to `LEAGUE_NAMES` in the importer.

Two quirks in the source are allowed, because they are real:

- **Scorekeeper corrections** change the score without a shot. They are stored in `score_adjustments`.
- **Rebounds logged without a type** count in total rebounds but in neither offensive nor defensive.

## Last season

Nine GameChanger games from 2025-26 (Girls 5th Gold) are in the app: five regular-season games and the four playoff games (Round 1 Clark Blue, Round 2 Morristown Maroon, Round 3 Chatham Blue, Final Westfield Blue). They open from 2025-26 Results (under More), which lists the playoffs first, then the regular season, and from the Head to head section of this season's game previews and from team pages, where a playoff meeting is labeled with its round and counts in the head-to-head record. The season card's record and finish are regular season only; the playoff record is its own line. A game added later appears the same way, with no app change, once the release rule passes.

The set is incomplete, so **there are no season averages for last season**.

| Game | What the app shows |
|---|---|
| Kittatinny (2/7/26) | Everything |
| Chester/Mendham (1/16/26), Scotch Plains (1/18/26), Summit (1/24/26), Clark (2/3/26) | Team stats list made shots only: FGM, 3PM, FTM |

Rules in `src/lib/report.ts`, applied to every game in any season:

- **Made shots only.** Some games were scored by entering made shots and few or no misses. When either team appears to make more than 80% of its field goals, the app hides attempts, percentages, rebounds, turnovers and the other stats, and the Recap leaves out turnovers and rebounds.
- **One period.** A game logged as one long period (Chester/Mendham) has no Score by period and no halftime sentence.
- **Score corrections.** When made shots do not add up to the final score, a note says by how much. Scotch Plains had 3 points taken away during the game.

## Privacy rules

These were set by the owner. Do not relax them.

- **No analytics or data collection, ever.**
- **The app shows team stats only:** no player names, numbers or initials.
- **Player names never leave the owner's Mac.** The importer replaces them with jersey number and initials. Exports and the name list never go to GitHub, Supabase or a design document.
- Stats by player are stored in the private `scorebook` schema, which the app's key cannot read. The app reads four views, `v2_report_*`, that list team-level columns by name, and `v2_extra_games`, which lists playoff and tournament games without any player data.

## Changing the database

Both the app and the website read this database, and there is no test copy.

1. Write the change as the next numbered file in `supabase/`, with how to undo it.
2. Try it on a local database first.
3. Show the owner the SQL. Run it only after they approve.
