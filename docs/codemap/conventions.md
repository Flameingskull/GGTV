# Conventions

The patterns every change follows. Agents read the part they need; auditors read it in full. Filled in by the build
that sets up the stack, and kept current by every build that adds or changes a pattern.

## Workflow conventions (in force now)

- Paths in docs, ledgers, orders and issues are repository-relative, with forward slashes.
- Comments explain why and cite the issue: `// … (#123)`.
- Stack-specific mechanical checks go in `.claude/project.json` (`protected`, `forbidden`) or, when they need real
  parsing, in `.claude/scripts/diff-check.py`.
- CI builds and tests through `.github/scripts/ci-build.sh`, the one place CI knows the stack.

## Stack conventions

The stack (#11): TypeScript, strict, in npm workspaces. `server/` is Node 22 with Fastify and SQLite
(better-sqlite3); `web/` is React 19 built by Vite. CI runs tsc, ESLint, Vitest and the Docker image build, so every
type and import must be right as written.

- **Server imports** (`server/src`): ES modules. A relative import names the compiled file and ends in `.js`, even
  though the file is `.ts`: `import { openDatabase } from './db/open.js'`. Node built-ins use the `node:` prefix
  (`node:fs`). An import used only as a type is `import type`.
- **Web imports** (`web/src`): relative imports have no extension: `import { App } from './App'`.
- **Types:** no `any`, no `@ts-ignore` or `@ts-expect-error`, no `!` non-null assertions. Narrow `unknown` with
  checks. Exported functions have their parameter and return types written out.
- **Database:** a schema change is a new entry at the end of `MIGRATIONS` in `server/src/db/migrations.ts`, with the
  next version and SQL that keeps every existing row. Never edit, reorder or remove a shipped migration, and never
  put `BEGIN` or `COMMIT` in a migration (the runner wraps each in a transaction).
- **Never change:** port `8410`, the `/data` volume, the file name `ggtv.db`, the image name
  `ghcr.io/flameingskull/ggtv`, the key file name `ggtv.key`, a stored secret's row name (`jellyfin_api_key`) and its
  format prefix `v1:` (#17).
- **GUI:** it reads and changes things only through GGTV's own HTTP API, by relative URL. No other network calls, no
  channel selection, no playback controls. Colours only in `web/src/styles.css`. Text people read is in full
  sentences, with no placeholders; dates are written the way people read them ("Mon 27 Oct").
- **Dependencies:** exact versions in `package.json` (no `^` or `~`), and only the ones the order names. Never edit
  `package-lock.json`: it is regenerated outside your run.
- **Shell scripts:** `#!/usr/bin/env bash` with `set -euo pipefail` (`#!/bin/sh` with `set -eu` for scripts that run
  inside the image), LF line endings, and every failure printed as an `error:` line.

- **Toolchain:** Node 22, npm 10 (use `npx -y npm@10` on a PC with a newer npm), TypeScript 5.9 strict, ESLint 9 flat
  config, Vitest 3 (node for server, jsdom for web), Vite 7.
- **Tests:** `npm test` runs both workspaces; server tests use temp SQLite files and `app.inject`; web tests use
  Testing Library with `afterEach(cleanup)` and inject fakes through props (`loadHealth`) instead of mocking `fetch`.
- **CI:** `ci-build.sh check` = npm ci, typecheck, lint, test, build, docker build, smoke test; `release` adds the
  compose file and `docker compose config`.
