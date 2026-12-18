## Overview

This release lays the foundation the channel features are built on. GGTV now creates its full data store on first
start, or when it updates from an earlier release, keeping everything already stored. It also refuses to start if
its built-in list of database changes doesn't match what your database has already been through. Nothing you can see
changes yet: the channel and settings screens build on this in later releases.

## Improved

- **The full data store is in place.** GGTV now creates the tables for channels, queue overrides, viewing sessions,
  playlist mirrors, the activity log, metadata overrides and settings, on first start or on update. Everything an
  earlier release stored is kept. (#17)
- **Settings have built-in defaults.** Each setting has a default and a short explanation, ready for the Settings
  screen: the played threshold is 90%, the guide horizon 12 hours, and the activity log is kept for 90 days. (#17)
- **Safer updates.** If the database changes built into GGTV don't match the ones your database has already been
  through (a damaged or hand-edited build), GGTV refuses to start, with a clear message, before it touches your data.
  (#76)

## Internal

- **Checks guard the Node.js version.** Every build now checks that the Node.js version it is tested on is the one the
  container image ships, and fails with both versions named if they differ. (#137)
- **Stricter code checks.** The build now rejects unchecked null shortcuts anywhere in the code, and mistakes in how
  the web interface's screens track what they depend on. (#73)

## Known limitations

- The Jellyfin API key isn't stored encrypted yet. That part of the data store is still to come (#17).
- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
