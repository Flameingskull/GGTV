# Function audit: platform

> Audited 2026-12-22 against 0.1.11-2 (full audit, `/function-audit all`). Files read in full: 23 of 23.
> Results: 73 Proved, 11 Read OK, 0 Fails, 6 Gap, 4 Not checked.
> Build gate 0.1.12: 16 functions checked.

Paths followed outside the area, read to trace a function to its result (no rows of their own here): `Dockerfile`,
`docker-entrypoint.sh`, `.github/scripts/ci-build.sh`, `.github/scripts/smoke-image.sh`, `.nvmrc`, `package.json`,
`server/src/spike/config.ts`, `web/src/health.ts`, the "Deployment" and "Security and access" sections of
`docs/reference/2026-11-26-design.md` and "Schedule shape" in `docs/reference/2026-12-15-design-v2.md`.

## Files

| File | Read in full |
| --- | --- |
| server/src/index.ts | Yes |
| server/src/config.ts | Yes |
| server/src/config.test.ts | Yes |
| server/src/app.ts | Yes |
| server/src/app.test.ts | Yes |
| server/src/db/migrate.ts | Yes |
| server/src/db/migrate.test.ts | Yes |
| server/src/db/migrations.ts | Yes |
| server/src/db/migrations.test.ts | Yes |
| server/src/db/schema.test.ts | Yes |
| server/src/db/settings.ts | Yes |
| server/src/db/settings.test.ts | Yes |
| server/src/db/open.ts | Yes |
| server/src/db/open.test.ts | Yes |
| server/src/db/errors.ts | Yes |
| server/src/db/errors.test.ts | Yes |
| server/src/db/secrets.ts | Yes |
| server/src/db/secrets.test.ts | Yes |
| server/src/release/compose.ts | Yes |
| server/src/release/compose.test.ts | Yes |
| server/src/release/write-compose.ts | Yes |
| server/src/tooling/format.test.ts | Yes |
| server/src/tooling/node-version.test.ts | Yes |

## Functions

### Start, stop and configuration (index.ts, config.ts)

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Start the container: open the database, then serve on port 8410 | `/healthz` answers on 8410 and `/data/ggtv.db` exists | server/src/index.ts:8-38 | Proved | `.github/scripts/smoke-image.sh:27-35,44` (CI, every build): waits for `/healthz` on 127.0.0.1:8410, then `test -f /data/ggtv.db` | |
| Report the release version | `/healthz` gives the version the image was built as | server/src/config.ts:32, Dockerfile:21-27 | Proved | smoke-image.sh:37-39 compares the reported version with the build's tag; config.test.ts "takes the database path and the version from the environment" | |
| Defaults when nothing is set | Port 8410, `/data/ggtv.db`, version `0.0.0-dev`; empty values fall back | server/src/config.ts:7-9,27-36 | Proved | config.test.ts "uses port 8410, /data/ggtv.db ...", "falls back to the defaults for empty values" | |
| Key file location | `ggtv.key` beside the database, so it shares the volume and backup | server/src/config.ts:12,31 | Proved | config.test.ts "keeps the key file beside the database" (default and a test path) | |
| Find the built GUI in the repository and in the image | `webRoot` is `web/dist` relative to the server build | server/src/config.ts:33 | Proved | config.test.ts asserts `endsWith(web/dist)`; smoke-image.sh:41-42 fetches `/` in the image and finds `<title>GGTV` | |
| Database won't open at start | The reason and one next step on stderr, then exit 1, nothing served | server/src/index.ts:10-19 | Read OK | Followed to `databaseErrorLines` (errors.ts:43-57, its lines Proved below) and `process.exit(1)`. stderr to Docker's pipe is synchronous on Linux, so the lines are written before exit. No test runs index.ts itself | |
| Stop on SIGTERM or SIGINT | Open requests finish, the database closes, exit 0 | server/src/index.ts:29-36 | Read OK | `app.close()` then `db.close()`; node runs as PID 1 via `exec setpriv` (docker-entrypoint.sh:14) and has explicit handlers, so `docker stop` reaches it. A second signal runs the same steps again harmlessly. No test sends a signal | |
| Port already in use at start | Startup fails with a readable reason | server/src/index.ts:38 | Read OK | The rejected `app.listen` ends the process with Node's own `Error: listen EADDRINUSE ... 0.0.0.0:8410` and exit 1. Only reachable with host networking; the message names the port | |
| Spike on (GGTV_SPIKE=1) | A start-up warning says the spike is on and its stream gives out the key | server/src/index.ts:22-26 | Read OK | `spikeStartupWarning` (spike/config.ts:58-65) logged at warn; the key itself is never in the line. The spike's routes belong to the spike area | |
| Stop within Docker's 10-second stop timeout while a long request is open | The database is closed before Docker kills the process | server/src/index.ts:29-34 | Not checked | Needs a running container with an open stream. `app.close()` waits for in-flight requests; a SIGKILL after 10 s leaves the WAL to recover on the next start (no data loss expected). Settled by a smoke step that `docker stop`s the container mid-request and checks the exit code and log | |

