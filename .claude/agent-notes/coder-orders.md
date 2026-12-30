# Writing work orders the coder gets right

Shared by everyone who writes or reviews orders (`bug-manager`, `feature-manager`, the main session in `/slice-build`).
The method and the size rule are in `.claude/skills/local-coder/SKILL.md`; this file is what earlier orders taught.
One dated line each; delete lines that stop being true. Keep it under about 150 lines. No personal data, secrets or
tracker item keys.

The lessons below came from the owner's earlier project (2026-11), on the same coder setup, and hold for any stack.
Add this project's own lessons, and stack-specific ones, as they're learned.

## Size and shape

- Orders that make the coder read a big file (900 lines of code, a 4,000-line resource file) overflow its context and
  are cancelled at the time limit. Orders of one quoted find-and-replace each, or one whole small test file, finish in
  under 30 seconds apiece. A stall or timeout means "split further", not "investigate".
- Generate a run of similar orders with a Python script that takes (id, file, find, replace), so the exact text is
  typed once. Write the script and the orders with the Write tool: shell heredocs here drop backslashes and break on
  apostrophes and backticks.
- A test file longer than one order is created by the first order with a `// END OF TESTS` marker line before the
  closing brace; each later order appends by replacing the marker with its test plus the marker.
- A changed signature and its call sites are separate orders (signature, then each call), so the code only compiles
  again after the last of them. Say so in the design, and queue them together.
- Two items that edit the same function run one after the other, never interleaved: the second item's "Find exactly"
  text is written against the first item's result.

## What the coder gets wrong unless the order says it

- A rule described in words comes back with parameters swapped or a comparison inverted. Give the exact function
  body, and the test as code.
- It leaves out the import for an annotation or class it uses. Quote every import line in the order.
- It misuses test helpers (a lambda where a value is expected, a nullable where a boolean is). Give the whole test, and
  the exact assertion calls to use.
- Asked to add one line above an existing one, it re-indented the neighbouring lines by a space. Put the neighbours in
  "Find exactly" and "Replace with exactly", so the indent is given, not inferred.
- Source files can mix CRLF and LF line endings. Tell the coder to keep each line's ending and give new lines their
  neighbours' ending; a patch that shows every line changed is a line-ending slip, not a rewrite.
- Text with leading or trailing spaces, quotes or apostrophes needs the stack's escaping: give the line exactly as it
  must be stored.

## What to check in review (CI is the compiler)

- Brace counts and imports: a run once deleted three closing braces and an import in a file it was only adding to.
- A new non-public type must not appear in a public function's signature: look at every new parameter and return type.
- A new parameter with no default breaks every existing caller, tests included: grep every caller.
- Test sources compile with the main code: read a test's imports like main code. A check run is green only if both
  compile.
- After an exit 2 (a file outside the order changed), read the order's patch before re-running: the coder's own
  change may already be there.

## Scope

- Name what an order must not touch: an order whose find was in one function rewrote two others, so the next order's
  find was gone and the coder improvised.
- End a find block on a line that differs in kind from the run it sits in: a removal ending inside a run of imports
  removed the rest of the run too. Or list in "Done when" the lines after it that must remain.
- A renaming order says which other uses later orders replace, or the coder renames them all and later finds miss.
- An append says the lines above its marker stay unchanged; an append at the end of a test file may replace the last
  test instead of adding after it: name that test in "Don't".
- In a test order, name every line of the test body in "Done when": the coder drops lines.
- A test written with fully qualified names gets shortened: say "keep the full names" or give the import in the same
  order.
- Status "stopped" when the find isn't there: otherwise the coder edits something nearby instead.
- 2026-11-27: keep a find block to the fewest unique lines, and avoid lines with a leading dot (`.claude/...`): the
  coder retyped `.claude` as `.clude` three times and the edit never matched.
- 2026-11-27: when the find is a marker followed by lines that must stay, name those lines in "Done when", or the
  coder may delete them with the marker. Give each comment line in a long replacement its own check, plus the
  result's line count: comment lines get dropped.
- 2026-11-27: for a file a later order edits at its end, end "Done when" with "the file ends with a newline".
- 2026-11-27: give a type's exact text in "Done when" when its optionality matters: the coder wrote `signal?:` for
  `signal:`, and the tests then failed to type-check.
- 2026-11-27: generate a build's orders from one data file that numbers them in run order, writes the queue files and
  prints each order's size; split anything over about 2,500 characters with a marker line (a marker can sit mid-file,
  such as `{/* SERVER PANEL */}` in JSX or `# RUNTIME STAGE` in a Dockerfile).
- 2026-11-27: a queue's items follow file chains (one item per group of files that build on each other), so one
  stopped order doesn't block unrelated files.

## Running

- While an order runs, only paths `opencode.json` refuses the coder (docs, `.claude/`, the big Markdown files, the
  lockfile) may change: the wrapper leaves those alone (2026-11-27; a roadmap edit was once lost before this). Any
  other file that changes is put back and the order fails with exit 2.
