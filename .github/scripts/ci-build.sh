#!/usr/bin/env bash
# The project's own compile, test and package step, called by both workflows. It is the one place CI knows the stack.
#
#   bash .github/scripts/ci-build.sh check     # pr.yml: compile and run every test (no secrets, nothing published)
#   bash .github/scripts/ci-build.sh release   # build.yml: the same, then put the app's artefacts in dist/
#
# Environment from build.yml: VERSION (e.g. 0.1.12) and BUILD (the build number). Everything this prints goes to
# build.log, and lines with "error:" reach errors.txt on the ci-logs branch, so print each failure as an "error:" line.
#
# The stack (#11): npm workspaces, server/ (Node 22, Fastify, SQLite) and web/ (React, Vite), checked with tsc, ESLint
# and Vitest, then built into the image ghcr.io/flameingskull/ggtv and smoke-tested. This script never pushes the
# image: build.yml does that for a release, and pull requests only build it (#12).
set -euo pipefail
MODE="${1:-check}"
IMAGE="ghcr.io/flameingskull/ggtv"
TAG="${VERSION:-0.0.0-dev}"

case "$MODE" in
  check | release) ;;
  *)
    echo "error: ci-build: unknown mode '$MODE' (use check or release)"
    exit 2
    ;;
esac
if [ "$MODE" = release ] && [ -z "${VERSION:-}" ]; then
  echo "error: ci-build: release mode needs VERSION (build.yml sets it)"
  exit 1
fi
mkdir -p dist
echo "ci-build: mode=$MODE version=$TAG"

# Runs one step, and stops the build with an "error:" line naming the step if it fails.
step() {
  local name="$1"
  shift
  echo "ci-build: $name"
  if ! "$@"; then
    echo "error: ci-build: $name failed"
    exit 1
  fi
}

step "install" npm ci
step "typecheck" npm run typecheck
step "lint" npm run lint
step "format check" npm run format:check
step "test" npm test
step "build" npm run build
step "docker image" docker build --build-arg "VERSION=$TAG" -t "$IMAGE:$TAG" .
step "smoke test" bash .github/scripts/smoke-image.sh "$IMAGE:$TAG" "$TAG"

# The release's docker-compose.yml, pinned to this version, checked by Compose itself (#12). A check run writes and
# checks one for version 0.0.0 the same way, then deletes it, so a pull request catches a broken compose file too.
if [ "$MODE" = release ]; then
  step "compose file" node server/dist/release/write-compose.js "$VERSION" dist/docker-compose.yml
  step "compose check" docker compose -f dist/docker-compose.yml config --quiet
else
  step "compose file" node server/dist/release/write-compose.js 0.0.0 dist/check-docker-compose.yml
  step "compose check" docker compose -f dist/check-docker-compose.yml config --quiet
  rm -f dist/check-docker-compose.yml
fi
echo "ci-build: done"
