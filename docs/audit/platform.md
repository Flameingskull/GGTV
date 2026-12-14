# Function audit: platform

> No full audit yet: rows from build gates only.
> Build gate 0.1.1: 23 functions checked.
> Build gate 0.1.2: 6 functions checked.
> Audited 2026-11-27 against 0.1.1. Files read in full: 13 of 13 (build gate scope).
> Audited 2026-12-06 against 0.1.2 (gate): app.ts, config.ts, index.ts and tooling/format.test.ts read in full.
> Results: 19 Proved, 5 Read OK, 2 Fails, 2 Gap, 1 Not checked.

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
| A failed open closes the handle and reports | Handle closed, error rethrown | server/src/db/open.ts:24 | Read OK | Followed to index.ts:8, which prints the reason and exits 1. No test drives the catch | |
| Migrations applied in order to a new database | Every version applied once, recorded | server/src/db/migrate.ts:33 | Proved | migrate.test.ts:33 | |
| Only a new migration applied, rows kept | Upgrade adds the column, keeps rows | server/src/db/migrate.ts:34 | Proved | migrate.test.ts:52 | |
| A failing migration is rolled back | Nothing recorded, schema and rows unchanged | server/src/db/migrate.ts:37 | Proved | migrate.test.ts:64 | |
| A database newer than the build is refused | Throws with a clear reason, data unchanged | server/src/db/migrate.ts:25 | Proved | migrate.test.ts:77 | |
| Out-of-order or duplicate migration list rejected | Throws before touching the database | server/src/db/migrate.ts:12 | Proved | migrate.test.ts:85 (out of order). A duplicate takes the same `<=` branch, read only | |
| Migration 1, app_info | A key/value table | server/src/db/migrations.ts:7 | Proved | open.test.ts:19 and open.test.ts:31 read and write it | |
| Start failure message and exit | "error:" line with the path and reason, exit 1 | server/src/index.ts:8 | Read OK | The hint at index.ts:14 is the same for every cause, including a downgrade, where the reason line gives the right action | |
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