- 2026-11-27: build orders go through the coder worker (`queue-orders.ps1`), which no Claude session owns, so a usage
  limit doesn't stop them. Queue each item as soon as its orders exist.
- OpenCode waits on its standard input for more of the message. Started from inside another shell's pipeline it never
  sends a request and times out with an empty log. `run-orders.ps1` gives each run an empty input; run a single order
  from the PowerShell tool directly.
- 2026-11-27: the coder once resolved an order's paths against the order's own folder and wrote into
  `nimbalyst-local/`. `local-coder.ps1` now names the repository root in its message and treats new files under
  `nimbalyst-local/` (outside the build folders) as stray; `AGENTS.md` says the same.
- 2026-11-27: the coder sometimes re-reads a file it just wrote and reports "already exists, stopped", or runs
  `git diff` on a new untracked file, sees nothing and ends with no report. Judge such orders by their patch.
- 2026-11-27: when one line is a prefix of another in the same file (`FROM node:22-bookworm-slim` twice), put the
  next line in the find so it is unique whatever order runs first (75-2 worked first time).
- 2026-11-27: one-line text pins (a `FROM` tag, a comment) are reliable single-run orders; review them with a `grep`
  on the working tree as well as the patch.
- 2026-11-27: never ask the coder to run a command its permissions refuse. In the #78 probe, after three refused
  `find` calls it repeated one glob call 934 times instead of reporting (#87).
- 2026-12-02: never write "then a final newline" in "Done when". The coder can't check it (no `wc`, bash refused
  in its PowerShell shell), so it repeats no-op edits until the 10-minute stop with no report (13-49, 13-66, 13-67).
  Give the line count only; a formatting pass adds missing final newlines.

- 0.1.2 gate (2026-12-13): when a chain of orders leaves a file briefly unfinished (a constant removed before the
  function that uses it is replaced; an interface field added before the request body sends it), the coder "fixes"
  it by doing the next order's change, then stops on "lines unchanged: no". Every order in such a chain gets the Don't
  line: "If your change leaves the file unfinished (an unused import, a name not yet defined, code that won't compile),
  leave it: a later order in this run finishes it." Better still, order the chain so each step compiles.
- 0.1.2 gate (2026-12-14): the coder "improves" lines next to its find (a `.filter` chain rewritten, a stray indent
  space, a camelCase rewrite of a PascalCase fixture constant). Name the tempting neighbour in "Don't" and have "Done
  when" quote it unchanged, by line number.
- 0.1.2 gate (2026-12-14): it dropped the `)` from a `});` closing a replaced block twice. When a replacement ends in a
  closer, "Done when" quotes that last line by number ("line 162 is `  });`").
- 0.1.2 gate (2026-12-14): a value that is invalid on purpose (a lone surrogate `\uD800`) was "corrected" to `�`.
  Say why it is invalid on purpose, "don't change it after typing it", and name the neighbouring assertion that stays.
- 0.1.2 gate (2026-12-14): an append-at-end order wrote its block twice and still reported the expected line count;
  the review's patch comparison is the real check. To delete a block, make the find exactly the lines that go (the
  empty separator too) and the replacement nothing.
- 0.1.2 gate (2026-12-14): one-line corrections quoting 3 lines of context, the changed line's number and the file's
  line count ran clean in under 15 seconds each. Keep that shape for corrections.
- 2026-12-16: whole-file replacement orders of about 35 lines or fewer came back exact in one run with line checks by
  number.
