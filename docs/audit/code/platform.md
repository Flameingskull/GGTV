# Code audit: platform

> No full audit yet: rows from build gates only.
> Build gate 0.1.1: 21 functions checked.
> Build gate 0.1.2: 5 functions checked (app.ts, config.ts, index.ts and format.test.ts read in full in snapshot 5da0142).
> Build gate 0.1.5: 19 functions checked (snapshot 43bd345; migrate.ts, migrate.test.ts, migrations.ts,
> migrations.test.ts, schema.test.ts, settings.ts, settings.test.ts, node-version.test.ts, open.ts and index.ts read
> in full; migration fingerprints recomputed from the snapshot and matched).
> Build gate 0.1.6: 6 functions checked (snapshot a8508a9; errors.ts, errors.test.ts, migrate.ts, migrate.test.ts,
> index.ts and open.ts read in full).
> Audited 2026-11-27 against 0.1.1 (build gate). Files read in full: 13 of 13 changed (the area's only files so far).
> Results: 29 Verified, 6 Read OK, 0 Defect, 3 Risk, 5 Improve, 0 Not checked.

## Files

| File | Read in full |
| --- | --- |
| server/src/app.ts | Yes |
| server/src/app.test.ts | Yes |
| server/src/config.ts | Yes |
| server/src/config.test.ts | Yes |
| server/src/db/errors.ts | Yes |
| server/src/db/errors.test.ts | Yes |
| server/src/db/migrate.ts | Yes |
| server/src/db/migrate.test.ts | Yes |
| server/src/db/migrations.ts | Yes |
| server/src/db/migrations.test.ts | Yes |
| server/src/db/open.ts | Yes |
| server/src/db/open.test.ts | Yes |
| server/src/db/schema.test.ts | Yes |
| server/src/db/settings.ts | Yes |
| server/src/db/settings.test.ts | Yes |
| server/src/index.ts | Yes |
| server/src/release/compose.ts | Yes |
| server/src/release/compose.test.ts | Yes |
| server/src/release/write-compose.ts | Yes |
| server/src/tooling/format.test.ts | Yes |
| server/src/tooling/node-version.test.ts | Yes |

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
| openOrExit (database can't open) | Failure | server/src/index.ts:10-19 | Read OK | Gate 0.1.6: prints every line `databaseErrorLines` returns to stderr (synchronous for Docker's pipe on Linux, so nothing is lost to `process.exit(1)`), exits 1. Output holds the path and the error text only, no secrets. No test drives index.ts itself; the lines are tested in errors.test.ts | |
| shutdown on SIGTERM/SIGINT | Lifecycle | server/src/index.ts:23-30 | Read OK | Node is PID 1 after the entrypoint's exec chain, so it gets SIGTERM; app.close then db.close. A rejected app.close or a failed listen exits 1 with a stack trace (WAL keeps committed data). No test | |
| openDatabase first start and second start | Data safety | server/src/db/open.ts:14-28 | Verified | open.test.ts "creates the folder, the file and the schema", "applies nothing on a second start and keeps every row" | |
| openDatabase closes the handle on failure | Failure | server/src/db/open.ts:24-27 | Read OK | try/catch closes and rethrows; no test | |
| foreign_keys ON before migrations run in transactions | Data safety | server/src/db/open.ts:19-20, server/src/db/migrate.ts:54-76 | Verified | Gate 0.1.5: the runner turns foreign keys off outside the transactions, runs `foreign_key_check` before each commit and restores the setting in `finally`; migrate.test.ts "keeps child rows when a migration rebuilds a referenced table" (2 items kept, pragma back to 1) and "rolls back a migration that leaves a broken reference". Was Risk (gate 0.1.1 F1) | #11 |
| runMigrations order check | Logic | server/src/db/migrate.ts:12-18 | Verified | migrate.test.ts "rejects migrations listed out of order"; `<=` also rejects duplicates | |
| runMigrations apply all, apply none, apply only new | Data safety | server/src/db/migrate.ts:52-77 | Verified | migrate.test.ts "applies every migration in order", "applies nothing on a second run and keeps every row", "applies only a new migration and keeps every row" (lines moved in gate 0.1.5) | |
| runMigrations rollback of a failing migration | Data safety | server/src/db/migrate.ts:63-71 | Verified | migrate.test.ts "rolls back a failing migration and records nothing for it" (column and row count asserted) | |
| runMigrations refuses a newer database | Data safety | server/src/db/migrate.ts:22-30 | Verified | migrate.test.ts "refuses a database newer than the code and leaves it unchanged" | |
| Shipped migration integrity (edited, renamed or removed entry) | Structure, rule 1 | server/src/db/migrate.ts:31-64, server/src/db/migrations.test.ts:9-25 | Verified | Gate 0.1.6: only the refusal texts changed (checks and order untouched); migrate.test.ts asserts the new missing and renamed texts in full. Gate 0.1.5: start-up compares every recorded version and name before any write; migrate.test.ts "refuses a renamed shipped migration and changes nothing" (versions and columns unchanged) and "refuses a list that leaves out a shipped migration"; migrations.test.ts fingerprints version, name and SQL (all four recomputed from the snapshot and matched; migration 1 unchanged since 53ce180, so no install trips it). An inserted earlier version fails closed (reused number: name check; fraction: `INTEGER PRIMARY KEY` refuses it). Was Improve (gate 0.1.1 F12) | #76 |
| Shipped-migration fingerprints can be changed in the same diff as the SQL | Structure, rule 1, build gates | server/src/db/migrations.test.ts:9-14, .claude/project.json:37-41 | Risk | The only `protected` migration rule covers migration 1 in migrations.ts; editing migration 2's SQL and pasting the new hash (the test prints it) passes CI and the diff check, and start-up compares names only; gate 0.1.5 F1 | #76 (fixed: protected rule on the fingerprint lines in .claude/project.json, added after the 0.1.5 release) |
| Migration 2 `channels` | Data safety, logic | server/src/db/migrations.ts:13-35 | Verified | schema.test.ts "stores rules as JSON ...": `not json` and an all-digit `tvg_id` ('105') refused by CHECK, `{"all":[]}` stored; `number` and `tvg_id` UNIQUE; `GLOB '*[^0-9]*'` also refuses '' | |
| Migration 3 queue overrides, viewing sessions, mirror playlists | Data safety | server/src/db/migrations.ts:36-71 | Verified | schema.test.ts "prevents deleting a channel that has mirror playlists and removes overrides and sessions" (FOREIGN KEY failure, then cascade to 0 rows); FK indexes: the UNIQUE and PRIMARY KEY on queue_overrides and mirror_playlists start with channel_id; viewing_sessions.channel_id has none (a scan per channel delete, small table) | |
| Migration 4 activity log, metadata overrides, settings; no library or watch-history tables | Data safety, privacy | server/src/db/migrations.ts:72-104 | Verified | schema.test.ts "stores rules as JSON, a log entry, an override and a setting, and nothing about libraries or history" asserts the exact table list; `activity_log_at` index serves retention pruning | |
| Upgrade from a 0.1.1 database through every migration | Data safety, rule 1 | server/src/db/schema.test.ts:31-45 | Verified | "keeps every record of a 0.1.1 install through every later migration": two app_info rows kept, applied `[2, 3, 4]`; each migration in its own transaction, so a crash between them resumes at the next start | |
| New tables at real size | Performance | server/src/db/migrations.ts:13-104 | Read OK | One index on `activity_log (at)`; no table keeps library contents; TEXT ISO timestamps in UTC sort correctly | |
| SETTINGS registry (label, valid default, one-line explanation, unique keys) | Project rules (no hidden settings) | server/src/db/settings.ts:16-42 | Verified | settings.test.ts "gives every setting a label, a valid default and a one-line explanation" | |
| settingProblem | Logic | server/src/db/settings.ts:62-76 | Verified | settings.test.ts "refuses a bad value with a reason and keeps the stored one": over max, under min, 85.5, a string, a number for a boolean; `Number.isInteger` also refuses NaN and Infinity | |
| getSetting (unset, stored, unparseable, out of rules) | Logic, failure | server/src/db/settings.ts:78-91 | Verified | settings.test.ts "reads every unset setting as its default", "keeps a stored value after the database is opened again ...", "reads a stored value that no longer fits its rules as the default" | |
| setSetting, resetSetting, listSettings | Data safety | server/src/db/settings.ts:94-127 | Verified | settings.test.ts: upsert survives a reopen, reset deletes the row (count 0), unknown key refused by all three, a refused value leaves the stored one; one statement each, so atomic | |
| Stored setting dropped silently when its key or rules change | Data safety, project rules | server/src/db/settings.ts:17,78-91,113-127 | Improve | A narrowed range or a renamed key makes the stored choice read as the default with `isDefault: true`, nothing logged or shown; no snapshot guards shipped keys; gate 0.1.5 F2 | #141 |
| node-version.test.ts (.nvmrc vs Dockerfile FROM lines) | Tests, build repeatability | server/src/tooling/node-version.test.ts:1-43 | Verified | Compares both `FROM node:x.y.z-` lines with `.nvmrc` and names both versions; its own test feeds a drifted Dockerfile both ways; a floating tag, a lowercase `from` or a `v` prefix fails closed (count or format test); both workflows install from `.nvmrc` | #137 |
| Start-up error hint for schema refusals | Failure (error a person can act on) | server/src/db/errors.ts:28-36, server/src/index.ts:14-16, server/src/db/migrate.ts:22-64 | Verified | Gate 0.1.6: the /data hint is gone from schema refusals; errors.test.ts "gives schema refusals their own operator message and no /data hint" asserts the missing, newer and below refusals each give exactly one line. The missing and renamed texts now speak to an operator; the below text doesn't (gate 0.1.6 F2). Was Improve (gate 0.1.5 F3) | #142 |
| databaseErrorLines, isFileSystemCode (hint only for file-system codes and their SQLite extended forms) | Logic | server/src/db/errors.ts:4-36 | Verified | errors.test.ts "adds the /data hint to file-system failures only": SQLITE_CANTOPEN, EACCES, EROFS, ENOSPC, SQLITE_READONLY_DBMOVED, SQLITE_IOERR_WRITE get it, SQLITE_CORRUPT and a non-Error don't, a real `openDatabase` ENOTDIR gets it. `startsWith(listed + '_')` can't match a wrong code (no listed code is a prefix of another family). Non-string or missing `code` handled | |
| Start-up errors in neither group (failing migration, foreign-key check, order check, SQLITE_BUSY, SQLITE_CORRUPT, SQLITE_NOTADB) | Failure (error a person can act on) | server/src/db/errors.ts:28-36, server/src/db/migrate.ts:14-16,80 | Improve | Print one line and exit 1 with no next step, in a restart loop; before 0.1.6 they got the (sometimes wrong) /data hint. errors.test.ts:32 pins the single line; this build; gate 0.1.6 F1 | #147 (item #142) |
| "Below the schema version" refusal text | Failure (operator message) | server/src/db/migrate.ts:59-63 | Improve | Still tells the operator "Give it a version above every shipped migration instead"; the missing and renamed refusals use the operator text; this build; gate 0.1.6 F2 | #145 (item #142) |
| errors.test.ts never sends a real SqliteError through databaseErrorLines | Tests | server/src/db/errors.test.ts:24-38 | Improve | Hand-made errors plus an fs ENOTDIR only; a better-sqlite3 change to `SqliteError.code` would drop the hint for every SQLite file failure with no test failing; SQLITE_READONLY, SQLITE_PERM, SQLITE_FULL, EPERM, ENOENT untested; this build; gate 0.1.6 F3 | #146 (item #142) |
| composeFile (version pin, port, volume, network, restart, refusals) | Logic | server/src/release/compose.ts:7-31 | Verified | compose.test.ts, five tests including five refused versions; `docker compose config` in ci-build.sh release | |
| Compose file requires an external `jellyfin` network | Lifecycle (first start) | server/src/release/compose.ts:14,23,26-28 | Risk | A host-networked or differently named Jellyfin setup can't `docker compose up`; owner decision; gate 0.1.1 F6 | #72 |
| write-compose.ts | Failure | server/src/release/write-compose.ts:6-12 | Read OK | Usage error exits 2; a bad version throws and exits 1, failing the step. Run only in release mode (gate 0.1.1 F4) | |
| buildApp registers the spike's URLs only when `spike` is given | Logic, release safety | server/src/app.ts:68-70 | Verified | spike/routes.test.ts "answers 404 at every spike URL when the spike is off" (buildApp without `spike`); registered before @fastify/static, so its wildcard can't shadow them | |
| loadConfig `spike` field | Logic | server/src/config.ts:26 | Verified | spike/config.test.ts: `loadConfig({}).spike` is null, `loadConfig(FULL).spike?.startSeconds` is 90 | |
| index.ts spike wiring and start-up warning | Lifecycle, privacy | server/src/index.ts:20-25 | Read OK | Passes `{ config }` only when GGTV_SPIKE=1; the warning names missing variables, never their values. No test drives index.ts | |
| Formatter settings (format.test.ts) | Tests | server/src/tooling/format.test.ts:1-46 | Verified | The tests read the root .prettierrc and fail if a 3-space block or double quotes pass; `npm run format:check` itself runs only in CI (ci-build.sh "format check") | |
| format.test.ts imports `prettier`, which only the root package.json declares | Structure, dependencies | server/src/tooling/format.test.ts:2, server/package.json | Improve | Resolves only because npm hoists root devDependencies; gate 0.1.2 F7 | #79 |
