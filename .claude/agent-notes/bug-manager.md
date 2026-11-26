# bug-manager notes

What earlier runs learned that isn't obvious from the code or the code map (`docs/CODEMAP.md`, `docs/codemap/`). One
line each, dated; delete lines that stop being true, and keep the file under about 150 lines. Lessons about writing
work orders go in `coder-orders.md`. No personal data, secrets or tracker item keys.

## Basics

- `gh issue view --json` takes `state`, not `status`. Write issue bodies to a file and pass `--body-file`.
- CI is the compiler: check imports, named arguments and annotations by hand when reviewing.
