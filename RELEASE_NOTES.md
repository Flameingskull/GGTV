## Overview

A small release that settles which Jellyfin versions GGTV supports, and records what the feasibility run learned
from a real Jellyfin server. Nothing changes for a running install: there are still no channels to create.

## Improved

- **GGTV needs Jellyfin 12.4.0 or later.** GGTV now states that it supports Jellyfin 12.4.0 and later, the version
  its Jellyfin connection is tested against, in place of the earlier, unproven claim of 10.9. Version numbers are
  compared in full, so a patch release below 12.4.0 doesn't count as supported. (#90)

## Documentation

- **Feasibility findings.** `docs/FINDINGS.md` records how Jellyfin 12.4.0 behaves for GGTV: every call GGTV plans to
  make, checked against the server's own API description (two that work are undocumented), which channel rule
  fields Jellyfin provides, derives or doesn't have, the shape of its streams, what it reports about who is watching,
  and each risk the design names. Playback on each client device is still to be checked. (#15, in progress)

## Known limitations

- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