### The HTTP server (app.ts)

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| `/healthz` when the database works | 200, `{status: ok, version, database: ok}` | server/src/app.ts:43-61 | Proved | app.test.ts "answers 200 with the version when the database works" | |
| `/healthz` when the database is closed | 503, `{status: error, database: error}` | server/src/app.ts:53-60 | Proved | app.test.ts "answers 503 when the database is not available" | |
| `/healthz` when another connection holds the write lock | 503 while locked, 200 once free | server/src/app.ts:46-52 | Proved | app.test.ts "answers 503 while another connection holds the write lock, and 200 once it is free" | |
| `/healthz` when `/data` is read-only | 503 | server/src/app.ts:46-52 | Proved | app.test.ts "answers 503 when /data is read-only" | |
| `/healthz` records the time of the last check | An ISO timestamp in `app_info.last_health_check` | server/src/app.ts:47-51 | Proved | app.test.ts write-lock test reads the row and round-trips it through `Date` | |
| A failing health check says why | One warn line with the SQLite code and message in the container log | server/src/app.ts:53-58 | Proved | app.test.ts "logs why a failing health check failed, and nothing for a healthy one" (`SQLITE_BUSY`, level 40, one line) and "names a read-only database, and leaves the code out when the error has none" (`SQLITE_READONLY`, a closed database). Fixed in 0.1.12 | #162 |
| Health checks don't fill the log while healthy | No line in the log | server/src/app.ts:43 | Proved | app.test.ts "leaves out health checks and query strings" asserts the log has no `/healthz`; "logs why a failing health check failed, and nothing for a healthy one" asserts no line before the failure and none after it recovers | |
| Docker marks the container unhealthy | HEALTHCHECK fails on any non-2xx | Dockerfile:38-39 | Read OK | `r.ok ? 0 : 1`, a 503 exits 1; 3 retries at 30 s. smoke-image.sh:51 proves only that a HEALTHCHECK exists, not that it turns unhealthy | |
| The request log never holds a query string | Method, path and caller only; a key in `?api_key=` never reaches the log | server/src/app.ts:25-35 | Proved | app.test.ts "leaves out health checks and query strings": three secrets in query strings, none in the log, `"url":"/index.html"` present; "logs why a failing health check failed..." asserts the same of the failing health check's line | |
| Unknown route | 404 JSON `{message, error, statusCode}`, path-only log line | server/src/app.ts:62-66 | Proved | app.test.ts asserts the body for `/missing.js?api_key=...` and the log line without the query | |
| Serve the GUI | `index.html` at `/`, files from `web/dist`, 404 for a missing file, `/healthz` still answered | server/src/app.ts:72-74 | Proved | app.test.ts "serves index.html at /, keeps /healthz and answers 404 for a missing file"; smoke-image.sh:41-42 in the image | |
| Same health contract on the server and in the GUI | The GUI reads `status`, `version` and `database` as the server sends them | server/src/app.ts:17-21,56, web/src/health.ts:60-66 | Read OK | Field names and values match; `database: 'error'` maps to the /data message. The GUI side is the web area's | |

