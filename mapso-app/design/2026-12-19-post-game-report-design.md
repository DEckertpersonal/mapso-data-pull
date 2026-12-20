# MAPSO Hoops 1.2: frozen team header and Post Game Report

Status: approved 2026-12-19, released to TestFlight in 1.2.0 on 2026-12-20. This records the original decisions. Since then, "Team comparison" became "Team stats" in the Season stats layout, and games wait for JBL before they appear. [DATA.md](../DATA.md) describes how it works now.

## Why

Families of the Map-SO Girls 6th Gold team should be able to see how a game went, beyond the final score, and how the team is doing over the season. On long pages such as Game Preview, readers lose track of which column belongs to which team once the names scroll away.

## Decided by the owner

- The report and the new season stats are for **Girls 6th Gold only**.
- **Team stats only.** The app shows nothing about individual players: no names, numbers or initials.
- All the data, including stats by player, is saved in Supabase in case it is wanted later.
- No analytics or data collection, ever.
- Dropped: Apple Watch app, GameChanger links.

## Part 1: Frozen team header

Applies to every game page (upcoming, pending, final), for all divisions.

- The large card at the top stays as it is. Once its team names scroll out of view, a slim bar appears under the navigation bar and stays there.
- Away team on the left and home team on the right, matching the stat columns below. Each side has the team badge and short name.
- Middle: `@` before the game, the final score after it.
- Tapping a team opens its page, as it does in the large card.
- The bar follows the layout standards in `AGENTS.md`: one line, names truncate, works at large text on iPhone SE and on iPad.

```
 ‹            Game Preview
 (MS) Map-SO       @       Newark (NE)
 ---------------------------------------
 165          Points for            13
```

This part does not depend on the others. It can reach 1.1 users as an over-the-air update.

## Part 2: Post Game Report

Shown on a finished Girls 6th Gold game page when that game has data. Other games look the same as today. Order on the page:

1. **Score by period:** quarters or halves, as the game was played, plus the final.
2. **Game flow:** both teams' running score as step lines. Dragging across the chart shows the score at that point. The horizontal axis is labelled "Game progression", because the source has no clock times. Below it: largest lead, lead changes, ties.
3. **Recap:** two or three sentences built from the numbers by fixed rules, for example who led at the half and the largest lead. No AI and no GameChanger text.
4. **Team comparison:** both teams side by side, with the better number highlighted, as in the Matchup table.
   - Shooting: field goals, three-pointers, free throws (made-attempted and %)
   - Rebounds: total, offensive, defensive
   - Turnovers and fouls
   - Map-SO only: assists, steals, blocks. The source does not record these for opponents, so they sit in their own group with no opponent column.

Left out: anything about a player, play-by-play, GameChanger recaps and insights, RSVP counts, the scorekeeper's name.

## Part 3: Season team stats

A new "Team stats" card on the Girls 6th Gold page, below Season stats. It shows per-game averages and season shooting percentages for Map-SO beside its opponents, using the same rows as the team comparison. Percentages come from season makes and attempts, not from averaging each game's percentage. A caption says how many games are included, for example "From 4 of 4 games played".

## Part 4: Data

### Privacy rules

- Player names are replaced with jersey number and initials on the owner's Mac, before anything is uploaded. Names never go to Supabase or GitHub. The GitHub repository is public.
- The table linking names to numbers stays in a local file outside the repository.
- Free text (play descriptions, recaps, insights) gets the same replacement. The import stops if any part of a roster name is left.
- The scorekeeper's name and RSVP counts are not uploaded.

### Storage

- **Private:** a new `scorebook` schema holds games, periods, score flow, box scores by player, play-by-play, recaps and insights. The public app key has no access to it, and it is not exposed through the API.
- **Readable by the app:** read-only views in `public` with team-level columns only: one for game summaries, one for periods, one for team totals, one for score flow (without the scorer). They list their columns by name, so a column added later cannot leak. The app key gets select and nothing else.
- Each game stores its league Game ID, season and division, so it attaches to the right game page.

### Adding a game

1. The owner supplies a file in the same format as the four-game dataset.
2. A local script matches the game to the schedule by date and opponent, and checks that:
   - the final score equals the league's score
   - period points, scoring plays and player points add up to the final
   - no names remain
3. It prints a summary. Upload happens only after the owner says yes.
4. Importing the same game again replaces it, so corrections are safe.

A player without a jersey number is stored with initials only. This affects one player today and does not block anything.

## Approaches considered

**Where the data lives**

| Option | Trade-off |
|---|---|
| **Private schema plus team-only views (chosen)** | Player data is saved but the app cannot reach it, even by mistake. |
| Public tables, with player fields hidden in the app | Less work, but anyone with the app's public key could read player stats. |
| Upload only team totals, keep player data on the Mac | Most private, but does not save player data in Supabase as asked. |

**Chart**

| Option | Trade-off |
|---|---|
| **Draw the step lines with plain views (chosen)** | No new library. Step lines are only horizontal and vertical segments. |
| Add a chart or SVG library | More chart types than needed, and adds a native dependency. |

**Frozen header**

| Option | Trade-off |
|---|---|
| **Slim bar that appears after the card scrolls away (chosen)** | Keeps the full card, and costs little space while reading stats. |
| Freeze the whole top card | Uses about a third of an iPhone SE screen. |

## If something goes wrong

- Report data missing or failing to load: the game page shows what it shows today, with no error box.
- Offline: the last loaded report is shown, as with other saved data.

## Done when

- The four games show reports whose numbers match the source files.
- Using the app's public key, player data cannot be read, and report data cannot be changed.
- Searching the upload, the repository and the app bundle finds no player names.
- All new screens pass the layout checks in `AGENTS.md`.

## Order of work

1. Frozen header, as an over-the-air update to 1.1.
2. Database setup and import of the four games. The SQL is shown to the owner first.
3. Post Game Report.
4. Season team stats.
5. TestFlight, then the App Store as 1.2.0.
