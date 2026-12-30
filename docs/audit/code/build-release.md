# Code audit: build-release

> No full audit yet: rows from build gates only.
> Build gate 0.1.1: 24 functions checked.
> Build gate 0.1.2: 14 functions checked (snapshot 5da0142; package-lock.json read in its patch only).
> Build gate 0.1.3: 8 functions checked (snapshot 8246395; opencode.json read in full).
> Build gate 0.1.4: 8 functions checked (snapshot a9aa597; .nvmrc, dependabot.yml, build.yml, pr.yml read in full).
> Build gate 0.1.5: 6 functions checked (snapshot 43bd345; dependabot.yml, eslint.config.js, package.json, Dockerfile read in
> full; package-lock.json in its patch, checked by script).
> Build gate 0.1.12: 6 functions checked (snapshot ecca6aedbc; build.yml, pr.yml and audit_coverage.py read in full).
> Audited 2026-11-27 against 0.1.1 (build gate). Files read in full: 22 of 23 changed (package-lock.json checked by
> script, not read line by line).
> Results: 4 Verified, 25 Read OK, 4 Defect, 5 Risk, 5 Improve, 4 Not checked.

## Files

| File | Read in full |
| --- | --- |
| .dockerignore | Yes |
| .gitattributes | Yes |
| .prettierignore | Yes |
| .prettierrc | Yes |
| .github/dependabot.yml | Yes |
| .github/scripts/ci-build.sh | Yes |
| .github/scripts/smoke-image.sh | Yes |
| .github/workflows/build.yml | Yes |
| .github/workflows/pr.yml | Yes |
| .gitignore | Yes |
| .nvmrc | Yes |
| docker-entrypoint.sh | Yes |
| Dockerfile | Yes |
| eslint.config.js | Yes |
| opencode.json | Yes |
| package-lock.json | No (build gate: checked by script for registry, pinned versions, install scripts and licences) |
| package.json | Yes |
| server/package.json | Yes |
| server/tsconfig.build.json | Yes |
| server/tsconfig.json | Yes |
| server/vitest.config.ts | Yes |
| tsconfig.base.json | Yes |
| web/index.html | Yes |
| web/package.json | Yes |
| web/tsconfig.json | Yes |
| web/vite.config.ts | Yes |

## Checks

