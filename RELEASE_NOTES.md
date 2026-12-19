## Overview

A small release that finishes the work on GGTV's start-up errors. Every reason GGTV can stop at start-up because of
its database now ends with a step you can take. Nothing changes for a running install: there are still no channels to
create.

## Improved

- **A next step for every start-up database failure.** If another program or a second GGTV container is using the
  database, the log now says so and tells you to stop it, then start GGTV again. Any other unexpected failure (a
  damaged database file, for example) ends by asking you to report the line above as a GGTV bug. (#147)
- **A failed database update says where things stand.** If a database update fails while GGTV starts, the log names
  the update, says it was undone, and tells you whether anything changed during that start: either nothing did, or
  which earlier updates were applied first, with the schema version the database is now at. A failure caused by a
  full or unwritable disk still points you at the `/data` folder. (#147)

## Known limitations

- The message for a database change added out of order still includes developer wording; it will match the other
  version-mismatch messages in a later release (#145).
- The Jellyfin API key isn't stored encrypted yet. That part of the data store is still to come (#17).
- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
