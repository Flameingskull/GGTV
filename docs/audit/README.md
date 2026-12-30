# Audit ledgers

The ledgers record what's actually known, so "reviewed" always has a checkable meaning. Audits change no code, and
each ends by filing every finding as an issue, a tracker item and a roadmap stage.

- **Function audit**, `/function-audit` (method: `.claude/agents/function-auditor.md`): does each function work for a
  person? One ledger per area, `docs/audit/<area>.md`.
- **Code audit**, `/code-audit` (method: `.claude/agents/code-auditor.md`): is the code sound? One ledger per area,
  `docs/audit/code/<area>.md`, with two extra areas for tests and the build (`code-areas.txt`).

`areas.txt` lists which source file belongs to which area. `.github/scripts/audit_coverage.py` checks that every file
is in an area and read in full, and that every finding names its issue.

## Function audit

### Results

| Result | Means |
| --- | --- |
| `Proved` | A test drives the function and asserts the outcome. |
| `Read OK` | The whole path was read and looked right. Not run, so not proof. |
| `Fails` | It doesn't do what it should, with steps and the wrong result. |
| `Gap` | It breaks an owner imperative or instruction, or something asked for is missing. |
| `Not checked` | Not reached, or can't be judged without a device, and why. |

### Ledger format

```markdown
# Function audit: <area>

> Audited <YYYY-MM-DD> against <version>. Files read in full: <n> of <n>.
> Results: <n> Proved, <n> Read OK, <n> Fails, <n> Gap, <n> Not checked.

## Files

| File | Read in full |
| --- | --- |
| src/ui/Example.ext | Yes |

## Functions

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Copy a list to a date | Every entry arrives on that date | src/ui/ListEditing.ext:120 | Read OK | Followed to Lists.copyList | |
```

A `File` row says `Yes` or `No (why)`, using the repository-relative path, with forward slashes.

## Code audit

### Results

| Result | Means |
| --- | --- |
| `Verified` | A test exists that would fail if this broke. |
| `Read OK` | Read through with nothing wrong found. Not proof. |
| `Defect` | It's wrong, with the trigger and the bad result. |
| `Risk` | Not wrong today, but likely to fail under a named condition. |
| `Improve` | A more stable or maintainable way, with what it buys. |
| `Not checked` | Not reached, or needs a device, and why. |

### Ledger format

```markdown
# Code audit: <area>

> Audited <YYYY-MM-DD> against <version>. Files read in full: <n> of <n>.
> Results: <n> Verified, <n> Read OK, <n> Defect, <n> Risk, <n> Improve, <n> Not checked.

## Files

| File | Read in full |
| --- | --- |
| src/ui/Example.ext | Yes |

## Checks

| Function, class or concern | Check | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Lists.copyList | Data safety | src/data/Lists.ext:120 | Read OK | One transaction, cache invalidated | |
```

A `File` row uses the repository-relative path, as in `areas.txt` and `code-areas.txt`.

## Build gates

Every build runs a gate (`.claude/skills/build-audit/SKILL.md`) before it pushes: the same auditors and method, on only
the functions that build touched. So a ledger can hold partial rows:

- **Merge, never replace.** A gate adds or updates only the rows it checked, and keeps an existing `Yes` file row. A file
  it didn't read in full says `No (build gate: changed functions only)`. Only a full audit replaces a ledger.
- **Header.** Each gate adds `> Build gate <version>: <n> functions checked.`, and a ledger made by one starts with
  `> No full audit yet: rows from build gates only.` The `Results:` line counts every row in the ledger. A row in such a
  ledger says what was found about that function, and nothing about the rest of the area.
- **Independent.** Coders never write ledgers. Rows are written before CI has run the tests they name, and a failed run
  publishes nothing, so a green release is what confirms `Proved` and `Verified`.
- **Checks.** `audit_coverage.py --findings --ledgers` runs in every build and in CI (#178): each finding in any existing
  ledger names its issue, or is gone, and each source file has a `Yes` files-read row in its area's function ledger. The
  code ledgers are partial, so they correctly keep failing `--code-ledgers` until a full code audit replaces them.

## Calibration

Each audit records whether it independently found the defects known at the time, because an audit's only real measure
is what it catches.

| Audit | Known defects | Found blind | Missed, and why |
| --- | --- | --- | --- |
| First full `/function-audit all`, 2026-12-22 (before 0.1.11; 4 areas, 68 of 68 files, 247 rows; check sample: 8 `Read OK` and 4 `Fails` re-traced, all confirmed) | 5 open defects in the audited areas: #51 (no settings route), #52 (Jellyfin key and address unreachable), #92 (segment key on the LAN), #71 (colours without `light-dark()`), #91 (one malformed list entry fails the whole list) | 3 of 5: #51, #52, #92 | #71: the gui auditor traced the missing `light-dark()` support but judged only readability, so the row passed although the green/red meaning is lost; the function's own promise (its colour) is the measure. #91: the data matrix had no line for malformed data from an outside system. Method changed: both added to the data matrix in `.claude/agents/function-auditor.md` |
