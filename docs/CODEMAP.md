# GGTV code map

Read this first: how data flows, and where things usually go. Then open **only the part you need** below, and `grep`
for the exact code. Don't read whole folders, and don't read every part.

| Part | Holds |
| --- | --- |
| `docs/codemap/conventions.md` | The patterns to follow: vocabulary, structure, state, look, text, the toolchain, CI checks, and every kind of test and its harness |
| `docs/codemap/platform.md` | `server/`: entry point, config, the HTTP app, the database and migrations, the release compose file; the image and CI |
| `docs/codemap/gui.md` | `web/`: the React GUI the server serves |
| `docs/codemap/<part>.md` | One per major part of the source, added with it (the Jellyfin client and the spike come next) |

**Keep it current:** any build that adds, moves or renames a file, or changes a pattern, updates the matching part in
the same commit, and this index if data flow or "where things go" changed.

Last updated: 0.1.1 (#11, #12).

## How data flows

- **Start:** `server/src/index.ts` reads `loadConfig()` (`config.ts`), opens `/data/ggtv.db` with `openDatabase`
  (`db/open.ts`: creates the folder, WAL, `runMigrations` over `MIGRATIONS`, records `created_with_version`), builds
  the Fastify app (`app.ts` `buildApp`) and listens on 8410. SIGTERM closes the server, then the database.
- **Requests:** `GET /healthz` answers `{status, version, database}` (200, or 503 if SQLite fails); any other GET is
  a file from `web/dist` (`@fastify/static`), or 404.
- **GUI:** `web/src/main.tsx` renders `App`, which calls `fetchHealth` (`health.ts`) on `/healthz` and shows the
  result; **Check again** repeats it.
- **Release:** `ci-build.sh` builds and smoke-tests the image (`smoke-image.sh`); in release mode
  `server/dist/release/write-compose.js` writes `dist/docker-compose.yml`; `build.yml` pushes the image to GHCR.

## Where things usually go

- A server module: its own folder under `server/src/` (`jellyfin/` for the Jellyfin client #13, `spike/` for the
  feasibility spike #14), tests beside it, wired in `buildApp` (routes) or `index.ts` (start-up).
- A schema change: a new entry at the end of `MIGRATIONS` in `server/src/db/migrations.ts`.
- A stored secret (the Jellyfin API key, any later one): through `server/src/db/secrets.ts`, never the settings table.
- A screen: a component in `web/src/`, reading only GGTV's own API by relative URL; colours in `styles.css`.
- Start-up configuration: `server/src/config.ts` (environment, for tests and the image only; user settings come
  with #51).
- CI steps: `.github/scripts/ci-build.sh`; the image check: `.github/scripts/smoke-image.sh`.
- What the feasibility run found about Jellyfin (endpoints, rule fields, streams, sessions, each design risk):
  `docs/FINDINGS.md` (#15). Read it before designing anything that calls Jellyfin.