| Function, class or concern | Check | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| ci-build.sh modes, `step` and fail-on-error | Build, failure | .github/scripts/ci-build.sh:13-49 | Read OK | `set -euo pipefail`, unknown mode exits 2, release without VERSION exits 1, each step prints `error: ci-build: <step> failed` and exits 1 | |
| Compose file and Compose check only in release mode | Build gates | .github/scripts/ci-build.sh:51-55 | Risk | Never run on the check PR, so a break first shows on main; gate 0.1.1 F4 | #12 (fix round in 0.1.1's gate) |
| Dockerfile multi-stage, non-root process, EXPOSE 8410, VOLUME /data, HEALTHCHECK, no media/GPU/ffmpeg | Build, protected identifiers | Dockerfile:5-42 | Verified | smoke-image.sh checks /healthz, the GUI, /data/ggtv.db, PID 1 uid not 0 and a HEALTHCHECK | |
| Version build-arg reaching /healthz in the image | Build | Dockerfile:21,27, .github/scripts/smoke-image.sh | Improve | Chain ARG -> ENV -> loadConfig not checked in the image; gate 0.1.1 F7 | #11 (fix round in 0.1.1's gate) |
| docker-entrypoint.sh hand-over to uid 1000 | Lifecycle, security | docker-entrypoint.sh:6-12 | Verified | smoke-image.sh mounts a runner-owned (uid 1001) mktemp folder, so the chown path runs and the db is created as uid 1000 | |
| docker-entrypoint.sh chown failure and reach | Failure | docker-entrypoint.sh:7-8 | Risk | Root-squash or read-only mount: restart loop with no `error:` line; wrong folder recursively re-owned; gate 0.1.1 F5 | #11 (fix round in 0.1.1's gate) |
| smoke-image.sh cleanup and checks | Tests | .github/scripts/smoke-image.sh:1-46 | Read OK | Container removed on EXIT; 30 s wait; failures print `error: smoke test:` and the container log. Data folder left on the ephemeral runner | |
| build.yml GHCR login, push, :latest after publish, packages: write | Release safety | .github/workflows/build.yml:26-30,78-89,158-164 | Read OK | GITHUB_TOKEN only; version tag pushed after build and smoke, :latest after the release is published. A failed :latest push can't be repaired by a re-run (the guard then skips the commit) | |
| Release assets not checked before publishing | Build gates | .github/workflows/build.yml:91-164 | Risk | `releaseAssets` read only by .claude/scripts/watch-ci.ps1 after the run; gate 0.1.1 F3 | #12 (fixed in build.yml in 0.1.1's gate) |
| errors.txt pattern | Build | .github/workflows/build.yml:180 | Improve | ESLint (`  12:5  error  ...`) and BuildKit (`ERROR: ...`) lines not kept; gate 0.1.1 F9 | #11 (fixed in build.yml in 0.1.1's gate) |
| status.txt result ignores package/publish failures | Build | .github/workflows/build.yml:182-186 | Read OK | Gate 0.1.2: RESULT is now `${{ job.status }}`, which GitHub evaluates when the `always()` step runs, so any earlier failed step (named or not) gives `failure` and a cancel gives `cancelled`; no step uses `continue-on-error`. Was Improve (gate 0.1.1 F13) | #77 |
| BUILD_OFFSET, signing and secrets untouched | Release safety, rule 1 | .github/workflows/build.yml:31-34 | Read OK | Patch leaves BUILD_OFFSET: 0 and the version steps unchanged; no new secret. Gate 0.1.4: only the setup-node input changed (line 45); permissions, BUILD_OFFSET, image name and guard untouched | |
| pr.yml: no push, no secrets, read-only token | Release safety | .github/workflows/pr.yml:12-27 | Read OK | `contents: read`, no login, no packages permission; check mode never pushes. Gate 0.1.4: only line 20 changed; a fork's own `.nvmrc` can pick its Node but gets no secret or write token | |
| Image platforms | Release | .github/scripts/ci-build.sh:48 | Improve | amd64 only; arm64 hosts can't pull; owner decision; gate 0.1.1 F10 | #74 |
| Dependabot npm groups and ignores | Dependencies | .github/dependabot.yml:21-40 | Read OK | Toolchain pieces grouped (typescript, vite/vitest, react, fastify, sqlite); @types/node major ignored. Gate 0.1.5: `eslint-plugin-react-hooks` joins `typescript-and-lint` (line 32), so it moves with eslint | |
| Base image tag and Dependabot Docker entry | Dependencies | Dockerfile:5,20, .github/dependabot.yml:42-52 | Read OK | Gate 0.1.2: both stages `node:22.23.5-bookworm-slim`; the Docker entry ignores `node` semver-major, so Node 22 patches and minors are proposed and 24 is not; only the FROM lines changed (port, /data, image name untouched). Was Improve (gate 0.1.1 F11). Gate 0.1.4: only two comment lines added (44-45); entry unchanged. Gate 0.1.5: line 45 now says the check fails until `.nvmrc` matches (true: node-version.test.ts); entry unchanged | #75 |
| eslint.config.js rule set | Structure, project rules | eslint.config.js:6-15 | Read OK | Gate 0.1.5: `no-non-null-assertion` is an error everywhere (the plugin is registered by tseslint's base config, no `files`); react-hooks 7.1.1 `configs.flat.recommended` holds only `plugins` and `rules` (inspected), so the `web/src/**/*.{ts,tsx}` scope holds, and line 14 turns its `exhaustive-deps: warn` into an error. Nothing fails if the rules are removed, so not Verified; `npm run lint` has no `--max-warnings`, so the plugin's two `warn` rules never fail CI. Was Improve (gate 0.1.1 F8) | #73 |
| tsconfig.base/server/web, tsconfig.build | Build | tsconfig.base.json, server/tsconfig*.json, web/tsconfig.json | Read OK | strict, NodeNext for the server (TLA in index.ts works), Bundler for web, tests excluded from the server build | |
| Root, server and web package.json | Dependencies | package.json, server/package.json, web/package.json | Read OK | Every version exact; runtime deps only fastify, @fastify/static, better-sqlite3; scripts match ci-build.sh. Gate 0.1.2: root adds `prettier` 3.10.1 (exact, dev) and `format` / `format:check` scripts. Gate 0.1.5: root adds `eslint-plugin-react-hooks` 7.1.1 (exact, dev) | |
| package-lock.json | Dependencies, licences | package-lock.json | Verified | Script check: lockfileVersion 3, every `resolved` from registry.npmjs.org, every package.json pin matches the lock, install scripts only better-sqlite3, esbuild, fsevents; licences MIT/ISC/Apache/BSD/BlueOak and permissive duals. `npm ci` in CI fails on any mismatch. Gate 0.1.2 patch: one new entry, `node_modules/prettier` 3.10.1 from registry.npmjs.org with an integrity hash, `dev: true`, MIT, no dependencies, no install script. Gate 0.1.5 patch: five new entries (eslint-plugin-react-hooks 7.1.1, hermes-parser and hermes-estree 0.25.1, zod 4.6.7, zod-validation-error 4.0.2), all from registry.npmjs.org with integrity hashes, `dev: true`, MIT, no install scripts; its `@babel/core` and `@babel/parser` ranges are met by the locked 7.29.13 and 7.29.15; the root pin matches | |
| .dockerignore | Security | .dockerignore:1-12 | Read OK | nimbalyst-local (dev server key), .env, .git, docs excluded; the Dockerfile copies named paths only | |
| .gitattributes, .gitignore | Build | .gitattributes:1-3, .gitignore:1-17 | Read OK | `git ls-files --eol` shows ci-build.sh as i/lf w/lf; node_modules, dist, *.tsbuildinfo, nimbalyst-local ignored | |
| opencode.json `find *` allow | Security (coder sandbox) | opencode.json:23-24 | Read OK | Gate 0.1.3 (snapshot 8246395): no `find` rule is left, so every `find` command falls to `"*": "deny"`; the quoting bypass of gate 0.1.2 F3 no longer applies | #78 |
| opencode.json #93 denies, plain forms | Security (coder sandbox) | opencode.json:20-21, :48-68 | Read OK | Gate 0.1.3: the coder's shell is pwsh 7 and rules match the whole command text, later longer rule winning (OpenCode 1.19.5 log). The 2026-12-16 probe lines show `rg --pre cat x .`, `git log -1 --output`, `git grep -O foo`, `rg -n -z ...` and the `.git\description` edit refused (slashes normalised), and `git log -3 --oneline`, `git show HEAD --stat`, `git diff --stat`, `git status` allowed. A log, not a CI test. Was Risk (gate 0.1.2 F5) | #93 |
| `git grep -O` deny vs bundled short flags | Security (coder sandbox) | opencode.json:29, :57 | Defect | `git grep -nOsh foo -- evil.sh` has no `-O` text, matches `git grep*`, and git runs `sh` on the matching files; gate 0.1.3 F1 | #93 |
| Output redirection on allowed commands | Security (coder sandbox) | opencode.json:25-37, :5-21 | Defect | The whole text incl. `>` is matched only against bash rules (log: `git show HEAD:<path> > temp_test.kt` allowed by `git show*`), so `cat evil.txt > .git/config` or `> opencode.json` passes every edit deny; already there; gate 0.1.3 F2 | #134 |
| PowerShell subexpression in git and rg arguments | Security (coder sandbox) | opencode.json:25-32, :48-68 | Defect | `git log -1 (cat args.txt)` with `--output=opencode.json` in args.txt: no denied text, `(` and `@` not denied; gate 0.1.3 F3 | #93 |
| `rg -z` deny vs bundled short flags | Security (coder sandbox) | opencode.json:32, :67-68 | Defect | `rg -nz Fastify server/src/app.ts` matches only `rg *`; low harm (decompressors resolved from PATH); gate 0.1.3 F4 | #93 |
| PowerShell subexpression inside ls, cat, head, tail, wc, grep | Security (coder sandbox) | opencode.json:31-37 | Risk | `ls (Remove-Item ...)` runs the inner command; unknown whether OpenCode evaluates the inner command at all; probe `ls (New-Item probe-inner.txt)` settles it; already there; gate 0.1.3 F5 | #134 |
| Edit denies vs case-insensitive paths | Security (coder sandbox) | opencode.json:5-21 | Risk | Patterns name exact case; NTFS opens `.GIT\config` as `.git\config`; no mixed-case path ever probed; already there; gate 0.1.3 F6 | #134 |
| ci-build.sh "format check" step | Build gates | .github/scripts/ci-build.sh:46 | Read OK | Runs `npm run format:check` in both modes after lint and before tests, so pr.yml and build.yml both run it and a failure prints `error: ci-build: format check failed`. The repository fails it today on 31 files (known; a formatter pass is planned before the check branch) | #79 |
| Node version CI tests on | Build repeatability | .nvmrc:1, .github/workflows/build.yml:43-46, .github/workflows/pr.yml:18-21 | Read OK | Gate 0.1.4: both workflows use `node-version-file: .nvmrc`; `.nvmrc` is `22.23.5` (7 bytes, no newline, which setup-node's first-line `v?<version>` match accepts), equal to both `FROM node:22.23.5-bookworm-slim` lines. Was Improve (gate 0.1.2 F6). Keeping them equal: next two rows | #94 |
| `.nvmrc` equals the Dockerfile's Node version | Build repeatability, build gates | .nvmrc:1, Dockerfile:5,20, server/src/tooling/node-version.test.ts:1-43 | Verified | No test or step compares them; a Dependabot node bump touches only the FROM lines, its check passes on the old `.nvmrc` Node, and after the merge CI tests on a version the image doesn't ship; gate 0.1.4 F1. Gate 0.1.5: now Verified by server/src/tooling/node-version.test.ts ("every Dockerfile Node version matches .nvmrc", which names both versions); pr.yml and build.yml install from `.nvmrc`, so a Dependabot FROM bump fails its check run until `.nvmrc` is set. Was Risk | #137 |
| `.nvmrc` in an audit area | Structure (audit coverage) | docs/audit/code-areas.txt:26-27 | Read OK | Gate 0.1.4 F2: `[build-release]` didn't list `.nvmrc`; the main session added it after `Dockerfile` in the same build (a docs file). Was Improve | #94 |
| Check run installs Node 22.23.5 (acceptance of #94) | Build | .github/workflows/pr.yml:18-21 | Not checked | Needs the check branch's "Setup Node" log showing 22.23.5; whether setup-node's manifest or nodejs.org has that release can't be checked here | #94 |
| setup-node failing on the release run | Failure | .github/workflows/build.yml:43-57,182-183 | Read OK | setup-node now runs before the guard; if it fails, `steps.guard.outputs.skip` is empty, so "Record build result" still runs (`!= 'true'`) and writes `result=failure build=?`; `.nvmrc` isn't in `paths-ignore`, so a `.nvmrc`-only push releases, which fits rule 2 (it changes what CI tests on) | #94 |
| tsconfig.build.json leaves out `src/**/testing/**` | Build | server/tsconfig.build.json:6 | Read OK | No non-test file imports from a `testing/` folder (grep), so nothing excluded is pulled back into server/dist; the fake fetch and the XML reader stay out of the image | |
| .prettierrc and .prettierignore | Build | .prettierrc:1-6, .prettierignore:1-14 | Read OK | 120 columns, single quotes, trailing commas (format.test.ts reads them); `dist/` matches at every depth; Prettier 3 also reads .gitignore, so node_modules and nimbalyst-local are skipped; Markdown, YAML, docs, .claude, the lockfile and opencode.json left alone | #79 |
| New files outside every audit area | Structure (audit coverage) | docs/audit/code-areas.txt, docs/audit/areas.txt | Improve | .prettierrc, .prettierignore and server/src/jellyfin/testing/fixtures/* (16 files) match no area, so no full audit is told to read them; gate 0.1.2 F8 | #79 |
| Jellyfin fixtures: secrets and personal data | Privacy | server/src/jellyfin/testing/fixtures/*.json, master.m3u8 | Read OK | Made-up ids (e0..., f0...), `made-up-key`, `made-up-access-token-0001`, example host names; no dev-server URL, key or real names. Whether they match real 10.9 answers is the jellyfin-client gate's question | |
| status.txt after a failed publish (acceptance of #77) | Build | .github/workflows/build.yml:182-192 | Not checked | Needs a release run with a failing step after "Build, test and package"; a green release only shows the success case | #77 |
| `node:22.23.5-bookworm-slim` exists on Docker Hub | Build | Dockerfile:5,20 | Not checked | No network check here; CI's "docker image" step fails at the first FROM if the tag doesn't exist | #75 |
| vite.config.ts, server/vitest.config.ts, web/index.html | Build, tests | web/vite.config.ts, server/vitest.config.ts, web/index.html | Read OK | Test globs match the files beside the code; jsdom for web, node for server; `<title>GGTV</title>` is what smoke-image.sh looks for | |
| Both workflows run `audit_coverage.py --findings --ledgers` (#178) | Build gates | .github/workflows/build.yml:66-69, .github/workflows/pr.yml:22-25 | Read OK | Gate 0.1.12: build.yml keeps the exit code through `tee` (`PIPESTATUS[0]`); pr.yml runs it directly. Permissions, BUILD_OFFSET, versions and secrets untouched. Run on the snapshot: 68 source files, 0 problems, exit 0 | #178 |
| check_ledger fails closed | Build gates | .github/scripts/audit_coverage.py:86-99 | Read OK | Gate 0.1.12: a missing ledger, an unlisted file and any state not starting with "yes" are each a problem, so exit 1. No test covers the script | #178 |
| Unfiled function finding counted twice with both flags | Build gates | .github/scripts/audit_coverage.py:99, 129-133 | Improve | check_existing_findings and check_ledger both check the function ledgers, so one `Fails` row with no issue prints two lines and "2 problem(s)"; the check still fails; gate 0.1.12 F2 | #184 |
| Check run passes with `--ledgers` (acceptance of #178) | Build | .github/workflows/pr.yml:22-25 | Not checked | Needs the pull request run; the same command passes on the snapshot | #178 |
