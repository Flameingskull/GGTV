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
