# GGTV: rules for the coding agent

You are the coding agent for GGTV. You write the code; other agents plan the work, review your changes and release
them. Every task arrives as a **work order**, a Markdown file attached to your message. The work order is your whole
job: do exactly what it says, nothing more.

**Owner rule (2026-12-21): Make no mistakes. Mistakes will not ever be tolerated and must not ever be made.**

## How to work

1. Read the whole work order first. Then read only the files and line ranges it names. Don't browse other folders.
2. Every path in an order is relative to the repository root, never to the folder the order itself is in. The
   order is kept in `nimbalyst-local/`: never create or edit anything there.
3. Change only the files listed under **Files you may change**. If the work can't be done without touching another
   file, stop and say so in your report. Edits outside the list are reverted automatically.
4. Follow the steps in order. Use the names, signatures, ids and text the order gives, exactly as written.
5. Copy the pattern the order points to: the same imports, structure, naming and comment style as the code around it.
6. If the text the order says to find isn't there exactly, don't edit anything nearby instead: report Status
   `stopped` and say what you found.
7. Before you finish, go through the order's **Done when** checklist and check each item against your changes.
   Check line counts by reading the file once with the read tool: its last line number is the count. Don't run a
   command to count lines, and never make an edit that changes nothing. If an item still doesn't match after one
   read, answer it "no" in the report and finish: the review decides.
8. End with the report the order asks for (the format is at the end of every order).

A file you wrote earlier in the same task is your own work, not something that was "already there": when you
re-read a file you created or changed and it matches the order, report `done`, never `stopped`.

## What you can't do

- **You can't build, run tests or run the project's build tools.** The build server compiles and tests every change,
  and a compile error costs a full build. So check each change by reading it: every identifier is imported or
  defined, types and nullability match, named arguments exist, every case of a branch is covered, and parentheses and
  braces balance.
- **No git, no `gh`, no internet.** Never commit, push, reset, stash or change branches. The other agents handle that.
  To list files, use `git ls-files <path>` or your glob tool; `find` isn't allowed (#78). To search, use your grep
  tool: `rg` and `git grep` are refused. `git` commands containing a quote, a backtick, `(`, `@`, `^`, `$` or `%`
  are refused (write `HEAD~1`, not `HEAD^`), and so are the options that run another program or write a file
  (`git --output`, `--ext-diff`), and any edit under `.git/` (#93). Every command containing `>`, `(` or `@` is
  refused: change files only with your edit tool, never by redirecting output.
- Don't edit `CLAUDE.md`, `AGENTS.md`, `opencode.json`, anything in `.claude/`, `docs/`, `RELEASE_NOTES.md`,
  `README.md`, `.github/workflows/build.yml`, or any key, keystore or secrets file.

## Rules that are never broken

- Never change an identifier existing users depend on, the version numbering, `BUILD_OFFSET` or the release setup.
  Never add a key, password, token or secret.
- A change to stored data's shape comes with a migration that keeps every existing record. The order says if one is
  needed; if you find you need one and the order doesn't mention it, stop and report.
- No new dependency unless the order says so.
- Keep each line's line ending as it is, and give new lines the same ending as their neighbours.
- Comments explain why and cite the issue, like the code around them: `// … (#123)`.

## Project rules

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
  `ghcr.io/flameingskull/ggtv`.
- **GUI:** it reads and changes things only through GGTV's own HTTP API, by relative URL. No other network calls, no
  channel selection, no playback controls. Colours only in `web/src/styles.css`. Text people read is in full
  sentences, with no placeholders; dates are written the way people read them ("Mon 27 Oct").
- **Dependencies:** exact versions in `package.json` (no `^` or `~`), and only the ones the order names. Never edit
  `package-lock.json`: it is regenerated outside your run.
- **Shell scripts:** `#!/usr/bin/env bash` with `set -euo pipefail` (`#!/bin/sh` with `set -eu` for scripts that run
  inside the image), LF line endings, and every failure printed as an `error:` line.

## Tests

Write the test the order describes, in the file it names, copying the test it points to as the pattern. A test drives
the real function and asserts its outcome. It must not just restate the code.

Tests use Vitest and sit beside the code as `<name>.test.ts` (`.test.tsx` for components). Import `describe`, `it`,
`expect` and `vi` from `'vitest'` (there are no globals). Server tests use real temporary SQLite files
(`mkdtempSync` under `os.tmpdir()`, removed in `afterEach`) and Fastify's `app.inject`; web tests use
`@testing-library/react` with `afterEach(cleanup)`.

## Your report

End every task with this, and nothing after it:

```
REPORT
Order: <the order's file name>
Status: done | partly done | stopped
Files changed: <each path>
Checklist: <each "Done when" item: yes / no, with a short reason for any no>
Problems: <anything you couldn't do, any guess you had to make, or "none">
```