### Migrations and the schema (migrate.ts, migrations.ts, open.ts)

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| First start creates the folder, file and schema | Folder made, every migration applied, WAL on, `created_with_version` recorded | server/src/db/open.ts:14-23 | Proved | open.test.ts "creates the folder, the file and the schema on the first start" | |
| Later starts keep the creating version and every row | Nothing applied, rows kept, `created_with_version` unchanged | server/src/db/open.ts:22 | Proved | open.test.ts "applies nothing on a second start and keeps every row" (0.1.1 then 0.1.2) | |
| A failed open releases the file | The connection is closed and the error rethrown | server/src/db/open.ts:24-27 | Read OK | `db.close()` in the catch; errors.test.ts drives openDatabase failures but asserts only the lines | |
| Apply every migration in order to a new database | All versions applied and recorded | server/src/db/migrate.ts:76-110 | Proved | migrate.test.ts "applies every migration in order to a new database" | |
| Second run applies nothing | Empty result, rows kept | server/src/db/migrate.ts:78-80 | Proved | migrate.test.ts "applies nothing on a second run and keeps every row" | |
| Apply only a new migration | Only the new version runs, existing rows kept | server/src/db/migrate.ts:78-80 | Proved | migrate.test.ts "applies only a new migration and keeps every row" | |
| A failing migration is undone | Nothing recorded for it, schema and rows as before | server/src/db/migrate.ts:81-91 | Proved | migrate.test.ts "rolls back a failing migration and records nothing for it" | |
| Refuse a database newer than the build | SchemaRefusal, nothing changed | server/src/db/migrate.ts:34-39 | Proved | migrate.test.ts "refuses a database newer than the code and leaves it unchanged" | |
| Refuse a list out of version order | Error naming both versions | server/src/db/migrate.ts:21-27 | Proved | migrate.test.ts "rejects migrations listed out of order" | |
| Rebuild a referenced table without losing child rows | Foreign keys off while migrating, restored after | server/src/db/migrate.ts:72-75,111-113 | Proved | migrate.test.ts "keeps child rows when a migration rebuilds a referenced table" (asserts 2 items kept, `foreign_keys` back to 1) | |
| Undo a migration that leaves a broken reference | Rolled back with a sentence, foreign keys restored | server/src/db/migrate.ts:83-86 | Proved | migrate.test.ts "rolls back a migration that leaves a broken reference" | |
| `foreign_key_check` scope | Blocks only references a migration breaks | server/src/db/migrate.ts:83 | Read OK | The check covers the whole database, so a pre-existing broken reference would block every later migration. None can exist today: openDatabase always turns foreign keys on (open.ts:19), and no other writer exists | |
| Refuse a renamed shipped migration | SchemaRefusal with the mismatch sentence, nothing changed | server/src/db/migrate.ts:53-57 | Proved | migrate.test.ts "refuses a renamed shipped migration and changes nothing" | |
| Refuse a list missing a shipped migration | SchemaRefusal, nothing changed | server/src/db/migrate.ts:48-52 | Proved | migrate.test.ts "refuses a list that leaves out a shipped migration" | |
| Refuse a migration added below the database's version | SchemaRefusal, nothing changed | server/src/db/migrate.ts:61-69 | Proved | migrate.test.ts "refuses a migration added below the database schema version and changes nothing" | |
| A failed migration says where the database stands | "Nothing was changed" or "This start applied N first"; SQLite code kept | server/src/db/migrate.ts:92-107 | Proved | errors.test.ts "says where the database stands after a failed migration" (both messages, `code` on the error and its cause) | |
| Shipped migrations never change | Each version's fingerprint matches what was released | server/src/db/migrations.ts:6-112 | Proved | migrations.test.ts "keeps every shipped migration exactly as it was released" (5 SHA-256 fingerprints) | |
| Upgrade from a 0.1.1 install | Every `app_info` row kept through every later migration | server/src/db/migrations.ts | Proved | schema.test.ts "keeps every record of a 0.1.1 install through every later migration" | |
| Upgrade from a 0.1.9 install | Every row of all 8 tables kept, secrets table added empty | server/src/db/migrations.ts:105-111 | Proved | schema.test.ts "keeps every record of a 0.1.9 install when the secrets table is added" (tables read from `sqlite_master`) | |
| Deleting a channel | Blocked while it has mirror playlists; overrides and sessions go with it | server/src/db/migrations.ts:43-69 | Proved | schema.test.ts "prevents deleting a channel that has mirror playlists and removes overrides and sessions" | |
| Channel rules and `tvg_id` constraints | Rules must be JSON; `tvg_id` never all digits | server/src/db/migrations.ts:24,26 | Proved | schema.test.ts asserts `not json` and `105` refused with CHECK failures | |
| No library copy or watch history in the schema | Only the 10 listed tables | server/src/db/migrations.ts | Proved | schema.test.ts asserts the full table list | |

