## Overview

This release lays the ground for GGTV's channels. It adds the one connection through which GGTV talks to Jellyfin,
and a test mode that checks the design's biggest open question: whether Jellyfin's Live TV will play a channel that
GGTV stitches together from Jellyfin's own video. Nothing changes for a normal install: the test mode is off unless
you turn it on, and there are still no channels to create.

## What's new

- **A Jellyfin connection built for upgrades.** Every call GGTV will make to Jellyfin (sign-in, libraries, Next Up,
  watch state, sessions, playlists, the Live TV tuner and guide, scheduled tasks) goes through one checked
  connection, tested against recorded answers from Jellyfin 12.4.0. If a Jellyfin update changes one of those
  answers, GGTV's tests fail instead of a channel quietly going wrong. GGTV's API key is sent in a header and never
  written to the log.
- **Watch state can be put back.** Marking an episode watched can be undone exactly, including its play count,
  position and last-played date, which the channels' undo will use.
- **A feasibility test mode, for testing only.** With `GGTV_SPIKE=1` and the `GGTV_SPIKE_*` settings, GGTV offers one
  test channel at `/spike/channels.m3u`, its guide at `/spike/guide.xml` and a live stream at `/spike/channel.m3u8`
  that plays two episodes back to back from Jellyfin's own segments. Every request is logged with its time, address
  and caller, so the test can show how Jellyfin and each client use them.

## Improved

- The GGTV image is built on one exact Node.js 22 release (22.23.5), so the same version always builds the same
  image, and newer Node.js 22 releases arrive as reviewed updates. (#75)
- Long lists of items are sent to Jellyfin in batches, so no request grows too long for a web server to accept.
- New playlists are private unless asked otherwise, and changing a registered tuner or guide keeps the settings an
  admin set on it in Jellyfin.
- Every build now checks the code's formatting, and the release record notes a failed packaging or publishing step
  as a failure. (#77, #79)

## Known limitations

- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done; GGTV says so in its log when
  it starts with the test mode on. How the real channels will protect the key is tracked in #92.
- The Jellyfin connection has been tested against Jellyfin 12.4.0 only. Support for earlier versions is tracked in
  #90.
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
