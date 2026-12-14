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

## Build 2: shipped in GGTV 0.1.2 (build-2, 2026-12-14)

The version-pinned Jellyfin API client with contract tests (#13) and the feasibility spike's test channel, guide and
stitched HLS playlist, off unless GGTV_SPIKE=1 (#14), plus four build fixes from 0.1.1's gate (#75, #77, #78, #79).
Halted by the owner on 2026-12-13 and resumed on 2026-12-14. The audit gate's one fix round was reviewed by each
item's owner; its other findings were filed as #90 to #94.

| Build | Issues | What it delivers | Status |
| --- | --- | --- | --- |
| 2 ✅ | #13 #14 #75 #77 #78 #79 | Jellyfin API client and the feasibility spike endpoints, plus four small build fixes from 0.1.1's gate | Shipped in 0.1.2 |

| Ref | # | Title | Area | Depends on |
| --- | --- | --- | --- | --- |
| A2 | #13 | Version-pinned Jellyfin API client with contract tests | jellyfin-client | #11 |
| A3 | #14 | Feasibility spike: test channel list, guide and a stitched HLS playlist | channel-output, feasibility | #13 |
| K5 | #75 | Pin the Node base image so builds repeat and Dependabot can update it | platform | — |
| K7 | #77 | CI's recorded result misses packaging and publishing failures | platform | — |
| K8 | #78 | The coder's find permission can run commands its deny list blocks | platform | — |
| K9 | #79 | CI: check code formatting (indentation drift passes lint and tests) | platform | — |