### Start-up error messages (errors.ts)

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| File-system and SQLite open failures | The `/data` hint, including extended codes | server/src/db/errors.ts:8-20,47-48 | Proved | errors.test.ts "adds the /data hint to file-system failures only" (every listed code plus `_DBMOVED`, `_WRITE`) and "gives real SQLite open failures their hint" (a folder opened as the database) | |
| A missing mount at start | `/data` hint from a real openDatabase failure | server/src/db/errors.ts:47-48 | Proved | errors.test.ts openDatabase under a file path gives MOUNT_HINT | |
| Another program holds the database | The busy hint | server/src/db/errors.ts:31,49-50 | Proved | errors.test.ts `SQLITE_BUSY`, `SQLITE_LOCKED_SHAREDCACHE` | |
| A damaged or non-SQLite file | The damaged hint naming all three files | server/src/db/errors.ts:28-33,51-52 | Proved | errors.test.ts real text file gives `file is not a database` plus DAMAGED_HINT; `SQLITE_CORRUPT_INDEX` | |
| A schema refusal | Its own sentence only, no second hint | server/src/db/errors.ts:53 | Proved | errors.test.ts "gives schema refusals their own operator message and no /data hint" | |
| Anything else | The report-as-a-bug hint | server/src/db/errors.ts:53-55 | Proved | errors.test.ts `SQLITE_ERROR` and a thrown string | |

### Settings (settings.ts)

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Every setting has a label, valid default and one-line explanation | No hidden settings | server/src/db/settings.ts:17-42 | Proved | settings.test.ts "gives every setting a label, a valid default and a one-line explanation" | |
| Defaults match the design | Played threshold 90 %, guide horizon 12 h | server/src/db/settings.ts:21,30 | Read OK | design.md:86 "default 90%"; design-v2.md:158 "12 h". Retention 90 days: the design gives no default ("configurable period", design.md:158) | |
| An unset setting reads as its default | Default value, `isDefault` true | server/src/db/settings.ts:80-85,139 | Proved | settings.test.ts "reads every unset setting as its default" | |
| Save and reset a setting | Survives a reopen; reset removes the row and reads the default | server/src/db/settings.ts:96-112 | Proved | settings.test.ts "keeps a stored value after the database is opened again, and resets it to the default" | |
| Unknown setting | Refused by get, set and reset with a sentence | server/src/db/settings.ts:55-61 | Proved | settings.test.ts "refuses a setting that does not exist" | |
| A bad value is refused with a reason | Above max, below min, a fraction, wrong type, boolean kind; stored value kept | server/src/db/settings.ts:64-77,96-101 | Proved | settings.test.ts "refuses a bad value with a reason and keeps the stored one" | |
| A stored value that no longer fits reads as the default | Out-of-rule or non-JSON reads as the default | server/src/db/settings.ts:86-92 | Proved | settings.test.ts "reads a stored value that no longer fits its rules as the default" | |
| The ignored stored value is shown beside the default | `ignoredStoredValue` holds the stored text; cleared by reset | server/src/db/settings.ts:115-143 | Proved | settings.test.ts "shows a stored value that no longer fits its rules beside the default it reads as" (logic only: nothing shows it yet, see F3) | |
| Shipped setting keys never change | Key and kind list fixed | server/src/db/settings.ts:17-42 | Proved | settings.test.ts "keeps every shipped setting key and its kind" | |
| A person sees and changes a setting | Settings screen: value, default, explanation, reset, applied without a restart (standing rule 4) | server/src/app.ts:38-76 | Gap | No route calls `listSettings`, `setSetting` or `resetSetting`; only settings.test.ts does. F3 | #51 |
| Each setting changes what GGTV does | Changing the played threshold, guide horizon or retention has its effect | server/src/db/settings.ts:17-42 | Gap | No product code reads any of the three keys (grep of server/src: only settings.ts and its test); nothing prunes `activity_log`. Exposed as they are, a person's change would do nothing. F4 | #175 |

