# GGTV

GGTV gives each person on a Jellyfin server their own **continuation channels**: Live TV channels in Jellyfin's guide
made only of what they've started but not finished, played in strict order, advancing only while someone is watching.
It isn't broadcast TV, it never recommends anything you haven't started, and it records nothing. For clients without
Live TV, each channel also gets an auto-updated Jellyfin playlist. Jellyfin delivers all the media: GGTV never
stores, transcodes or streams video itself.

## Where it is now

The first release is the foundation: GGTV runs as one container beside Jellyfin, keeps its data in a single SQLite
file, and serves a small status page. It doesn't connect to Jellyfin or create channels yet. What comes next, in
order, is in the roadmap (`docs/plans/2026-11-26-roadmap.md`): the Jellyfin connection and a feasibility test of the
channel playback, then the queue engine, the channel list and guide, playback, watch-state tracking, the playlist
mirror and the full settings GUI.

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
