# bug-manager notes

What earlier runs learned that isn't obvious from the code or the code map (`docs/CODEMAP.md`, `docs/codemap/`). One
line each, dated; delete lines that stop being true, and keep the file under about 150 lines. Lessons about writing
work orders go in `coder-orders.md`. No personal data, secrets or tracker item keys.

## Basics

- `gh issue view --json` takes `state`, not `status`. Write issue bodies to a file and pass `--body-file`.
- CI is the compiler: check imports, named arguments and annotations by hand when reviewing.
- 2026-12-16: the bug list is usually tiny (one bug at 0.1.3). `backlog.md`'s Type column is the quick filter; confirm
  with `gh issue list --label bug`.
- 2026-12-16: gate findings about the coder's permission file (#78, #93, #134) come in classes. Sweep every allowed
  command for the same route (bundled short flags, `>`, `(`, `@`, mixed-case paths), not just the ones named.
- 2026-12-17: a bug whose fix lives in `.claude/scripts/` has no coder orders (the coder is denied `.claude/`): flag it
  as Claude-written at triage.
- 2026-12-17: `Get-DirtyFiles` in `local-coder.ps1` sees only tracked or untracked working-tree files. Anything under
  `.git/` or ignored (`nimbalyst-local/`) needs its own check, as `Get-LocalFiles` and the protected-file guard do.
- 2026-12-30: running tsc, ESLint, Prettier and all of `src/db` at once can push a slow database test past Vitest's 5
  seconds (`schema.test.ts`); rerun that file alone before treating it as a failure.