### Secrets at rest (secrets.ts)

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Save the Jellyfin API key encrypted | `v1:` value, never plain text, not in `settings`; reads back | server/src/db/secrets.ts:106-112,166-180 | Proved | secrets.test.ts "stores the key encrypted, never in plain text, and reads it back" (also key file 32 bytes, mode 0600 on Linux) | |
| The key reads back after a restart; a new save replaces it | Same key file, one row, trimmed value | server/src/db/secrets.ts:88-92,166-180 | Proved | secrets.test.ts "reads the same key file after a restart, and a new save replaces the old value" | |
| A value from another install | Asks for the key again | server/src/db/secrets.ts:160-161 | Proved | secrets.test.ts "gives each install its own key, so a value copied from another install asks for the key again" | |
| Key file missing or damaged | `reenter` with KEY_MISSING or KEY_DAMAGED; a read never creates the file; a save replaces it | server/src/db/secrets.ts:150-156,87-101 | Proved | secrets.test.ts "asks for the key again when the key file is missing or damaged, and never makes a new one on a read" | |
| A changed or malformed stored value | `reenter`, never throws; a value only decrypts under its own name | server/src/db/secrets.ts:114-131 | Proved | secrets.test.ts "asks for the key again when the stored value was changed, and never throws" | |
| Key file can't be read | `unreadable` with the path and the /data hint; a save is refused and the row kept | server/src/db/secrets.ts:21-23,157-158,92-94 | Proved | secrets.test.ts "says what to fix when the key file cannot be read, and refuses to save" | |
| An empty key, and clearing the key | Empty refused with no key file made; clear removes the row and keeps the key file | server/src/db/secrets.ts:167-170,183-185 | Proved | secrets.test.ts "refuses an empty key without making a key file, and clears a saved key" | |
| A key a header can't carry | Refused with a sentence when saved; nothing stored, no key file made, an earlier key kept | server/src/db/secrets.ts:171-174 | Proved | secrets.test.ts "refuses a key a header can't carry, and stores nothing" ('"abc"' and 'café-key', with and without a saved key) | #179 |
| A key saved before that check existed | Still reads back | server/src/db/secrets.ts:145-163 | Proved | secrets.test.ts "refuses a key a header can't carry, and stores nothing" stores '"abc"' as an earlier release would have and reads it | #179 |
| Write the key file in one step | Temp file, fsync, rename; a crash's leftover temp replaced; 0600 | server/src/db/secrets.ts:48-65 | Proved | secrets.test.ts "replaces a damaged key file in one step, over a temporary file left by a crash" | |
| A key file write that can't finish | Temp removed, what was there kept | server/src/db/secrets.ts:59-62 | Proved | secrets.test.ts "removes its temporary file and keeps what was there when a write cannot finish" | |
| The key file survives a power cut | Folder entry flushed after the rename | server/src/db/secrets.ts:64,69-83 | Not checked | Needs a device and a power cut; the code fsyncs the file and the folder (skipped on Windows) | |
| A person enters, checks or clears the Jellyfin API key | Setup wizard and settings, through the REST API, the key never sent back (design.md:111,160,212) | server/src/index.ts:8-23, server/src/app.ts:38-76 | Gap | `config.keyPath` (config.ts:31) is never passed on by index.ts:23, and nothing but secrets.test.ts calls the three functions. F2 | #52 |
| The Jellyfin server address is stored | A registered setting with its default, explanation and reset, checked as a URL (design.md:160 "Jellyfin URL and API key (encrypted)") | server/src/db/settings.ts:17-42 | Gap | SETTINGS holds only the three numeric settings; there is nowhere to keep the address the key belongs to. F2 | #52 |

