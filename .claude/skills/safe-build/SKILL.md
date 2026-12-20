---
name: safe-build
description: Owner-triggered build that works exactly like /new-build (agent triage, owner's choice, agent implementation, review, release) but keeps the usage limits in mind. It sizes the build to the usage left, commits in checkpointed stages and stops cleanly instead of running until told to stop. Run it only when the owner types /safe-build.
disable-model-invocation: true
argument-hint: "[auto | issue numbers, e.g. 23 38 | resume]"
---

# /safe-build: /new-build within the usage limits

The owner triggers this by hand. It is **`/new-build` step for step**: same arguments, same triage, same choice, same
agents, same review, same release standard. The only difference is that it fits the build to the usage available,
checks the budget at every stage, and always finishes with a release (or a clean stop) before the limit. It aims for
the largest high-quality build the budget allows, not the smallest one.

Arguments: `$ARGUMENTS`
- empty: triage, show the plan, and ask the owner once which items to include;
- `auto`: build every item the agents mark `ready` that fits the budget, without asking;
- issue numbers (e.g. `12 15`): build exactly those issues, without asking (sliced into stages if they won't all fit);
- `resume`: carry on from the newest `state.md` (`build-core`, "The build folder and its state");
- anything else (e.g. `the roadmap`): a pointer to what to prefer. Plan from it, then carry on as with no arguments.

**First read `.claude/skills/build-core/SKILL.md` in full.** It holds the owner imperatives, the rules, the jobs and
their briefs, and every step. This file says what `/safe-build` changes, and its budget rules.

## Budget rules (what makes this different from `/new-build`)

- **The live figure is the budget (owner, 2026-12-13).** `.claude/scripts/usage-check.ps1` reads the five-hour
  and seven-day usage. Read it at the choice, at every stage checkpoint, and before every Claude job (`build-core`,
  "Rules for every job"). Size the whole build to finish (push and close-out) within one five-hour window, ending at a
  checkpoint before the limit, never at it (`build-core`, "One window").
  0.1.2 ran into the limit three times by launching Opus auditors and fix jobs without reading it.
- **No fixed budget: manage the resource that is there (owner, 2026-12-17).** The budget is the five-hour percent the
  live figure says is left, minus the reserve, never a number written here. The window is shared with every other
  session on the account, so it differs every build. Cost every job in the same unit: five-hour percent, as measured.
  - **Measure every job.** Wrap each Claude job in `usage-check.ps1 -Job "<its description>" -Phase before|after
    -Build <version>`. The readings go to `nimbalyst-local/usage/job-costs.csv`.
  - **Plan with measured costs.** `usage-check.ps1 -Costs` prints what each kind of job cost (low and high). Size the
    build with the high figures, scaled by the item's order count. Token totals from `build-usage.py` are for the
    report only: they don't convert to percent, so never size with them. (0.1.5 sized from tokens and spent 75% of the
    window on two designs.)
  - **No measurement yet for a kind of job** (a first gate, a first dev-server run): plan nothing behind it. Run it
    first, measure it, then plan the rest.
  - **Re-plan after every job:** compare what's left with the measured cost of everything still to do to close (the
    reviews, the gate and its fix round, release, close-out). The moment a stretch stage no longer fits, drop it. The
    moment the core doesn't, cut the last core stage while the reserve still covers closing what remains.
  - **Starting late in a window:** if what's left can't cover the smallest core stage plus the gate and the reserve,
    don't start the build. Say when the window resets and stop. Never plan a build across a reset.
- **Design jobs verify cheaply.** A designer checks its orders against the code it read, plus at most one scratch
  run of the finished files (compile, lint and the tests it adds). Repeated scratch rebuilds per order were most of
  0.1.5's cost. Its brief says so.
- **Size the build to the budget.** Plan the chosen items as **stages** in order of value: **core** (about two-thirds,
  what must ship) and **stretch** (built only if the core went smoothly and the budget is still healthy). Each stage is
  a complete, working piece, never a half-built feature behind a switch. A database migration or new dependency goes in
  core.
- **The coder costs time, not usage.** What a stage costs in usage is its Design and Review jobs, plus any corrections.
  Precise orders are the saving: a vague order costs a correction, which costs more than writing it well.
- **Size the build with its gate.** The build has one audit gate and one fix round, run after the coder has finished
  the primary list (`build-core`, "Rules": audit after the coding, owner 2026-11-30). The gate has a floor whatever
  the size of the change, so count that floor once in the core, and add each stretch stage's share of the audit and
  fix round to that stage. This lowers how much fits in a build, on purpose.
