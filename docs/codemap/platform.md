# Platform: the server, the database, the image and CI

Added in 0.1.1 (#11, #12). One line per file: what it holds.

**Identifiers never to change (standing rule 1):** port 8410, the `/data` volume, `/data/ggtv.db`, the image
`ghcr.io/flameingskull/ggtv`, every shipped migration in `server/src/db/migrations.ts`, the key file `ggtv.key`, and a
stored secret's name and `v1:` prefix in `server/src/db/secrets.ts`.

## Server (`server/`)

| File | Holds |
| --- | --- |
| `server/package.json` | The `@ggtv/server` workspace: Fastify, `@fastify/static`, better-sqlite3; scripts `build`, `typecheck`, `test`, `start` |
| `server/tsconfig.json`, `server/tsconfig.build.json` | Strict NodeNext settings for type-checking (with tests) and for the build into `server/dist` (without) |
| `server/vitest.config.ts` | Vitest in the node environment |
| `server/src/index.ts` | Start-up: config, database, app, listen on 8410; SIGTERM closes the server, then the database |
| `server/src/config.ts` | `PORT`, `DEFAULT_DB_PATH`, `HOST`, `KEY_FILE_NAME` (`ggtv.key`) and `loadConfig(env)`: `GGTV_DB_PATH` (tests only), `GGTV_VERSION`, the `web/dist` folder, `keyPath` (the key file beside the database) |
| `server/src/app.ts` | `buildApp`: `GET /healthz` (`{status, version, database}`, 503 when SQLite fails, with one warn line giving SQLite's code and message, #162) and the built GUI as static files |
| `server/src/db/errors.ts` | `databaseErrorLines(path, error)`, `MOUNT_HINT`, `BUSY_HINT`, `DAMAGED_HINT`, `REPORT_HINT`: the lines `index.ts` prints when the database won't open. Every set ends with a next step: the /data hint for file-system codes (#142), the busy hint for SQLITE_BUSY/LOCKED, the damaged hint for SQLITE_CORRUPT/NOTADB (#148), nothing more for a `SchemaRefusal`, the report hint otherwise (#147) |
| `server/src/db/migrate.ts` | `runMigrations(db, migrations)`: forward-only, one transaction each, recorded in `schema_migrations`; refuses a database newer than the code, and a shipped migration missing, renamed or added below the database's version (#76), those three with one shared operator message `MISMATCH` (#145) |
| `server/src/db/migrations.ts` | `MIGRATIONS`: the ordered list. 1 `app_info`, 2 `channels`, 3 `channel_working_state`, 4 `activity_metadata_settings`, 5 `secrets` (#17) |
| `server/src/db/secrets.ts` | Stored secrets, AES-256-GCM in the `secrets` table as `v1:` strings, locked by the key file beside the database (#17): `readKeyFile`, `loadOrCreateKey`, `encryptSecret`, `decryptSecret`, `getJellyfinApiKey` / `setJellyfinApiKey` / `clearJellyfinApiKey`, the operator messages `KEY_MISSING`, `KEY_DAMAGED` and `keyFileProblem`. Saving refuses a key a header can't carry (#179). Nothing calls it yet (#52 wires it) |
| `server/src/db/open.ts` | `openDatabase(path, version)`: creates the folder, WAL mode, runs the migrations, records `created_with_version` |
| `server/src/release/compose.ts` | `IMAGE` and `composeFile(version)`: the release's `docker-compose.yml` (#12) |
| `server/src/release/write-compose.ts` | CLI used by `ci-build.sh release` to write `dist/docker-compose.yml` |
| `*.test.ts` beside each | Vitest tests: temp SQLite files, `app.inject` |

## Root build files

| File | Holds |
| --- | --- |
| `package.json` | npm workspaces `server`, `web`; root scripts `build`, `typecheck`, `lint`, `test`; exact versions |
| `package-lock.json` | Generated with npm 10 by the main session, never by the coder |
| `tsconfig.base.json` | Shared strict compiler options |
| `eslint.config.js` | ESLint 9 flat config with typescript-eslint |
| `.gitattributes` | LF line endings for scripts and sources |

## Image (`Dockerfile`, `.dockerignore`, `docker-entrypoint.sh`)

- `Dockerfile`: two stages on `node:22.23.5-bookworm-slim` (pinned, #75; Dependabot's docker entry proposes newer
  Node 22 releases): build (npm ci, build both workspaces), then runtime with
  production dependencies, `VOLUME /data`, `EXPOSE 8410`, a `HEALTHCHECK` on `/healthz`.
- `docker-entrypoint.sh`: started as root, hands `/data` to the `node` user (uid 1000), then drops root with
  `setpriv`; GGTV itself never runs as root.
- `.dockerignore`: keeps `node_modules`, `dist`, git and local files out of the build context.

## CI (`.github/`)

- `.github/scripts/ci-build.sh`: `check` = npm ci, typecheck, lint, test, build, docker build, smoke test; `release`
  adds the compose file and `docker compose config`. Every failure is an `error:` line.
- `.github/scripts/smoke-image.sh`: runs the image with a temp folder at `/data` and checks `/healthz`, the GUI, the
  database file and that it doesn't run as root.
- `.nvmrc` (repo root): the Node version CI installs, kept equal to the Dockerfile's pinned
  `node:<version>-bookworm-slim` (#94). A Node bump edits both FROM lines and `.nvmrc` together.
- `.github/workflows/pr.yml`: the check build, Node from `.nvmrc` (`node-version-file`). `build.yml`: the release, the
  same Node, and the GHCR push (#12).
- `.github/dependabot.yml`: npm and docker ecosystems, grouped toolchain updates.
