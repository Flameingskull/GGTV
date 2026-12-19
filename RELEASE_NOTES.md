## Overview

A small release that makes GGTV's start-up errors say what actually went wrong. When GGTV refuses to start because
its database belongs to a different release, it now tells you your data hasn't been changed and what to do, instead
of pointing you at the `/data` folder. Nothing changes for a running install: there are still no channels to create.

## Improved

- **Clearer messages when GGTV refuses to start.** If your database doesn't match the release you're starting (a
  database change this release expects is missing or renamed, or one was added out of order), the log now shows one
  line that says the data has not been changed and to install the release you were running before. (#142)
- **The `/data` hint only when it applies.** The advice to check that `/data` is mounted and writable now appears only
  for real folder or file problems: the database can't be opened, permission is refused, the disk is read-only or
  full, or a read or write fails. (#142)

## Known limitations

- The Jellyfin API key isn't stored encrypted yet. That part of the data store is still to come (#17).
- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
