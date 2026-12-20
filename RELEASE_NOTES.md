## Overview

A small release that tidies two of GGTV's start-up messages, so each one tells you what you can actually do. Nothing
changes for a running install: there are still no channels to create.

## Improved

- **A damaged database says to restore it.** If GGTV's database file is damaged, or isn't a database at all, the
  start-up log now tells you what to do: stop GGTV, move `ggtv.db`, `ggtv.db-wal` and `ggtv.db-shm` aside together,
  then either restore `ggtv.db` from a backup or leave it out to start with an empty database, and start GGTV again.
  Moving all three files keeps the database's most recent changes with it. It no longer asks you to report a bug. GGTV never moves or deletes the file itself. (#148)
- **One clear message when a release doesn't match its database.** Whenever this GGTV release and the database it
  finds disagree about their updates, the start-up log says the same thing: the data hasn't been changed, and you
  should install the release you were running before. The developer wording about numbering database changes is
  gone. (#145)
- **Stronger checks behind these messages.** The tests now open real broken database files, so every start-up hint
  is proved against the errors the database itself gives. (#146)

## Known limitations

- The Jellyfin API key isn't stored encrypted yet. That part of the data store is still to come (#17).
- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
