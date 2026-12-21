# Changelog

Newest first. "Live" means on the App Store.

## 1.2.0 (build 8): in App Store review since December 20, 2026

- Girls 6th Gold: finished games show score by period, a game flow chart, a recap and team stats.
- Girls 6th Gold: season Team stats next to opponents.
- Game pages keep both team names in view while scrolling.

Over-the-air updates since:

- Team stats follow the layout of Season stats.
- Shots made and attempted have their own rows.
- A "?" beside Season stats and Team stats names the data source.
- Five games from last season (Girls 5th Gold) open from 2025-26 Results, with a score chart, recap and team stats.
- Game pages: Team stats put the stat name in the middle, with each team's numbers under its name.
- 2025-26 Results: last season's playoff run (3-1, runner-up) at the top, with a report for each game, then the regular season. Rematch previews and team pages include playoff meetings.
- Team stats averages count JBL regular-season games only, leaving out playoff and tournament games.
- Game previews: Last season and This season are one Head to head section: a summary of every meeting on file (JBL record first; tournament games listed, not counted), then each season's games, each opening its game. Matchup and Season To Date have a ? that says they cover 2026-27 JBL regular-season games only.
- Non-JBL games (More tab): Map-SO's tournament games by season, 2025-26 or 2026-27, with a report where GameChanger has the full game. Game previews list tournament meetings under Last season and This season, labeled "Non-JBL game", without counting them.
- Season stats: the middle column is headed with the team's name (Map-SO on Home), and the rank column is headed "Division Rank".
- Season stats and Team stats keep their column headings pinned at the top while you scroll through them; each pinned heading slides away as its section ends.
- Game previews: Head to head lists a tournament game only in the division of the Map-SO team that played it. Girls 6th Gold's games against Westfield Blue, Chatham Blue and Morristown Maroon were showing in other divisions' previews against teams with the same name.
- Season stats: a rank shared with another team shows "T-" ("T-1st"), and the next team counts everyone ahead of it (two tied for 1st, then 3rd). Ties are decided on the numbers as shown.
- Home and team pages: the place box shows the place by standings points without "of 18", with "T-" when teams have the same points.
- Standings: the empty "Team" row at the bottom is gone. It was the heading row of JBL's standings table, saved by the sync as a team.
- Home and team pages: schedule rows end with an arrow, like 2025-26 Results, to show they open the game.
- Places everywhere follow one rule: by standings points, shared when points are equal ("T-1st"), then the next team counts everyone ahead of it. Game previews (top card and Matchup's Place row), the Map-SO tab ("T-1st", no "of N"), Standings › Map-SO ("T-1/17") and the Standings table's # column ("T-1", "T-1", "3") now agree with Home and team pages. Team counts leave out JBL's "Team" heading row.

Database:

- December 20: GameChanger games appear only after JBL posts the same final score (`supabase/17_release_gate.sql`).
- December 20: playoff games JBL never posts appear once confirmed (`supabase/18_playoff_games.sql`).
- December 20: game reports carry their type, so playoff and tournament games stay out of season averages (`supabase/19_report_game_type.sql`).
- December 20: tournament games, including score-only ones (`supabase/20_non_jbl_games.sql`).
- December 20: full GameChanger data for five 2026-27 tournament games that had a score only (Howell and Wall on November 8, Tinton Falls on November 13, Chatham Blue on November 27, Morristown Maroon on November 29). All six 2026-27 tournament games now have a report. Data only: no app update or schema change.

## 1.1.0 (build 7): live since December 14, 2026

- Team records, ratings, Season stats and game preview analysis.
- Standings rank-change alerts and faster final-score alerts.
- iPad support.
- Layouts hold up at large text sizes.

## 1.0.0 (build 4): December 2026

- First version: schedules, scores, standings, alerts, rules assistant and last season's results.
