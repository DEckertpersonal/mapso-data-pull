# Release guide

The owner approves every release. One approval covers one release.

## Which kind of release?

| Change | How it ships | Who gets it |
|---|---|---|
| New scores or GameChanger games | Nothing to ship. The app reads them from the database. See [DATA.md](DATA.md). | Everyone |
| Text, layout, features written in TypeScript | Over-the-air update | Everyone on **that version** of the app |
| New native library, icon, permissions, Expo upgrade | New build, TestFlight, then the App Store | People who install the new version |

An over-the-air update reaches only the version in `app.json`. An update sent for 1.2.0 does not change phones on 1.1.0.

## Before any release

1. Run the checks in [README.md](README.md#check-it).
2. For layout changes, do the simulator check in [AGENTS.md](AGENTS.md).
3. Update [CHANGELOG.md](CHANGELOG.md).
4. Commit and push, and confirm that the GitHub checks pass.
   EAS stops if anything is uncommitted (`requireCommit` in `eas.json`). A build then uploads only the last commit, so the private folders beside the app (`gamechanger`, `cloudflare`, `modal`, `mapso-hawkeye`) never reach Expo.
5. If the app needs a database change, make that first. Older versions must keep working with it.

## Over-the-air update

```bash
npx eas-cli@latest update --channel production --environment production --platform ios --message "What changed"
```

Phones download it on the next open and show it on the one after. To undo one, use `npx eas-cli@latest update:rollback`.

## New version

1. Raise `version` in `app.json`. EAS sets the build number.
2. Build and send it to TestFlight:
   ```bash
   npx eas-cli@latest build --platform ios --profile production --auto-submit
   ```
3. Tag the commit that was built, for example `v1.2.0`, and push the tag.
4. The owner tries it in TestFlight, then submits it in App Store Connect.

## Branches

- `main` always holds the latest approved code. It also publishes `docs/`.
- Each version is built on its own branch, named `mapso-app/<version>`, and merged into `main` when it has been released to TestFlight or over the air.
