# Conventions

The patterns every change follows. Agents read the part they need; auditors read it in full. Filled in by the build
that sets up the stack, and kept current by every build that adds or changes a pattern.

## Workflow conventions (in force now)

- Paths in docs, ledgers, orders and issues are repository-relative, with forward slashes.
- Comments explain why and cite the issue: `// … (#123)`.
- Stack-specific mechanical checks go in `.claude/project.json` (`protected`, `forbidden`) or, when they need real
  parsing, in `.claude/scripts/diff-check.py`.
- CI builds and tests through `.github/scripts/ci-build.sh`, the one place CI knows the stack.

## Stack conventions

Not yet: vocabulary, structure and layering, state, the look (theme, colours, type), text and resources, units and
dates, the toolchain and its versions, and each kind of test and its harness.
