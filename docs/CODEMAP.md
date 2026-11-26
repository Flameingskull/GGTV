# GGTV code map

Read this first: how data flows, and where things usually go. Then open **only the part you need** below, and `grep`
for the exact code. Don't read whole folders, and don't read every part.

**There is no app code yet** (2026-11-26): the stack is chosen from the design document (`CLAUDE.md`, "Project
profile"). The build that adds the first source files writes this index and the parts below.

| Part | Holds |
| --- | --- |
| `docs/codemap/conventions.md` | The patterns to follow: vocabulary, structure, state, look, text, the toolchain, CI checks, and every kind of test and its harness |
| `docs/codemap/<part>.md` | One per major part of the source, added with it (for example data, ui, services) |

**Keep it current:** any build that adds, moves or renames a file, or changes a pattern, updates the matching part in
the same commit, and this index if data flow or "where things go" changed.

Last updated: before the first release.

## How data flows

Not yet: written by the first build with app code.

## Where things usually go

Not yet: written by the first build with app code.
