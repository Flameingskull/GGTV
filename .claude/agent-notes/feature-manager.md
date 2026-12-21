# feature-manager notes

What earlier runs learned that isn't obvious from the code or the code map (`docs/CODEMAP.md`, `docs/codemap/`). One
line each, dated; delete lines that stop being true, and keep the file under about 150 lines. Lessons about writing
work orders go in `coder-orders.md`. No personal data, secrets or tracker item keys.

## Build and release

- A release's number is run number + `BUILD_OFFSET` and jumps when a run is used up: read the actual name from
  `gh release list` after the build rather than assuming latest + 1. The README refresh is checked against the version
  the release gets.
- Release runs share one concurrency group and skip a commit that already has a `build-*` tag. A push that changes
  only docs and workflow files starts no release run (`build.yml`'s `paths-ignore`).
- `gh issue view --json` takes `state`, not `status`. Write issue bodies to a file and pass `--body-file`.

## Stack and orders (from 0.1.1)

- 2026-11-27: before writing orders for new code, assemble the orders' exact text in a scratch folder outside the repo
  and run install, typecheck, lint and tests there. Nothing in the repo changes, and each mistake it catches saves a
  correction order or a CI cycle.
- 2026-11-27: this PC's npm is newer than CI's and skips install scripts; use `npx -y npm@10` for installs and
  lockfiles so better-sqlite3 builds and the lockfile matches CI.
- 2026-11-27: the registry's latest majors (TypeScript 7, ESLint 10, Vite 8, Vitest 5) are past what typescript-eslint
  8.x supports; pin the last majors together and let Dependabot's groups move them.
- 2026-11-27: the harness's `.patch` files are CRLF and new files carry no `new file mode` header, so `git apply`
  rejects them. Review by rebuilding the tree from the base commit with a small applier and diffing it against the
  orders' simulated text: a whole queue in one pass, and it finds dropped lines a read of the patch misses.
- 2026-11-27: work for a file the coder is denied (`build.yml`) goes in the design as exact find-and-insert hunks for
  the main session; name the step ids so the ci-logs result can include them.
- 2026-11-27: a Node CLI entry is best a one-line call of an exported function (args in, exit code out, an io object
  for tests), so tests can import it without running it.
- 2026-11-27: Docker Hub's tag API (`hub.docker.com/v2/repositories/library/node/tags`) gives the newest exact tag and
  its digest; compare the digest with the moving tag's to show a pin changes nothing.
- 2026-11-27: a repo-wide formatting order (#79) runs last in a build, after every other order, or the coder's new code
  fails `format:check`.
- 2026-12-14 (0.1.2 gate): in a review, `tsc --noEmit -p server/tsconfig.json`, ESLint on the touched folder and
  `vitest run src/<folder>` are read-only on the working tree; run them to turn "looks wrong" into the exact error.
- 2026-12-14: CI runs `npm run format:check` (since #79), so whitespace slips fail CI unless the main session's
  `npm run format` runs first. Diff against scratch with CR and final-newline differences taken out, and keep scratch
  output for every fix round: it found a round's faults in one pass.
- 2026-12-16: in Git Bash `grep -c $'\r'` reports 0 on CRLF files; use `od -c`. types.ts is CRLF only through
  core.autocrlf.
- 2026-12-19: after a hold the working tree can come back CRLF where earlier orders said LF; check
  `git ls-files --eol <file>` before writing a line-ending rule into an order.
- 2026-12-16: `paths-ignore` in `build.yml` doesn't cover `.nvmrc`, `package.json` or `eslint.config.js`, so edits to
  those start a release run even when no product code changed; check before promising "no release".
- 2026-12-16: size #15-like items as "partly owner-only": the client matrix is the part no agent can prove.
- 2026-12-17: CI's Node version lives in `.nvmrc` (#94); `build.yml` and `pr.yml` read it with `node-version-file`. A
  Node base-image bump edits `Dockerfile` (both FROM lines) and `.nvmrc` together.
- 2026-12-17: size a split issue (#100) as two line items, the main session's verification part and the coder part,
  so the window plan counts Claude time and coder time apart.
- 2026-12-17: the coder can't write an inline-snapshot test (no compiler). The designer generates the snapshot in a
  scratch run and puts its text in the order. Key a migration-list snapshot per shipped version, or every later
  migration breaks it.
- 0.1.6 (2026-12-19): a coder REPORT can answer "yes" to a false line-count check. Count lines and look for
  `\ No newline at end of file` in the patch before accepting.
- 0.1.8 (2026-12-20): a scratch copy of `server/src/db` under the build folder with its own `tsconfig.json` (extends
  the server one) runs tsc, `eslint --no-ignore`, `prettier --check --ignore-path ""` and `vitest run --root <scratch>`;
  a small simulator applying each order's find/replace in run order proves the chain before queueing.
- 0.1.8: on CRLF working-tree files a runner `<order>.patch` can look like a whole-file rewrite; judge it with
  `git diff` against the index. A STOPPED order with no REPORT can still be complete (3 in 0.1.8): judge the patch.
- 0.1.8 gate: a fix that rewrites a user-facing string makes the design's release-note line stale; the Fix job's order
  should carry the replacement release-note line too, so the notes step doesn't quote the old text.
- 0.1.10: `diff-check.py` flags any added or removed line in `server/src/*` matching `/data\b` or `ggtv\.db`, messages
  and comments included; word new operator text as "beside the database", and derive test paths from `DEFAULT_DB_PATH`.
- 0.1.10: when the design kept scratch files from a simulated run, start the review with a byte diff of each touched
  file against `scratch/src/`, then tsc, eslint, prettier --check and vitest on just those files; a clean match plus
  green tools settles every order at once, and the patches only need reading for scope and protected lines.
- 0.1.10: `loadOrCreateKey` replaces a damaged key file with a new key. Safe while `jellyfin_api_key` is the only
  secret; the first design that adds a second secret must decide whether a save may still replace the key file.
