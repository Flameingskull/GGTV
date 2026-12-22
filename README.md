# GGTV

GGTV gives each person on a Jellyfin server their own channels in Jellyfin's Live TV guide. The default kind is a
**continuation channel**: only what they've started but not finished, played in strict order, advancing only while
someone is watching. Each person can also build channels from their own rules, lists and libraries. It isn't
broadcast TV, it never recommends anything of its own, and it records nothing. For clients without Live TV, each
channel also gets an auto-updated Jellyfin playlist. Jellyfin delivers all the media: GGTV never
stores, transcodes or streams video itself.

## Where it is now

GGTV is still in its foundation releases: it doesn't create channels yet. What's in place today:

- **One container beside Jellyfin,** with its data in a single SQLite file and a small status page on port 8410.
- **The connection to Jellyfin** that every later feature talks through, supporting Jellyfin 12.4.0 and later.
- **A feasibility test mode,** off by default, that checks whether Jellyfin's Live TV plays a channel GGTV stitches
  from Jellyfin's own video. What the first runs on a real server found is in `docs/FINDINGS.md`. A mistake in its
  settings (a missing value, a key a header can't carry, a wrong address) never stops GGTV: it is named at start-up
  and on the test mode's URLs, and the rest of GGTV keeps running.
- **The full data store** for channels, queues, viewing sessions, playlist mirrors, the activity log and settings
  (each setting with a default and a one-line explanation), created on first start and kept on every update. A saved
  setting an update can no longer use is kept beside its default, never dropped silently.
- **Encrypted storage for the Jellyfin API key,** with its own key file, `ggtv.key`, beside the database (the screen
  to enter the key comes with the setup wizard).
- **Safe updates.** GGTV refuses to start, before it touches your data, if your database was written by a newer
  release or doesn't match the database changes this release knows. The message says your data hasn't been changed
  and what to do. A problem with the `/data` folder itself (missing, read-only or full) is reported as such.

Design v2 (`docs/reference/2026-12-15-design-v2.md`) widens the purpose: besides "keep watching" channels, each person
can build channels from their own media (start fresh, new arrivals, rewatch, watchlists, whole libraries), still with
nothing GGTV invents. What comes next, in order, is in the roadmap (`docs/plans/2026-11-26-roadmap.md`): channel rules
and the fixes from the first full audit, then the queue engine, the channel list and guide, playback, watch-state
tracking, the playlist mirror and the full settings GUI.

## Running it

Every release attaches a `docker-compose.yml` pinned to that release.

1. While the repository is private, sign in to GitHub's registry once: `docker login ghcr.io` (with a GitHub token
   that can read packages).
2. Put the release's `docker-compose.yml` beside your Jellyfin setup. It joins the Docker network named `jellyfin`;
   if your Jellyfin uses another network name or host networking, change the `networks` lines first.
3. Start it: `docker compose up -d`.
4. Open `http://<your server>:8410`. The page says whether GGTV's server is running, its version and when it last
   checked.

GGTV keeps everything in `./ggtv-data` (mounted at `/data` in the container). Keep it on a local disk. Updating is
the same three steps with the newer release's compose file: your data is kept and brought up to date on start.

The image is published as `ghcr.io/flameingskull/ggtv`, tagged with each version and `latest`. It is built for
x86-64 (amd64) hosts.

## Back up and restore

GGTV's database is `ggtv.db` in `./ggtv-data`. While GGTV runs, its most recent changes sit beside it in
`ggtv.db-wal` (with `ggtv.db-shm`), so a copy of `ggtv.db` alone can miss them or restore as damaged. Stopping GGTV
first is the safe way: it folds those changes into `ggtv.db`. Back up and restore with these steps, run where your
`docker-compose.yml` is:

1. Stop GGTV: `docker compose stop`.
2. **To back up,** copy every `ggtv.db*` file in `./ggtv-data` (`ggtv.db`, and `ggtv.db-wal` and `ggtv.db-shm` if
   they're there) to your backup place, together.
3. **To restore,** move the current `ggtv.db`, `ggtv.db-wal` and `ggtv.db-shm` aside together, then copy every
   `ggtv.db*` file from the one backup back into `./ggtv-data`. Never mix files from different backups, or keep an
   old `ggtv.db-wal` beside a restored `ggtv.db`.
4. Start GGTV again: `docker compose start`.

Once GGTV has saved your Jellyfin API key (a later release adds the screen for it), `./ggtv-data` also holds
`ggtv.key`, the key that unlocks the saved API key. Back it up and restore it with the `ggtv.db*` files, from the same
backup. If it's lost, nothing else is affected: you only enter the Jellyfin API key again.

If you must copy while GGTV is running, take all three files at once; a copy made after stopping is the one to trust.
If GGTV says at start-up that the database file is damaged, follow step 3 with your latest backup, or move the three
files aside and leave them out to start with an empty database.

## How it's built

- **Stack:** TypeScript throughout. The service is Node 22 with Fastify and SQLite; the GUI is React, built with Vite
  and served by the same container on port 8410.
- **Backlog:** bugs and feature requests are GitHub issues (use the issue forms), triaged by the project's agents.
- **Builds:** `/new-build`, `/safe-build`, `/slice-build` and `/continue` take issues from the roadmap to a release.
  Every change is compiled and tested (type check, lint, tests, image build and a smoke test of the image) on a draft
  pull request before it reaches `main`.
- **Releases:** every push to `main` that changes the product publishes a release with the image, the compose file,
  the full source code, checksums and release notes.
- **Audits:** `/function-audit` and `/code-audit` record what's known about each part in `docs/audit/`, and every
  build runs an audit gate on what it changed.

The full rules are in `CLAUDE.md` (for Claude) and `AGENTS.md` (for the coding agent).
