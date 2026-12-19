# Function audit: platform

> No full audit yet: rows from build gates only.
> Build gate 0.1.1: 23 functions checked.
> Build gate 0.1.2: 6 functions checked.
> Audited 2026-11-27 against 0.1.1. Files read in full: 13 of 13 (build gate scope).
> Audited 2026-12-06 against 0.1.2 (gate): app.ts, config.ts, index.ts and tooling/format.test.ts read in full.
> Build gate 0.1.5: 24 functions checked.
> Audited 2026-12-18 against 0.1.5 (gate, commit 43bd345): the changed db and tooling files read in full; the #73 lint
> rows cover eslint.config.js (a build-release file with no function ledger of its own).
> Build gate 0.1.6: 12 functions checked.
> Audited 2026-12-19 against 0.1.6 (gate, commit a8508a9): db/errors.ts, db/errors.test.ts, db/migrate.ts,
> db/migrate.test.ts and index.ts read in full (#142).
> Build gate 0.1.7: 21 functions checked.
> Audited 2026-12-19 against 0.1.7 (gate, commit b6bc8de): db/errors.ts, db/errors.test.ts, db/migrate.ts,
> db/migrate.test.ts, db/open.ts and index.ts read in full (#147).
> Results: 44 Proved, 10 Read OK, 3 Fails, 6 Gap, 1 Not checked.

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
| server/src/db/schema.test.ts | Yes |
| server/src/db/settings.ts | Yes |
| server/src/db/settings.test.ts | Yes |
| server/src/db/open.ts | Yes |
| server/src/db/open.test.ts | Yes |
| server/src/index.ts | Yes |
| server/src/release/compose.ts | Yes |
| server/src/release/compose.test.ts | Yes |
| server/src/release/write-compose.ts | Yes |
| server/src/tooling/format.test.ts | Yes |
| server/src/tooling/node-version.test.ts | Yes |

## Functions

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| GET /healthz on a working server | 200 with status ok, the version and database ok | server/src/app.ts:24 | Proved | app.test.ts:24 asserts 200 and the exact body | |
| GET /healthz reports a database fault | 503 and database "error" when GGTV can't use its database | server/src/app.ts:25-32 | Fails | `SELECT 1` never touches the file and throws only on a closed handle, which index.ts closes only after serving stops. A read-only, full or damaged /data still reports ok, and web/src/health.ts:40 can never show. Gate 0.1.1 F1 | #11 (fix round in 0.1.1's gate) |
| Serve the GUI at / and 404 for a missing file | index.html at /, /healthz kept, 404 for an unknown file | server/src/app.ts:35 | Proved | app.test.ts:43. In the image, webRoot resolves to /app/web/dist (config.ts:22 from server/dist): smoke-image.sh:34 asserts the page title | |
| Config defaults | Port 8410, /data/ggtv.db, version 0.0.0-dev, web/dist | server/src/config.ts:5-23 | Proved | config.test.ts:6 | |
| Config from the environment | GGTV_DB_PATH and GGTV_VERSION used, empty values fall back | server/src/config.ts:20-21 | Proved | config.test.ts:15, config.test.ts:21 | |
| Released image reports its own version | /healthz version equals the release tag | Dockerfile:21,27 to config.ts:21 to app.ts:31 | Gap | The chain reads right, but no test asserts it: smoke-image.sh:26 checks only r.ok, and app.test.ts:24 uses inject. Gate 0.1.1 F3 | #11 (fix round in 0.1.1's gate) |
| First start creates the database | Folder, file, schema, WAL, created_with_version recorded | server/src/db/open.ts:14 | Proved | open.test.ts:19 | |
| Second start applies nothing and keeps rows | No migration re-run, rows and created_with_version kept | server/src/db/open.ts:20-22 | Proved | open.test.ts:31, migrate.test.ts:40 | |
| A failed open closes the handle and reports | Handle closed, error rethrown | server/src/db/open.ts:24 | Read OK | Followed to index.ts:10-18, which prints databaseErrorLines and exits 1 (gate 0.1.6). No test drives the catch: errors.test.ts:36 fails in mkdirSync, before the try (re-checked gate 0.1.7) | |
| Migrations applied in order to a new database | Every version applied once, recorded | server/src/db/migrate.ts:33 | Proved | migrate.test.ts:33 | |
| Only a new migration applied, rows kept | Upgrade adds the column, keeps rows | server/src/db/migrate.ts:34 | Proved | migrate.test.ts:52 | |
| A failing migration is rolled back | Nothing recorded, schema and rows unchanged | server/src/db/migrate.ts:37 | Proved | migrate.test.ts:64 | |
| A database newer than the build is refused | Throws with a clear reason, data unchanged; no /data hint | server/src/db/migrate.ts:25 | Proved | migrate.test.ts:81; errors.test.ts:49 asserts a single start-up line (gates 0.1.6, 0.1.7: now a SchemaRefusal, migrate.ts:29) | |
| Out-of-order or duplicate migration list rejected | Throws before touching the database | server/src/db/migrate.ts:12 | Proved | migrate.test.ts:85 (out of order). A duplicate takes the same `<=` branch, read only | |
| Migration 1, app_info | A key/value table | server/src/db/migrations.ts:7 | Proved | open.test.ts:19 and open.test.ts:31 read and write it; its fingerprint is pinned by migrations.test.ts:21 (gate 0.1.5) | |
| Start failure message and exit | "error:" line with the path and reason, then the /data hint for a file-system cause, nothing more for a schema refusal, the report hint otherwise; exit 1 | server/src/index.ts:10-18 | Read OK | Prints every line of databaseErrorLines (errors.ts:33-42) to stderr, then process.exit(1), before buildApp and listen, so "stopped before serving anything" holds. No test drives index.ts (gates 0.1.6, 0.1.7) | |
| A renamed shipped migration stops start-up | Throws "Shipped migration N was renamed from A to B. This GGTV build doesn't match the database; the data has not been changed. Install the release you were running before.", nothing applied or changed, no /data hint | server/src/db/migrate.ts:46-51 | Proved | migrate.test.ts:153 asserts the message, versions still [1] and the columns unchanged. A SchemaRefusal (migrate.ts:50), so errors.ts:39 adds no hint; errors.test.ts:83 asserts one start-up line. Followed to index.ts:10-18 (gates 0.1.6, 0.1.7) | |
| A shipped migration left out of the build stops start-up | Throws "Shipped migration N (name) is missing from this GGTV build." with the operator line, nothing applied, no /data hint | server/src/db/migrate.ts:39-45 | Proved | migrate.test.ts:168; errors.test.ts:44 asserts the exact single start-up line (gates 0.1.6, 0.1.7) | |
| Editing a shipped migration fails CI | Any change to a migration's version, name or SQL fails the check | server/src/db/migrations.test.ts:21 | Proved | SHA-256 of version, name and SQL per migration against pinned values (migrations.test.ts:9-14); a new migration also fails until its value is added. Values not recomputed here: CI confirms | |
| A migration added below the newest applied version | Refused, like a rename: the list no longer matches what the database ran | server/src/db/migrate.ts:55-64 | Proved | Gate 0.1.6: migrate.test.ts:180 refuses it with versions [1, 3] and columns unchanged; errors.test.ts:52 drives it to the start-up line (line ref gate 0.1.7). Was Gap, gate 0.1.5 F2 | #76 (gate 0.1.5 F2, fixed by order 76-gate1) |
| The below-version refusal speaks to the operator | Same operator wording as the missing and renamed refusals | server/src/db/migrate.ts:59-63 | Gap | Still says "Give it a version above every shipped migration instead", a developer instruction, before the operator line; the two siblings dropped theirs. Pinned by errors.test.ts:52-56. Gate 0.1.6 F2; unchanged at gate 0.1.7 (migrate.ts:62-66) | #145 (gate 0.1.6 F2, item #142) |
| A migration that fails at start-up tells the operator what to do | Names the failed migration, says it was undone and the schema version the database is at, gives an action that is true for this failure | server/src/db/migrate.ts:87-101, errors.ts:22-23 | Fails | Gate 0.1.7: the line now names, undoes and versions it (errors.test.ts:61-73), then REPORT_HINT says "kept /data as it was. Don't go back to an older release". With migration 2 committed in the same start (the test's own case: 1 to 2, line 70) /data was changed; with nothing applied the previous release still opens it, yet the hint forbids going back. Gate 0.1.6 F1 was Gap | #147 (gate 0.1.6 F1; gate 0.1.7 F1, fixed by orders 147-gate1, 147-gate5, 147-gate6, 147-gate8, not re-audited) |
| Start-up lines for a file-system failure | The error line, then "If /data is not mounted or GGTV cannot write to it..." | server/src/db/errors.ts:21-35 | Proved | errors.test.ts:24-34: SQLITE_CANTOPEN, EACCES, EROFS, ENOSPC and extended SQLITE_READONLY_DBMOVED, SQLITE_IOERR_WRITE get the hint; SQLITE_CORRUPT and SQLITE_BUSY get the report hint instead (gate 0.1.7) | |
| A real open failure gets the /data hint | openDatabase's own error (folder can't be made) ends with the hint | server/src/db/open.ts:15 to errors.ts:32 | Proved | errors.test.ts:36 (mkdirSync under a file: ENOTDIR on Linux, ENOENT on Windows, both listed; line ref gate 0.1.7) | |
| Start-up lines for a schema refusal | One line with the refusal's own message, no hint | server/src/db/errors.ts:37-41 | Proved | errors.test.ts:41-59 (missing, newer, below-version, exact lines) and :83 (renamed). All four throws are SchemaRefusal (migrate.ts:29,43,50,62); target ES2022 keeps instanceof working (gate 0.1.7) | |
| A thrown non-Error value | Printed as text in the error line, then the report hint | server/src/db/errors.ts:34 | Proved | errors.test.ts:34 ('disk gone', gate 0.1.7) | |
| Any other start-up failure ends with a next step | Neither a file-system code nor a schema refusal: the error line, then REPORT_HINT | server/src/db/errors.ts:39-40 | Proved | errors.test.ts:32-34 (SQLITE_CORRUPT, SQLITE_BUSY, a non-Error) and :69, :73 (a failed migration). Hint wording: gate 0.1.7 F1; locked database: F2 (gate 0.1.7) | |
| A failed migration's line names it, says it was undone and gives the schema version | "Migration N (name) failed and was undone: reason. The database stays at schema version V.", V the last version this start applied, else the version before it | server/src/db/migrate.ts:87-101 | Proved | errors.test.ts:61-73: V 2 after migration 2 committed in the same start (MAX(version) 2 asserted), and V 2 with nothing applied (the `again` call); both rows rolled back (gate 0.1.7) | |
| A failed migration keeps its SQLite code | A disk-full, read-only or I/O failure mid-migration still gets the /data hint | server/src/db/migrate.ts:96-99 to errors.ts:37 | Read OK | errors.test.ts:80 asserts code SQLITE_ERROR is carried; code to hint is errors.test.ts:28-31. No test drives a disk-full migration (gate 0.1.7) | |
| A locked database at start-up | Another program holding /data/ggtv.db (a second container, a SQLite tool) gets a step that fixes it | server/src/db/errors.ts:37-41 | Gap | SQLITE_BUSY and SQLITE_LOCKED aren't file-system codes, so they get "report the line above as a GGTV bug"; errors.test.ts:33 pins it. Traced, not run (gate 0.1.7 F2) | #147 (gate 0.1.7 F2, fixed by orders 147-gate1, 147-gate2, 147-gate7: BUSY_HINT, not re-audited) |
| A foreign-key refusal at start-up reads once | "Migration N (name) failed and was undone: it leaves rows that point at missing rows. ..." | server/src/db/migrate.ts:83, 92-95 | Gap | The inner message repeats "Migration 3 (channels_drop)" after the wrapper's own; migrate.test.ts:143 asserts only a substring, so it passes (gate 0.1.7 F3) | #147 (gate 0.1.7 F3, fixed by orders 147-gate4, 147-gate9, not re-audited) |
| Migration 2, channels | Channel table with the design's key fields (v2: banded number, tvg-id, guide category, owner favourited); rules stored as valid JSON; tvg-id never all digits; number and tvg-id unique | server/src/db/migrations.ts:13 | Proved | schema.test.ts:75 refuses rules 'not json' and tvg-id '105', stores and reads back '{"all":[]}'. Logo and schedule fields move to later tables in design v2 ("Data model changes") | |
| Migration 3, queue overrides, viewing sessions, mirror playlists | Deleting a channel removes its overrides and sessions; refused while it has mirror playlists | server/src/db/migrations.ts:37 | Proved | schema.test.ts:47 (FOREIGN KEY failure with a playlist, cascade after it is removed) | |
| Migration 4, activity log, metadata overrides, settings | The three tables with the design's fields; source only lookup or manual | server/src/db/migrations.ts:73 | Proved | schema.test.ts:75 writes a log entry, an override and a setting | |
| A 0.1.1 install with records upgrades to 0.1.5 | Migrations 2-4 applied, every app_info row kept | server/src/db/migrations.ts:6 | Proved | schema.test.ts:31 (applied [2, 3, 4], both rows kept); open.test.ts:31 for a second start | |
| No library contents or watch history stored | No such tables | server/src/db/migrations.ts:6 | Proved | schema.test.ts:75 asserts the exact table list. activity_log holds GGTV's own writes for undo (migrations.ts:75-76) | |
| Every setting has a label, a valid default and a one-line explanation | One line, ending in a full stop; default passes its own rules; keys unique | server/src/db/settings.ts:17 | Proved | settings.test.ts:23. Three settings registered; none has a reader yet and no route or GUI lists them (data layer only) | |
| Read an unset setting | Its default | server/src/db/settings.ts:78 | Proved | settings.test.ts:33 | |
| Store a setting | Kept after the database is opened again; updated_at set | server/src/db/settings.ts:94 | Proved | settings.test.ts:40 | |
| Reset a setting | Back to its default, stored row removed | server/src/db/settings.ts:107 | Proved | settings.test.ts:40 (count 0 after reset) | |
| An unknown setting | "There is no setting called X." for read, store and reset | server/src/db/settings.ts:53 | Proved | settings.test.ts:58 | |
| A bad value | Refused with a sentence (below min, above max, a fraction, wrong type, not on/off), stored value kept | server/src/db/settings.ts:62 | Proved | settings.test.ts:64 | |
| A stored value that no longer fits | Read as the default | server/src/db/settings.ts:84-90 | Proved | settings.test.ts:76 (wrong type and unparseable JSON) | |
| List every setting | Label, value, default, explanation and whether it's the default, in registry order | server/src/db/settings.ts:113 | Proved | settings.test.ts:33, settings.test.ts:40 (exact object) | |
| The Jellyfin API key stored encrypted | Encrypted with a per-install key file in /data, never plain text; raw row isn't the key | server/src/db/settings.ts | Gap | Not built: no secret setting kind, no key file, no Jellyfin URL or API key setting (#17 criterion 3; design lines 160 and 212). Gate 0.1.5 F1 | #17 (criterion 3, still open: slice B) |
| .nvmrc and the Dockerfile's Node version agree | Check fails, naming both versions, when they differ | server/src/tooling/node-version.test.ts:31 | Proved | node-version.test.ts:31 on the real files (both 22.23.5 at 43bd345); node-version.test.ts:35 asserts the message for a drifted stage either way | |
| One exact Node version in .nvmrc and in both Dockerfile stages | x.y.z in .nvmrc; at least two exact `FROM node:x.y.z-` lines | server/src/tooling/node-version.test.ts:23 | Proved | node-version.test.ts:23, node-version.test.ts:27 (a floating tag isn't counted, node-version.test.ts:35) | |
| Dependabot's Docker note | Says a Node bump needs .nvmrc set to match and the check fails until it is | .github/dependabot.yml:44-45 | Read OK | Text matches the test's behaviour | |
| Dependabot moves the hooks plugin with the lint packages | eslint-plugin-react-hooks in the typescript-and-lint group | .github/dependabot.yml:32 | Read OK | | |
| Lint forbids `!` non-null assertions | `npm run lint` reports no-non-null-assertion as an error, every file | eslint.config.js:10 | Read OK | Local stdin probe on 43bd345 (no file written) reported the error; `eslint .` exit 0. No test | |
| Lint checks React hooks in the GUI | rules-of-hooks and the recommended hook rules on web/src, a missing effect dependency an error | eslint.config.js:12-13 | Read OK | Local stdin probe reported react-hooks/exhaustive-deps as an error; print-config on web/src/App.tsx shows it at 2; the repository lints clean. No test | |
| Serve on 0.0.0.0:8410 | The API and GUI answer on port 8410 | server/src/index.ts:32 | Proved | smoke-image.sh:26 and smoke-image.sh:34 against the built image | |
| Graceful stop on SIGTERM or SIGINT | Finish requests, close the database, exit 0 | server/src/index.ts:23 | Read OK | Node is PID 1 through the entrypoint's exec chain (docker-entrypoint.sh:10), so the handler gets docker stop's SIGTERM. No test drives it | |
| Release compose file contents | Pinned image, 8410, ./ggtv-data:/data, external jellyfin network, unless-stopped | server/src/release/compose.ts:7 | Proved | compose.test.ts:8, compose.test.ts:14, compose.test.ts:19, compose.test.ts:25 | |
| Compose file refuses a non-release version | Throws for "", latest, 0.1, v0.1.12, a trailing space | server/src/release/compose.ts:8 | Proved | compose.test.ts:30 | |
| Write the release's docker-compose.yml | The file is written and Compose accepts it before main is pushed | server/src/release/write-compose.ts:6 | Gap | Runs only in ci-build.sh release mode, after the push. The PR check never writes or validates it, and check mode's 0.0.0-dev is refused by composeFile. Gate 0.1.1 F2 | #12 (fix round in 0.1.1's gate) |
| write-compose usage error | Usage line and exit 2 when an argument is missing | server/src/release/write-compose.ts:7 | Read OK | No test | |
| The compose file beside a real Jellyfin | `docker compose up` works on the owner's host | server/src/release/compose.ts:23-28 | Not checked | Needs the owner's host: the external network, bind-mount ownership and GHCR login. A live check would settle it | |
| Spike URLs registered only when the spike is given | /spike/* exist with options.spike, 404 without | server/src/app.ts:68-70 | Proved | spike/routes.test.ts:80 (off, 404), spike/routes.test.ts:89 onwards (on) | |
| Config reads the spike settings | spike is null unless GGTV_SPIKE=1, else the parsed settings | server/src/config.ts:26 | Proved | spike/config.test.ts:18 (`loadConfig({}).spike` null), spike/config.test.ts:25 (`loadConfig(FULL).spike.startSeconds` 90) | |
| Start with the spike on | The spike gets its config and a real Jellyfin client; a warning names it and what is missing, never the key | server/src/index.ts:20-25 | Read OK | Problems hold only setting names (spike/config.ts:34-40). No test drives index.ts | |
| Formatter settings | Root .prettierrc: 120 columns, single quotes, trailing commas | .prettierrc, server/src/tooling/format.test.ts:26 | Proved | format.test.ts:26 | |
| Format check rejects drift | A 3-space-indented block and double quotes fail; house style passes | server/src/tooling/format.test.ts:31-44 | Proved | format.test.ts:31, format.test.ts:35, format.test.ts:41 (prettier.check with the resolved settings) | |
| Repository passes `npm run format:check` | Exit 0 on the commit that adds it, so CI's format step (ci-build.sh:46, before the tests) is green | package.json `format:check` | Fails | `prettier --check .` (3.10.1) on 5da0142 flags 31 files, e.g. spike/config.ts:49 and spike/testing/xml.ts:76 (no final newline), spike/routes.test.ts:39-42, spike/hls.test.ts:99,103, web/src/App.tsx:98. Gate 0.1.2 F1 | #79 (gate 0.1.2 F1) |
