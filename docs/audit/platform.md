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
> Build gate 0.1.8: 19 functions checked.
> Audited 2026-12-20 against 0.1.8 (gate, commit 42611af): db/errors.ts, db/errors.test.ts, db/migrate.ts,
> db/migrate.test.ts, db/open.ts and index.ts read in full (#145, #146, #148).
> Results: 49 Proved, 10 Read OK, 2 Fails, 4 Gap, 1 Not checked.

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
| A failed open closes the handle and reports | Handle closed, error rethrown | server/src/db/open.ts:24 | Read OK | Followed to index.ts:10-18, which prints databaseErrorLines and exits 1. Gate 0.1.8: errors.test.ts:69 now drives the catch (SQLITE_NOTADB from the WAL pragma, open.ts:18) and asserts the rethrown error's lines; nothing asserts the handle was closed | |
| Migrations applied in order to a new database | Every version applied once, recorded | server/src/db/migrate.ts:33 | Proved | migrate.test.ts:33 | |
| Only a new migration applied, rows kept | Upgrade adds the column, keeps rows | server/src/db/migrate.ts:34 | Proved | migrate.test.ts:52 | |
| A failing migration is rolled back | Nothing recorded, schema and rows unchanged | server/src/db/migrate.ts:37 | Proved | migrate.test.ts:64 | |
| A database newer than the build is refused | Throws with a clear reason, data unchanged; no /data hint | server/src/db/migrate.ts:34-39 | Proved | migrate.test.ts:81; errors.test.ts:83 asserts a single start-up line (a SchemaRefusal; line refs gate 0.1.8) | |
| Out-of-order or duplicate migration list rejected | Throws before touching the database | server/src/db/migrate.ts:12 | Proved | migrate.test.ts:85 (out of order). A duplicate takes the same `<=` branch, read only | |
| Migration 1, app_info | A key/value table | server/src/db/migrations.ts:7 | Proved | open.test.ts:19 and open.test.ts:31 read and write it; its fingerprint is pinned by migrations.test.ts:21 (gate 0.1.5) | |
| Start failure message and exit | "error:" line with the path and reason, then the /data, busy or damaged hint by cause, nothing more for a schema refusal, the report hint otherwise; exit 1 | server/src/index.ts:10-18 | Read OK | Prints every line of databaseErrorLines (errors.ts:43-57) to stderr, then process.exit(1), before buildApp and listen, so "stopped before serving anything" holds. No test drives index.ts (gates 0.1.6, 0.1.7, 0.1.8) | |
| A renamed shipped migration stops start-up | Throws "Shipped migration N was renamed from A to B. This GGTV build doesn't match the database; the data has not been changed. Install the release you were running before.", nothing applied or changed, no /data hint | server/src/db/migrate.ts:53-57 | Proved | migrate.test.ts:153 asserts the message, versions still [1] and the columns unchanged. A SchemaRefusal, so errors.ts:53 adds no hint; errors.test.ts:120 asserts one start-up line. Text now built from MISMATCH (migrate.ts:14-16). Followed to index.ts:10-18 (line refs gate 0.1.8) | |
| A shipped migration left out of the build stops start-up | Throws "Shipped migration N (name) is missing from this GGTV build." with the operator line, nothing applied, no /data hint | server/src/db/migrate.ts:48-52 | Proved | migrate.test.ts:168; errors.test.ts:78-82 asserts the exact single start-up line. Text built from MISMATCH (line refs gate 0.1.8) | |
| Editing a shipped migration fails CI | Any change to a migration's version, name or SQL fails the check | server/src/db/migrations.test.ts:21 | Proved | SHA-256 of version, name and SQL per migration against pinned values (migrations.test.ts:9-14); a new migration also fails until its value is added. Values not recomputed here: CI confirms | |
| A migration added below the newest applied version | Refused, like a rename: the list no longer matches what the database ran | server/src/db/migrate.ts:59-69 | Proved | Gate 0.1.6: migrate.test.ts:180 refuses it with versions [1, 3] and columns unchanged; errors.test.ts:84-92 drives it to the start-up line (line refs gate 0.1.8). Was Gap, gate 0.1.5 F2 | #76 (gate 0.1.5 F2, fixed by order 76-gate1) |
| The below-version refusal speaks to the operator | Same operator wording as the missing and renamed refusals, from one shared text | server/src/db/migrate.ts:14-16, 64-69 | Proved | Gate 0.1.8: one constant MISMATCH, used by the three throws (migrate.ts:50, 55, 67); the developer instruction moved to a code comment (line 60). migrate.test.ts:184-189 and errors.test.ts:86-92 assert the exact operator text and that "Give it a version" is gone. Was Gap, gate 0.1.6 F2 | #145 (gate 0.1.6 F2, item #142; resolved in 0.1.8) |
| A migration that fails at start-up tells the operator what to do | Names the failed migration, says it was undone and the schema version the database is at, gives an action that is true for this failure | server/src/db/migrate.ts:89-108, errors.ts:26, 53-54 | Proved | Gate 0.1.8 (current code): the line names the migration, says it was undone and where the database stands (applied this start, or nothing changed), then REPORT_HINT "GGTV stopped before serving anything. Report the line above as a GGTV bug.", true for both cases. errors.test.ts:97-109 asserts both lines for both cases. A carried SQLite code picks the /data, busy or damaged hint instead (migrate.ts:103-106). Was Fails, gate 0.1.7 F1 | #147 (gate 0.1.6 F1; gate 0.1.7 F1, fixed by orders 147-gate1, 147-gate5, 147-gate6, 147-gate8, not re-audited) |
| Start-up lines for a file-system failure | The error line, then "If /data is not mounted or GGTV cannot write to it..." for every listed code and its extended forms | server/src/db/errors.ts:8-22, 47-48 | Proved | Gate 0.1.8 (#146): errors.test.ts:30-46 asserts all 11 FILE_SYSTEM_CODES (SQLITE_CANTOPEN, SQLITE_READONLY, SQLITE_PERM, SQLITE_IOERR, SQLITE_FULL, EACCES, EPERM, EROFS, ENOENT, ENOTDIR, ENOSPC) plus extended SQLITE_READONLY_DBMOVED and SQLITE_IOERR_WRITE. The test's list is a hand copy, so a code added later isn't caught automatically | #146 |
| A real open failure gets the /data hint | openDatabase's own error ends with the hint, both from the folder step and from better-sqlite3 itself | server/src/db/open.ts:15-16 to errors.ts:47 | Proved | errors.test.ts:55 (mkdirSync under a file: ENOTDIR on Linux, ENOENT on Windows) and, gate 0.1.8 (#146), errors.test.ts:64-65: a folder opened as the database throws a real SqliteError (SQLITE_CANTOPEN) and gets exactly [error line, MOUNT_HINT] | #146 |
| Start-up lines for a schema refusal | One line with the refusal's own message, no hint | server/src/db/errors.ts:53 | Proved | errors.test.ts:75-95 (missing, newer, below-version, exact lines) and :120 (renamed). All four throws are SchemaRefusal (migrate.ts:35, 49, 54, 65) and carry no code, so no earlier branch catches them (line refs gate 0.1.8) | |
| A thrown non-Error value | Printed as text in the error line, then the report hint | server/src/db/errors.ts:44 | Proved | errors.test.ts:53 ('disk gone', line ref gate 0.1.8) | |
| Any other start-up failure ends with a next step | Not a file-system, busy or damaged code and not a schema refusal: the error line, then REPORT_HINT | server/src/db/errors.ts:53-54 | Proved | Gate 0.1.8 (#148 criterion 2): errors.test.ts:50 (SQLITE_ERROR), :53 (a non-Error), :105 and :109 (a failed migration) | #148 |
| A failed migration's line names it, says it was undone and gives the schema version | "Migration N (name) failed and was undone: reason." then where the database stands, V the last version this start applied, else the version before it | server/src/db/migrate.ts:89-108 | Proved | errors.test.ts:97-109: version 2 after migration 2 committed in the same start (MAX(version) 2 asserted), and "Nothing was changed: the database stays at schema version 2." on the next try (line refs gate 0.1.8) | |
| A failed migration keeps its SQLite code | A disk-full, read-only, I/O, locked or corrupt failure mid-migration still gets its own hint | server/src/db/migrate.ts:103-106 to errors.ts:47-52 | Read OK | errors.test.ts:116-117 asserts code SQLITE_ERROR is carried on the error and its cause; code to hint is errors.test.ts:30-52. No test drives a disk-full or corrupt migration (gate 0.1.8) | |
| A locked database at start-up | Another program holding /data/ggtv.db (a second container, a SQLite tool) gets a step that fixes it | server/src/db/errors.ts:24, 31, 49-50 | Proved | Gate 0.1.8 (current code): SQLITE_BUSY and SQLITE_LOCKED with extended forms get BUSY_HINT "Another program or GGTV container is using this database. Stop it, then start GGTV again."; errors.test.ts:51-52 (SQLITE_BUSY, SQLITE_LOCKED_SHAREDCACHE). Synthetic codes only: no real lock is driven. Was Gap, gate 0.1.7 F2 | #147 (gate 0.1.7 F2) |
| A foreign-key refusal at start-up reads once | "Migration N (name) failed and was undone: it leaves rows that point at missing rows. ..." | server/src/db/migrate.ts:85, 99-101 | Proved | Gate 0.1.8 (current code): the inner message is only "it leaves rows that point at missing rows"; migrate.test.ts:143-145 asserts the substring from "Migration 3 (channels_drop) failed and was undone: it leaves", which a repeated name would break. Was Gap, gate 0.1.7 F3 | #147 (gate 0.1.7 F3) |
| A damaged database file at start-up says to restore it | SQLITE_CORRUPT (and extended forms) and SQLITE_NOTADB end with DAMAGED_HINT, not the bug report hint | server/src/db/errors.ts:28-33, 51-52 | Proved | Gate 0.1.8 (#148): errors.test.ts:47-49 (SQLITE_CORRUPT, SQLITE_NOTADB, SQLITE_CORRUPT_INDEX) and errors.test.ts:66-69, a real text file opened as /data/ggtv.db: SQLITE_NOTADB from the WAL pragma (open.ts:18), lines exactly [error line "file is not a database", DAMAGED_HINT]. Real SQLITE_CORRUPT not driven | #148 |
| The damaged-database hint is a safe step | Following it (restore a backup, or move the file aside) gives a good database and keeps the old one whole | server/src/db/errors.ts:28-29 | Gap | The database runs in WAL mode (open.ts:18), but the hint names one file. After an unclean stop the -wal survives a SQLITE_NOTADB start; moving or replacing only ggtv.db leaves it to be replayed into the new or restored file, and the set-aside copy lacks its WAL's commits. Traced against SQLite's documented WAL behaviour, not run (gate 0.1.8 F1). Fix round: errors.ts:29 now says stop GGTV and move ggtv.db, ggtv.db-wal and ggtv.db-shm aside together; errors.test.ts:50-51 assert both sibling names. Reviewed by the order's owner, not re-audited | #148 (gate 0.1.8 F1, fixed by orders 148-gate1, 148-gate2, not re-audited) |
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
