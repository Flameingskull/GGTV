#!/usr/bin/env bash
# The project's own compile, test and package step, called by both workflows. It is the one place CI knows the stack.
#
#   bash .github/scripts/ci-build.sh check     # pr.yml: compile and run every test (no secrets, nothing published)
#   bash .github/scripts/ci-build.sh release   # build.yml: the same, then put the app's artefacts in dist/
#
# Environment from build.yml: VERSION (e.g. 0.1.12) and BUILD (the build number). Everything this prints goes to
# build.log, and lines with "error:" reach errors.txt on the ci-logs branch, so print each failure as an "error:" line.
#
# No stack is chosen yet (see CLAUDE.md, "Project profile"). When it is, replace the stub below with the real build and
# tests, add the artefact's name pattern to releaseAssets in .claude/project.json, and add the stack's ecosystem to
# .github/dependabot.yml. Until then CI checks only the workflow's own rules and releases the source alone.
set -euo pipefail
MODE="${1:-check}"
mkdir -p dist

echo "ci-build: mode=$MODE version=${VERSION:-none}"
echo "ci-build: no stack configured yet, so there is nothing to compile or test."
exit 0
