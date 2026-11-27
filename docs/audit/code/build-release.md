# Code audit: build-release

> No full audit yet: rows from build gates only.
> Build gate 0.1.1: 24 functions checked.
> Audited 2026-11-27 against 0.1.1 (build gate). Files read in full: 22 of 23 changed (package-lock.json checked by
> script, not read line by line).
> Results: 3 Verified, 11 Read OK, 0 Defect, 4 Risk, 6 Improve, 0 Not checked.

## Files

| File | Read in full |
| --- | --- |
| .dockerignore | Yes |
| .gitattributes | Yes |
| .github/dependabot.yml | Yes |
| .github/scripts/ci-build.sh | Yes |
| .github/scripts/smoke-image.sh | Yes |
| .github/workflows/build.yml | Yes |
| .github/workflows/pr.yml | Yes |
| .gitignore | Yes |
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
| status.txt result ignores package/publish failures | Build | .github/workflows/build.yml:170-172 | Improve | Already there; gate 0.1.1 F13 | #77 |
| BUILD_OFFSET, signing and secrets untouched | Release safety, rule 1 | .github/workflows/build.yml:31-34 | Read OK | Patch leaves BUILD_OFFSET: 0 and the version steps unchanged; no new secret | |
| pr.yml: no push, no secrets, read-only token | Release safety | .github/workflows/pr.yml:12-27 | Read OK | `contents: read`, no login, no packages permission; check mode never pushes | |
| Image platforms | Release | .github/scripts/ci-build.sh:48 | Improve | amd64 only; arm64 hosts can't pull; owner decision; gate 0.1.1 F10 | #74 |
| Dependabot npm groups and ignores | Dependencies | .github/dependabot.yml:21-40 | Read OK | Toolchain pieces grouped (typescript, vite/vitest, react, fastify, sqlite); @types/node major ignored | |
| Base image tag and Dependabot Docker entry | Dependencies | Dockerfile:5,20, .github/dependabot.yml:43-49 | Improve | Moving `node:22-bookworm-slim` tag: unreproducible builds, Dependabot proposes nothing; gate 0.1.1 F11 | #75 |
| eslint.config.js rule set | Structure, project rules | eslint.config.js:5-9 | Improve | No `no-non-null-assertion` (a conventions.md rule) and no react-hooks rules; gate 0.1.1 F8 | #73 |
| tsconfig.base/server/web, tsconfig.build | Build | tsconfig.base.json, server/tsconfig*.json, web/tsconfig.json | Read OK | strict, NodeNext for the server (TLA in index.ts works), Bundler for web, tests excluded from the server build | |
| Root, server and web package.json | Dependencies | package.json, server/package.json, web/package.json | Read OK | Every version exact; runtime deps only fastify, @fastify/static, better-sqlite3; scripts match ci-build.sh | |
| package-lock.json | Dependencies, licences | package-lock.json | Verified | Script check: lockfileVersion 3, every `resolved` from registry.npmjs.org, every package.json pin matches the lock, install scripts only better-sqlite3, esbuild, fsevents; licences MIT/ISC/Apache/BSD/BlueOak and permissive duals. `npm ci` in CI fails on any mismatch | |
| .dockerignore | Security | .dockerignore:1-12 | Read OK | nimbalyst-local (dev server key), .env, .git, docs excluded; the Dockerfile copies named paths only | |
| .gitattributes, .gitignore | Build | .gitattributes:1-3, .gitignore:1-17 | Read OK | `git ls-files --eol` shows ci-build.sh as i/lf w/lf; node_modules, dist, *.tsbuildinfo, nimbalyst-local ignored | |
| opencode.json `find *` allow | Security (coder sandbox) | opencode.json:35 | Risk | `find ... -exec` / `-delete` bypass the npm, node, docker, curl and rm denials; already there; gate 0.1.1 F14 | #78 |
| vite.config.ts, server/vitest.config.ts, web/index.html | Build, tests | web/vite.config.ts, server/vitest.config.ts, web/index.html | Read OK | Test globs match the files beside the code; jsdom for web, node for server; `<title>GGTV</title>` is what smoke-image.sh looks for | |
