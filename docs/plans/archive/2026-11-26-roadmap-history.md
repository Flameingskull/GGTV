# GGTV roadmap history

Shipped stages of `docs/plans/2026-11-26-roadmap.md`, moved here word for word as each ships: its Builds row, its Issue
map rows and its spec, with a line saying what it shipped in.

## Build 1: shipped in GGTV 0.1.1 (build-1, 2026-11-27)

The stack, CI, the first release image on GHCR and its compose file. The audit gate's fix round also made `/healthz`
check the database for real, kept migrations from cascade-deleting child rows, and kept the log small; its other
findings were filed as #71 to #79. Stretch stages #13 and #14 were left for build 2 (usage budget).

| Build | Issues | What it delivers | Status |
| --- | --- | --- | --- |
| 1 ✅ | #11 #12 | Project skeleton, CI and the first release image on GHCR | Shipped in 0.1.1 |

| Ref | # | Title | Area | Depends on |
| --- | --- | --- | --- | --- |
| A1 | #11 | Project skeleton: TypeScript service and GUI, SQLite, CI build and tests | platform | — |
| P1 | #12 | Publish the container image to GHCR with every release | platform | #11 |
