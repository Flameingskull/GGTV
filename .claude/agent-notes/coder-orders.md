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

## Running

- Nothing in the repository may change while an order runs. The wrapper puts back any other file that changed (a
  roadmap edit was lost this way) and fails the order with exit 2.
- OpenCode waits on its standard input for more of the message. Started from inside another shell's pipeline it never
  sends a request and times out with an empty log. `run-orders.ps1` gives each run an empty input; run a single order
  from the PowerShell tool directly.