### Release compose file (compose.ts, write-compose.ts)

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Pin the image to the release | `ghcr.io/flameingskull/ggtv:<version>`, never `latest` | server/src/release/compose.ts:5,20 | Proved | compose.test.ts "pins the image to the release version" | |
| Port and data folder | `8410:8410`, `./ggtv-data:/data` | server/src/release/compose.ts:21-24 | Proved | compose.test.ts "publishes port 8410 and keeps the data in ./ggtv-data" | |
| Network and restart | External `jellyfin` network, `restart: unless-stopped` | server/src/release/compose.ts:25-26,34-36 | Proved | compose.test.ts "joins the external jellyfin network and restarts unless stopped" | |
| Bound the host's log | Three 10 MB json-file logs | server/src/release/compose.ts:27-32 | Proved | compose.test.ts "keeps at most three 10 MB log files" | |
| Refuse a non-release version | Error for `''`, `latest`, `0.1`, `v0.1.12`, trailing space, `0.0.0-dev` | server/src/release/compose.ts:7,10-12 | Proved | compose.test.ts `it.each` and "refuses a version that is not a release version, and writes nothing" | |
| Compose accepts the file | `docker compose config --quiet` passes | server/src/release/compose.ts:9-39 | Proved | ci-build.sh:54-61 writes and checks it in both modes on every build | |
| The command line | Exit 0 written, 1 bad version, 2 missing argument; nothing written on refusal | server/src/release/compose.ts:56-72, write-compose.ts:6 | Proved | compose.test.ts writeCompose tests; ci-build.sh:55,58 runs the built script | |
| Matches the design's Deployment section | Same service, volume, port, network and restart; adds the version pin and log limit | server/src/release/compose.ts:13-38 | Read OK | design.md:220-234. A person whose Jellyfin network has another name edits both `jellyfin` lines as the comment at compose.ts:16 says; Compose stops with "network jellyfin declared as external, but could not be found" otherwise | |
| The compose file beside a real Jellyfin | `docker compose up -d` starts GGTV on the person's host and it reaches Jellyfin | server/src/release/compose.ts:13-38 | Not checked | Needs a real host: the external network, bind-mount ownership and the GHCR login. A live install from the release's file settles it | |

### Tooling checks (format.test.ts, node-version.test.ts)

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Formatter settings | 120 columns, single quotes, trailing commas | server/src/tooling/format.test.ts:26-29 | Proved | format.test.ts "reads the root .prettierrc ..." | |
| CI rejects badly formatted code | 3-space indent and double quotes fail | server/src/tooling/format.test.ts:31-43 | Proved | format.test.ts three tests; ci-build.sh:46 runs `format:check` on every build | |
| CI tests on the Node version the image ships | `.nvmrc` exact and equal to every Dockerfile `FROM node:` | server/src/tooling/node-version.test.ts:22-33 | Proved | node-version.test.ts; pr.yml and build.yml use `node-version-file: .nvmrc` | |
| Drift is named either way; a floating tag can't slip through | Mismatch lines both ways; floating tags skipped but the 2-stage count catches them | server/src/tooling/node-version.test.ts:27-40 | Proved | node-version.test.ts "reports a drifted stage either way, and skips a floating tag" and "names an exact Node version in both stages" | |
| CI refuses a source file no function ledger lists as read | A missing or non-`Yes` files-read row fails both workflows | .github/scripts/audit_coverage.py:86-99,131-133, .github/workflows/build.yml:69, .github/workflows/pr.yml:25 | Read OK | Both run `--findings --ledgers`; a missing row is a problem and exit 1, which `PIPESTATUS` keeps through `tee`. Run on the gate's snapshot: 68 source files, 0 problems. No test drives the failing side | #178 |
| A source file added after a build's gate gets its row | Someone is named to add it, and the build's own check is the one CI runs | .claude/skills/build-core/SKILL.md:378, .claude/skills/build-audit/SKILL.md:128-133 | Gap | build-core step 6 still names `--findings` alone, and once the auditors have ended nobody is told to add a row for a file a fix order or CI fix adds. Gate 0.1.12 F2 | #178 (instructions corrected in the same build) |
| A failed coverage check names the file | The error summary says which file and why | .github/scripts/audit_coverage.py:141, .github/workflows/build.yml:194, .claude/scripts/watch-ci.ps1 | Gap | Both filters keep only `audit coverage: .*problem`, so the lines naming each file are dropped and only the total shows; the full log has them. Gate 0.1.12 F3 | #184 |

### Container behaviour reached through this area's start path

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Runs as an unprivileged user | uid 1000, not root | docker-entrypoint.sh:6-15 | Proved | smoke-image.sh:46-49 | |
| A /data GGTV can't take over | Stops with an error line saying what to do | docker-entrypoint.sh:7-11 | Proved | smoke-image.sh:53-61 (root-owned, read-only mount) | |
| WAL on a network share bind-mounted at /data | Opens, or stops with a hint | server/src/db/open.ts:18 | Not checked | WAL needs shared memory that some network file systems lack; a failure there may come back as `SQLITE_PROTOCOL` or `SQLITE_IOERR` (only the latter has a hint). Needs a device with an NFS or SMB mount | |
