#!/bin/sh
# Starts GGTV as the unprivileged node user (uid 1000) (#11). Docker often creates a bind-mounted host folder such as
# ./ggtv-data as root, and the node user can't write to it. So when the container starts as root, this hands /data to
# the node user, then drops root for good before GGTV starts. Started as another user, it runs GGTV directly.
set -eu
if [ "$(id -u)" = "0" ]; then
  if [ "$(stat -c %u /data)" != "$(id -u node)" ]; then
    chown -R node:node /data || {
      echo "error: GGTV can't give its user (uid 1000) ownership of /data. Make the host folder writable by uid 1000, or set user: \"<uid>:<gid>\" in docker-compose.yml to a user who owns it." >&2
      exit 1
    }
  fi
  # --no-new-privs: nothing GGTV starts can gain privileges back.
  exec setpriv --reuid=node --regid=node --init-groups --no-new-privs -- "$@"
fi
exec "$@"