- **Checkpoint every stage.** After a stage is implemented and reviewed, commit it locally with its `Fixes` /
  `Closes` / `Refs` lines, push it to the check branch and write `state.md`, while the worker carries on with the next
  stage. No stage waits for a gate. Stages that change a common file are one unit (`build-core`, "Rules"): one
  commit. When the primary list is done (every chosen stage's orders and corrections), one gate audits the last
  commit (`-Head`) against the build's base ref, and its fix round, queued behind the primary list, is committed on
  top.
- **Design and queue ahead, within the budget (owner, 2026-11-27).** The coder costs no usage, so every core stage is
  designed and queued as early as it can be, and a stretch stage too when the budget at the choice clearly covers it.
  Then a usage limit pauses only reviews and gates; the worker keeps coding. Orders the budget can't review and gate
  never ship: the stage's diff is saved to `nimbalyst-local/held/<issue>-<version>.diff`, its files are put back
  (`git restore`, new files deleted) once the worker is idle, and its issue stays open with its tracker item `ready`. Then decide whether the next stage still fits: a stretch stage starts only if the
  budget covers all three of its parts. If it doesn't, stop adding stages and go to release with what's committed.
- **Cut stages, never the gate.** A stage that can't be gated doesn't ship: if the budget left at the gate can't
  cover every coded stage, the last stretch stages are held (as above) and the gate covers the rest. Auditors are
  never downgraded.
- **Keep a reserve.** Hold about a quarter of the budget for the whole-build review, release notes, README and code
  map, and check-branch or CI fixes. Never spend the reserve on extra features.
- **Partly done issues** use `Refs #N` and get a progress comment. They stay open, with their tracker item open too.
- **One push to `main`.** Stages are committed locally and pushed only to the check branch. One push is one release.
- **A pause over an hour resumes in a fresh session that the build starts itself** (`build-core`, "Pauses hand off
  to a fresh session by themselves"): never ask the owner to `/clear` or retype the command. At a stage checkpoint
  with no pause, carry on in the same session.
- **Stop at a checkpoint, never at the limit (owner, 2026-12-13).** When the live figure says the next Claude job
  can't finish, stop there: write `state.md` with the exact next job, and leave the coder working through what is
  queued. Park it (`park.ps1`, `build-core` "Parking the coder") only if the owner asks or it must not run on alone;
  unload the model only when parking for the owner or when nothing is left queued.

## Steps

| Core step | In `/safe-build` |
| --- | --- |
| 1 Preflight | As written, and read the usage reports for sizing |
| 2 Triage | As written; the Triage jobs also give a rough size per item (files, lines, orders) |
| 3 Choose | Fit the recommendation to the budget, favouring stages and items that touch the same files. Lay it out as core and stretch stages, each with its issues, files and size, gate and one fix round included. No arguments: one multi-select question (size, stage and summary per item), "Everything recommended" first; if the owner chooses more than the budget allows, say which become stretch. `auto` or issue numbers: no question |
| 4 Implement | Design ahead; queue each item for the coder worker as soon as its orders exist (one job per item, or per stage with `-Queue`), in stage order. Review each item when its job is done, while the worker runs the next. No stage waits for a gate |
| 5 Review | Per stage, against the stage's base ref, while it's fresh. Before the push, once more on the whole build (`--base origin/main`) only where stages touched the same files |
| 6 Gate | `build-audit` with `safe`, the build's base ref and the last stage's commit (`-Head`), **once, after the coder worker has finished the primary list** (every chosen stage's orders and corrections), with fresh auditors and the folder `gate/`. Its fix orders queue behind the primary list. If a full `/function-audit` is due (rule 8), run `/function-audit all` first |
| 7 Notes and commit | Each stage is committed once reviewed; the gate's fix round is committed on top of the last stage. Release notes, README and roadmap are one last commit, from the reserve |
| 8 Check branch | Each stage's commit is pushed to the check branch as it lands, with `watch-ci.ps1 -Check` in the background, so errors surface while the next stage is designed. The final commit is checked too. Up to 3 attempts across steps 8 and 9, or fewer if the reserve runs out; then stop and report the errors |
| 9 Push and watch | As written, once |
| 10 Close out | As written; partly done issues get their progress comment |
| 11 Report | As written, plus which stretch stages were built or skipped and why |

**Checkpoints** (rewrite `state.md`): after the choice, after each committed stage, and after the gate's fix round.
