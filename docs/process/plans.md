# Keeping plans

The procedure behind "Plans" in `CLAUDE.md`, kept here so it loads only when a plan is being made or updated.
`CLAUDE.md` keeps the rules; this file is how to carry them out.

Every multi-build plan is kept in **two places**, so nothing in it slips:
- **The plan file, in git:** `docs/plans/YYYY-MM-DD-<name>.md`. It starts with a `> **Status**` block: what's done,
  what's left (by GitHub issue number), the next command and its tracker item.
- **A Nimbalyst tracker item of type `plan`** with the same title, its description pointing at the file, `progress`
  set, and `dependsOn` = the tracker ids (`import_...`) of every issue the plan still needs.

Rules:
- **At the start of every session, and before any build,** read every plan in `docs/plans/` and the open `plan` items
  in the tracker. Continue an unfinished plan unless the owner asks for something else.
- **A new plan** (from plan mode, chat or a skill) is saved to `docs/plans/` straight away, even if it was first
  written to `nimbalyst-local/plans/`; every requirement in it becomes a GitHub issue (or is mapped to an existing
  one), each issue is imported into the tracker, and the plan item is created with them as `dependsOn`. A stray copy
  left in `nimbalyst-local/plans/` is replaced by a one-line pointer to the file in `docs/plans/`.
- **After every build that advances a plan,** update its Status block, the plan item's `progress` and description,
  and drop shipped issues from what's left. Commit the plan file with the build.
- **A plan is finished** only when every issue it depends on has shipped: then set the Status block to `Done` and the
  plan item to `completed`. Never mark it done while an item is still open; move anything deferred into a new issue
  and keep it in `dependsOn`.

## Starting from a design document

The owner's design document for the whole project is the source for the first roadmap. When it arrives:

1. **Save it** in `docs/reference/` unchanged (`docs/reference/<YYYY-MM-DD>-design.md`, or the file as given), and
   add it to the table in `docs/reference/README.md`. It's owner material: quote it, never rewrite it.
2. **Analyse it** into: what the product is and who it's for; the owner decisions it makes (stack, platforms, look,
   data, privacy, what's in and out of scope); the features, each with acceptance criteria a test could check; the
   open questions only the owner can answer. Ask those questions before filing anything that depends on them.
3. **Record the decisions** in `CLAUDE.md`: "Project profile" (the stack and how it builds, once chosen, with the
   checklist there) and "Product direction" (one dated paragraph per decision, citing the document's section).
4. **File the feature list:** one GitHub issue per feature or requirement (`enhancement`, `needs-triage` until the
   `feature-manager` triages it, `area:` labels from the document's parts), each with its acceptance criteria and a
   `Depends on #N` line for every ordering the document implies. Big features are an `epic` issue plus one issue per
   slice a build can ship. Import each into the tracker (`docs/process/tracker.md`).
5. **Build the roadmap:** in `docs/plans/2026-11-26-roadmap.md`, put every issue in the Issue map and group them into
   build stages in the Builds table, foundations first (project skeleton, CI, data layer, then features in dependency
   order), each stage small enough for one `/safe-build`. Rewrite the Status block, create or update its `plan`
   tracker item with every issue in `dependsOn`, and commit.
6. **Report** to the owner: the decisions recorded, the questions still open, the issue count by area, the stages in
   order, and the next command (usually the first `/safe-build`, which also sets up the stack per "Project profile").

## Where finished plans go

A plan whose Status block says `Done` (or `Superseded`) moves to `docs/plans/archive/`, unchanged. The roadmap never
moves, but what it has shipped does: when a stage ships, its Builds row, its Issue map rows and its spec move, word for
word, to `docs/plans/archive/2026-11-26-roadmap-history.md`, and the roadmap's Status block is rewritten to at most 15
lines: the last green release, the next stage, what's left, what only the owner can do, and the next command. It
holds no build history.
