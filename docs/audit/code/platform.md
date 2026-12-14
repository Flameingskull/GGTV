# Code audit: platform

> No full audit yet: rows from build gates only.
> Build gate 0.1.1: 21 functions checked.
> Build gate 0.1.2: 5 functions checked (app.ts, config.ts, index.ts and format.test.ts read in full in snapshot 5da0142).
> Audited 2026-11-27 against 0.1.1 (build gate). Files read in full: 13 of 13 changed (the area's only files so far).
> Results: 16 Verified, 5 Read OK, 0 Defect, 3 Risk, 2 Improve, 0 Not checked.

## Files

| File | Read in full |
| --- | --- |
| server/src/app.ts | Yes |
| server/src/app.test.ts | Yes |
| server/src/config.ts | Yes |
| server/src/config.test.ts | Yes |
| server/src/db/migrate.ts | Yes |
| server/src/db/migrate.test.ts | Yes |
| server/src/db/migrations.ts | Yes |
| server/src/db/open.ts | Yes |
| server/src/db/open.test.ts | Yes |
| server/src/index.ts | Yes |
| server/src/release/compose.ts | Yes |
| server/src/release/compose.test.ts | Yes |
| server/src/release/write-compose.ts | Yes |
| server/src/tooling/format.test.ts | Yes |

## Checks

| Function, class or concern | Check | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| buildApp `/healthz` (200 with version) | Logic | server/src/app.ts:24 | Verified | app.test.ts "answers 200 with the version when the database works" | |
| buildApp `/healthz` (503 when the database fails) | Failure | server/src/app.ts:25-32 | Verified | app.test.ts "answers 503 when the database is not available" closes the db first | |
| buildApp static GUI, 404 for a missing file | Logic, security | server/src/app.ts:35-37 | Verified | app.test.ts "serves index.html at /, keeps /healthz and answers 404"; traversal left to @fastify/static's `send` | |
| Request logging (every request, full URL, health check every 30 s, no log limit in compose) | Performance at size, privacy | server/src/index.ts:20, server/src/app.ts:21,24, server/src/release/compose.ts:16-24 | Risk | About 1 MB/day of log on an idle install, query strings (Jellyfin `api_key=`) logged in clear; gate 0.1.1 F2 | #11 (fix round in 0.1.1's gate) |
| loadConfig defaults and env | Logic | server/src/config.ts:18-24 | Verified | config.test.ts, three tests (defaults, env, empty values) | |
| PORT 8410, DEFAULT_DB_PATH /data/ggtv.db | Protected identifiers | server/src/config.ts:5-6 | Verified | config.test.ts "uses port 8410, /data/ggtv.db ..."; `protected` patterns in .claude/project.json | |
| webRoot resolved from import.meta.url | Lifecycle | server/src/config.ts:22 | Verified | server/dist/config.js -> /app/web/dist; smoke-image.sh fetches `/` and finds `<title>GGTV` | |
| index.ts start in the image (open db, listen on 8410) | Lifecycle | server/src/index.ts:6-32 | Verified | .github/scripts/smoke-image.sh: /healthz answers, /data/ggtv.db created, uid not 0 | |
| openOrExit (database can't open) | Failure | server/src/index.ts:8-17 | Read OK | Prints an `error:` line with the reason and a next step, exits 1. No test drives it | |
| shutdown on SIGTERM/SIGINT | Lifecycle | server/src/index.ts:23-30 | Read OK | Node is PID 1 after the entrypoint's exec chain, so it gets SIGTERM; app.close then db.close. A rejected app.close or a failed listen exits 1 with a stack trace (WAL keeps committed data). No test | |
| openDatabase first start and second start | Data safety | server/src/db/open.ts:14-28 | Verified | open.test.ts "creates the folder, the file and the schema", "applies nothing on a second start and keeps every row" | |
| openDatabase closes the handle on failure | Failure | server/src/db/open.ts:24-27 | Read OK | try/catch closes and rethrows; no test | |
| foreign_keys ON before migrations run in transactions | Data safety | server/src/db/open.ts:19-20, server/src/db/migrate.ts:37-41 | Risk | PRAGMA foreign_keys is a no-op inside the runner's transaction; SQLite's table-rebuild procedure then cascade-deletes child rows (traced: 2 items -> 0); gate 0.1.1 F1 | #11 (fix round in 0.1.1's gate) |
| runMigrations order check | Logic | server/src/db/migrate.ts:12-18 | Verified | migrate.test.ts "rejects migrations listed out of order"; `<=` also rejects duplicates | |
| runMigrations apply all, apply none, apply only new | Data safety | server/src/db/migrate.ts:31-44 | Verified | migrate.test.ts "applies every migration in order", "applies nothing on a second run and keeps every row", "applies only a new migration and keeps every row" | |
| runMigrations rollback of a failing migration | Data safety | server/src/db/migrate.ts:37-41 | Verified | migrate.test.ts "rolls back a failing migration and records nothing for it" (column and row count asserted) | |
| runMigrations refuses a newer database | Data safety | server/src/db/migrate.ts:22-30 | Verified | migrate.test.ts "refuses a database newer than the code and leaves it unchanged" | |
| Shipped migration integrity (edited or renamed entry) | Structure, rule 1 | server/src/db/migrate.ts:22-36, server/src/db/migrations.ts:6-13 | Improve | Only MAX(version) is compared; an edited shipped migration makes old and new installs drift silently; gate 0.1.1 F12 | #76 |
| composeFile (version pin, port, volume, network, restart, refusals) | Logic | server/src/release/compose.ts:7-31 | Verified | compose.test.ts, five tests including five refused versions; `docker compose config` in ci-build.sh release | |
| Compose file requires an external `jellyfin` network | Lifecycle (first start) | server/src/release/compose.ts:14,23,26-28 | Risk | A host-networked or differently named Jellyfin setup can't `docker compose up`; owner decision; gate 0.1.1 F6 | #72 |
| write-compose.ts | Failure | server/src/release/write-compose.ts:6-12 | Read OK | Usage error exits 2; a bad version throws and exits 1, failing the step. Run only in release mode (gate 0.1.1 F4) | |
| buildApp registers the spike's URLs only when `spike` is given | Logic, release safety | server/src/app.ts:68-70 | Verified | spike/routes.test.ts "answers 404 at every spike URL when the spike is off" (buildApp without `spike`); registered before @fastify/static, so its wildcard can't shadow them | |
| loadConfig `spike` field | Logic | server/src/config.ts:26 | Verified | spike/config.test.ts: `loadConfig({}).spike` is null, `loadConfig(FULL).spike?.startSeconds` is 90 | |
| index.ts spike wiring and start-up warning | Lifecycle, privacy | server/src/index.ts:20-25 | Read OK | Passes `{ config }` only when GGTV_SPIKE=1; the warning names missing variables, never their values. No test drives index.ts | |
| Formatter settings (format.test.ts) | Tests | server/src/tooling/format.test.ts:1-46 | Verified | The tests read the root .prettierrc and fail if a 3-space block or double quotes pass; `npm run format:check` itself runs only in CI (ci-build.sh "format check") | |
| format.test.ts imports `prettier`, which only the root package.json declares | Structure, dependencies | server/src/tooling/format.test.ts:2, server/package.json | Improve | Resolves only because npm hoists root devDependencies; gate 0.1.2 F7 | #79 |
