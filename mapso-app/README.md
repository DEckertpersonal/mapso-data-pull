# MAPSO Hoops app

Expo (SDK 58), React Native and TypeScript. Data comes from a Supabase project named "mapso". The app has no accounts, sign-in or analytics.

## Run it

```bash
npm install
npx expo start
```

Press `i` for the iOS simulator. Everything except push alerts works in Expo Go.

## Check it

```bash
npx tsc --noEmit
npx eslint src
python3 -I scripts/test_import_scorebook.py
```

GitHub runs the same three on every push. Layout changes also need the simulator check in [AGENTS.md](AGENTS.md).

## How it fits together

```
JBL Hoops website ──every 5 min──> jbl-sync ──────┐
                                                  ├──> Supabase ──read only──> app
GameChanger export ──by hand──> import_scorebook ─┘        │
                                                           └──> push-alerts ──> phones
```

[DATA.md](DATA.md) explains both sources and the rule that JBL comes first.

## Where things are

| Path | Contents |
|---|---|
| `src/app/` | Screens. Each file is a route (Expo Router). |
| `src/components/` | Shared pieces. `table.tsx` holds the layout measurements. |
| `src/lib/` | Logic without screens: reading data (`api.ts`), standings and ratings (`team-stats.ts`, `ratings.ts`), GameChanger stats (`report.ts`), definitions (`stat-glossary.ts`) |
| `src/hooks/use-data.ts` | Loads data, and keeps the last copy for offline use |
| `supabase/*.sql` | Database scripts, numbered in the order they were run. 01 to 11 set up the league tables and belong to the website's private repository. |
| `supabase/functions/` | Server functions: `jbl-sync` (league data), `push-alerts` (notifications), `rules-ask` (rules assistant) |
| `scripts/import_scorebook.py` | Prepares a GameChanger export for upload |
| `scripts/build-rules-kb.py` | Rebuilds the rules assistant's knowledge file |
| `design/` | Design documents: what was decided, and why |
| `store/` | App Store text and screenshots |

## Common tasks

| Task | Where |
|---|---|
| Add a GameChanger game | [DATA.md](DATA.md#adding-gamechanger-games) |
| Send an update to phones | [RELEASING.md](RELEASING.md) |
| Explain a new stat | `src/lib/stat-glossary.ts`. Every abbreviation shown in the app needs an entry. |
| Start a new season | `CURRENT_SEASON` in `src/lib/supabase.ts`, `SEASON` in `supabase/functions/jbl-sync/index.ts`, and the rows in the `jbl_sync_divisions` table |
