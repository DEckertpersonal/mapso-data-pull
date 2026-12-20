This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Read first

- [README.md](README.md): how the app fits together
- [DATA.md](DATA.md): the two data sources, the release rule and the privacy rules
- [RELEASING.md](RELEASING.md): how changes reach phones

## Project rules

Set by the owner. They override convenience.

- **This repository is public.** Never commit player names, GameChanger exports, keys or passwords.
- **Never show or upload player names.** The app shows team stats only: no names, numbers or initials. Do not print names in replies, commits or logs either.
- **No analytics or data collection.** Do not suggest it.
- **JBL first.** GameChanger data is never shown before JBL posts the same final score.
- **Ask before** changing the production database (show the SQL), committing, pushing, sending an over-the-air update, building, or submitting to the App Store.
- **Keep the documents true.** A change to behavior, data or releases updates the matching document in the same commit. Larger features get a design document in `design/`.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Layout standards (iPhone and iPad)

Users run larger text sizes (Dynamic Type) and iPads. Every screen must hold up at 1.3x text on the 375pt-wide iPhone SE and on iPad in both orientations. The shared values live in `src/components/table.tsx`.

- **Nothing short wraps.** Values, scores, records, ranks, percentages, dates and column headers get `numberOfLines={1}` and `maxFontSizeMultiplier={MAX_TEXT_SCALE}` (spread `CELL_TEXT`). A long name may truncate with an ellipsis, never break onto a second line.
- **No fixed point widths for text.** A width that holds text must scale: `useTableMetrics().w(base)`. Better: let the content size itself.
- **Tables are laid out column by column** (see `Column` in `src/app/(tabs)/standings.tsx`): each column is as wide as its widest cell, with the same `COLUMN_GAP` (20pt) between every pair of columns and `TABLE_INSET` (16pt) at the card edges. Wide tables freeze the label columns and scroll the rest sideways.
- **Numbers:** right-aligned, `fontVariant: ['tabular-nums']`, so digits and decimal points line up down a column.
- **Label | value | rank lists** (Season stats): split the free space evenly on both sides of the value column (flex spacers), so the value sits centered between label and rank.
- **Section headers inside a card:** bold (`fontWeight: '800'`, 16pt), clearly heavier than row text.
- **Row heights grow with text** (`useTableMetrics().rowHeight`); never a fixed height that clips scaled text.
- **iPad:** content stays within `READABLE_WIDTH`; check landscape.
- **Before calling a layout change done**, check it in the simulator on the iPhone SE with Settings > Accessibility > Larger Text at the largest non-accessibility size (`xcrun simctl ui <udid> content_size extra-extra-extra-large`), and on an iPad. Reset the size afterwards (`content_size large`).
