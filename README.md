# GGTV

GGTV is at the planning stage: its design document comes next, and with it the roadmap and the feature list.

## How it's built

- **Backlog:** bugs and feature requests are GitHub issues (use the issue forms), triaged by the project's agents.
- **Roadmap:** `docs/plans/2026-11-26-roadmap.md` holds all planned work, in build order.
- **Builds:** `/new-build`, `/safe-build`, `/slice-build` and `/continue` take issues from the roadmap to a release.
  Every change is compiled and tested on a draft pull request before it reaches `main`.
- **Releases:** every push to `main` that changes the product publishes a release with its files, the full source
  code, checksums and release notes.
- **Audits:** `/function-audit` and `/code-audit` record what's known about each part in `docs/audit/`.

The full rules are in `CLAUDE.md` (for Claude) and `AGENTS.md` (for the coding agent).
