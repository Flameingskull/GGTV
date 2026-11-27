#!/usr/bin/env bash
# Starts the built image the way the release's docker-compose.yml does (a host folder mounted at /data) and checks that
# it answers /healthz with the version it was built as, serves the GUI, creates its database in /data, does not run as
# root, and stops with an error line when it can't take over /data (#11, #12).
#
#   bash .github/scripts/smoke-image.sh <image:tag> <version>
set -euo pipefail
IMAGE="${1:?usage: smoke-image.sh <image:tag> <version>}"
EXPECTED_VERSION="${2:?usage: smoke-image.sh <image:tag> <version>}"
NAME="ggtv-smoke-$$"
DATA_DIR="$(mktemp -d)"

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

fail() {
  echo "error: smoke test: $1"
  docker logs "$NAME" 2>&1 | tail -50 || true
  exit 1
}

docker run -d --name "$NAME" -v "$DATA_DIR:/data" "$IMAGE" >/dev/null

# Every request below gives up after 5 seconds, so a server that hangs fails the test instead of stalling the build.
healthy=no
for _ in $(seq 1 30); do
  if docker exec "$NAME" node -e "fetch('http://127.0.0.1:8410/healthz', { signal: AbortSignal.timeout(5000) }).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"; then
    healthy=yes
    break
  fi
  sleep 1
done
[ "$healthy" = yes ] || fail "the container never answered /healthz on port 8410"

reported="$(docker exec "$NAME" node -e "fetch('http://127.0.0.1:8410/healthz', { signal: AbortSignal.timeout(5000) }).then((r) => r.json()).then((b) => console.log(b.status === 'ok' ? b.version : 'status ' + b.status), () => process.exit(1))")" ||
  fail "the container's /healthz answer could not be read"
[ "$reported" = "$EXPECTED_VERSION" ] || fail "the container reported version '$reported', expected '$EXPECTED_VERSION'"

docker exec "$NAME" node -e "fetch('http://127.0.0.1:8410/', { signal: AbortSignal.timeout(5000) }).then((r) => r.text()).then((t) => process.exit(t.includes('<title>GGTV') ? 0 : 1), () => process.exit(1))" ||
  fail "the GUI page was not served at /"

docker exec "$NAME" test -f /data/ggtv.db || fail "/data/ggtv.db was not created"

uid="$(docker exec "$NAME" cat /proc/1/status | awk '/^Uid:/ {print $2}')"
if [ -z "$uid" ] || [ "$uid" = "0" ]; then
  fail "GGTV runs as root (uid '$uid'); it must run as an unprivileged user"
fi

[ "$(docker inspect -f '{{if .Config.Healthcheck}}yes{{end}}' "$NAME")" = yes ] || fail "the image has no HEALTHCHECK"

# A /data that GGTV can't hand to its user (root-owned and mounted read-only here) must stop the container with an
# error line that says what to do, not leave it in a silent restart loop.
ro_dir="$(mktemp -d)"
docker run --rm -v "$ro_dir:/data" --entrypoint chown "$IMAGE" 0:0 /data
ro_out="$(timeout 60 docker run --rm -v "$ro_dir:/data:ro" "$IMAGE" 2>&1 || true)"
case "$ro_out" in
  *"error: GGTV can't give its user (uid 1000) ownership of /data."*) ;;
  *) fail "a read-only /data did not stop GGTV with an error line; it printed: $ro_out" ;;
esac

echo "ci-build: smoke test passed (version $reported, uid $uid, /data/ggtv.db created, /healthz and the GUI answered, a read-only /data stopped it with an error line)"
