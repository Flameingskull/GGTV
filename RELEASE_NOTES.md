## Overview

This is GGTV's first release: the foundation the channel service is built on. GGTV now runs as a single container
beside Jellyfin, keeps its data safely in one file, and every release from now on ships a ready-to-run image and
compose file. It doesn't connect to Jellyfin or make channels yet: those come in the next releases.

## What's new

- **GGTV runs as one container beside Jellyfin.** Open `http://<your server>:8410` to see what GGTV is and whether
  its server is running, with its version, the time it last checked, and a **Check again** button. If the server
  doesn't answer within 10 seconds, the page says so plainly instead of waiting forever, and it checks again when you
  come back to the tab.
- **Your data lives in one file, `/data/ggtv.db`.** GGTV brings it up to date safely on every start: each change runs
  once, keeps every existing record, and a change that fails leaves the file exactly as it was. A database from a
  newer GGTV is never touched by an older one.
- **A health check that tells the truth.** `/healthz` and Docker's health status now report a problem when GGTV can't
  actually read and write its database (a full disk, a read-only folder or a locked file), not just when the server
  is up.
- **Every release publishes the container image** on GitHub's registry as `ghcr.io/flameingskull/ggtv`, tagged with
  its version and as `latest`.
- **Every release has a ready `docker-compose.yml`**, pinned to that release, that runs GGTV beside Jellyfin on port
  8410 with its data in `./ggtv-data`.

## Improved

- The container's log stays small: health checks aren't logged, query strings are never written to the log, and the
  compose file keeps at most three 10 MB log files.
- If GGTV can't take ownership of its data folder (for example a read-only or network share), it stops with a clear
  message saying what to change, instead of restarting silently.
- Screen readers announce each check's progress and result, and the **Check again** button keeps keyboard focus
  while a check runs.

## Known limitations

- This release is the foundation only: it doesn't connect to Jellyfin or create channels yet.
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
- The compose file joins a Docker network named `jellyfin`. If your Jellyfin uses host networking or another network
  name, change the `networks` lines before starting it (a lasting choice is tracked in #72).
- The image is built for x86-64 (amd64) hosts only for now (#74).
- Keep `./ggtv-data` on a local disk, not a network share.