- 2026-12-17: a permission probe through the coder proves nothing once `AGENTS.md` lists the commands as refused: the
  model predicts the refusal and never calls them. Prove deny rules before `AGENTS.md` names them, or with a guard
  outside the model (#134).
- 0.1.4 (2026-12-17): switching setup-node to `node-version-file`, the order must remove `node-version` (setup-node
  prefers it when both are set) and state the exact YAML indent (#94).
- 0.1.4 (2026-12-17): a one-line file order ("one newline at the end") may come back without the newline. When the
  reader trims (setup-node, `.nvmrc`), write "newline optional" in the order and don't spend a correction on it.
- 0.1.4 (2026-12-17): after a clean comment-only or one-line edit the coder sometimes stops without its REPORT block.
  The patch is enough to judge such an order; don't re-run it.
- 0.1.4 (2026-12-17): saved `.patch` files show `^M` (CRLF). Check the real file's endings with `od -c` (Git Bash's
  `grep -c $'\r'` reports 0) before calling it a defect.
- 0.1.6 (2026-12-19): never write escape notation (`\n`, `\t`) in find or replace text; the coder types it literally.
  Show multi-line text as fenced blocks only (#142 was held back for this).
- 0.1.6 (2026-12-19): a final line break can't be added by a find-and-replace edit. For a short file, order the whole
  file from one fenced block and say in "Done when" that it ends in one line break; check `tail -c 3 | od -c`.
- 0.1.6 (2026-12-19): a retyped long file picks up one-character slips (a dropped `() =>`, a `'` closed by `"`). Keep
  strings that mix quote styles on their own lines and list the riskiest lines verbatim in "Done when".
- 0.1.6 (2026-12-19): split a new file and the edit to its caller into two orders (the new file whole, from one fenced
  block; the caller's edit next). #142's re-land ran all five orders clean first time this way.
- 0.1.7 gate (2026-12-19): draft the finished lines in a scratch file under the build folder and run `npx prettier
  --check --ignore-path ""` on it before writing the orders; all 9 fix orders then came back exact and format-clean.
- 0.1.7 gate (2026-12-19): 4 of 9 one-edit orders stopped on "no REPORT block" with exact patches. Queue independent
  orders as one job each, so a missing report doesn't block the rest, and judge them by the patch.
- 0.1.7 gate (2026-12-19): `vitest run <path>` from the root also runs old snapshot copies under
  `nimbalyst-local/gate-tree/`; scratch-run with `--dir server/src/...` instead.
- 0.1.8 (2026-12-20): for an insert at the top of a file, use a find/replace block that includes the existing first
  line; "directly before line 1, add ..." was applied after it (146-1). Prefer `'x'.repeat(n)` to strings with `\n`.
- 0.1.8: Vitest `.not.toThrow('text')` passes when the call throws without that text (checked both ways); safe in orders.
- 0.1.8 gate: one-line string replacements with the full find/replace block, line numbers in "Done when" and a "no
  apostrophes" warning came back exact in one run each (148-gate1, 148-gate2), even without a REPORT block.
- 0.1.9 (#150): a run that ends with no REPORT block and no stray change is now asked for it once in the same session
  (`REPORT follow-up:` line in the result). A STOPPED "no REPORT block" now means the follow-up failed too, or wasn't
  asked (the line says why); still judge such an order by its patch.
- 0.1.10 (#17): a source file over about 2,500 characters is created in parts with a mid-file marker (`// END OF
  SECRETS`) that the last part replaces without leaving one; say so in that order's "Don't". All 15 orders ran clean.
- 0.1.10: inline code in an order that itself holds backticks (a template literal) breaks the Markdown; describe it in
  words, or quote it with double backticks.
- 0.1.10: a new migration's fingerprint comes from a scratch run of the exact text (the test's failure prints it); put
  it in its own order after the migration order. Write a migration's SQL as one single-quoted line when it fits in 120
  columns, so the order has no `.join('\n')` (escape notation the coder retypes literally).
- 0.1.11 (#163): orders drafted first in a scratch `git worktree` under `nimbalyst-local/` (it resolves the root
  `node_modules`: tsc, ESLint, Prettier, and Vitest with `--root server src/<dir>`, new tests failing on the old code)
  came back exact in one run each. Review is then one `git diff --no-index --ignore-cr-at-eol <draft> <file>`.
  Remove the worktree before queueing, or root Vitest picks its copies up.
- 0.1.11: `queue-orders.ps1 -Orders` takes repo-relative paths (`nimbalyst-local/work-orders/<v>/<order>.md`), not
  bare order names. Never edit `CLAUDE.md`, `AGENTS.md` or `opencode.json` while an order runs: the guard puts it back
  and fails that order (exit 6) even when the coder's own edit was right.
- 2026-12-21 (0.1.11): when an order's Goal wording is close to a comment it asks for, the coder may copy the Goal text into the comment instead. Keep the Goal's wording unlike the comment line, and give the comment only in "Replace with exactly".
- 0.1.12: generate a build's orders with a script that also applies each one to a scratch worktree: line numbers and file
  line counts come from the result, and each find text is proved to be there once before anything is queued. Save the
  finished result of every order as `drafts.patch` in the build folder; review compares the working tree with it.
- 0.1.12: a `-Queue` file holds one repo-relative order path per line, with a line `# item <name>` before each item's
  orders. Comma lists or bare order names stop the job before any order runs.
- 0.1.12: an append at the end of a test file can bring the read tool's footer with it ("(End of file - total N lines)"
  typed as the last line, 167-3), which the coder then can't match to delete: 908 failed edits in 37 min (#181). End
  "Done when" with "the last line is `});`" or the marker, and name that footer in "Don't".
- 0.1.12: the coder damaged right edits with further "tidying" edits (162-4, 167-3). Put in "Don't": "Make one edit, read
  the file once, then report. If a check fails, answer no; don't edit again." Check neighbouring lines by number, not
  the file's total line count.
- 0.1.12: to undo a bad order, `git restore` the file, then `git apply` the accepted order's saved patch: that brings the
  earlier result back exactly, line endings included.
- 0.1.12: naming the neighbouring test in "Don't" didn't stop the coder replacing it at an end-of-file marker (179-2). For
  an insertion, say "this one line and nothing more" at the find, and quote the line that must follow in "Done when".
