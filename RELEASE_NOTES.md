## Overview

This release makes problems easier to trace. GGTV's log now says why a health check failed, and a mistyped Jellyfin
address or an unusable API key is named as the problem it is. There are still no channels to create, and no Settings
screen.

## Improved

- **An unusable Jellyfin API key is refused when it is saved.** A key holding a character that can't be sent to
  Jellyfin (a quote mark or an accented letter, for example) is now refused with the reason, and nothing is stored. A
  key saved by an earlier release still reads as before. No screen saves the key yet; the setup wizard will. (#179)
- **Extra item details no longer replace the usual ones.** When GGTV asks Jellyfin for more details about an item, it
  still asks for the overview and genres, so the genre rules to come can't mistake an item for having none. (#166)
- **Long lists are never sorted or cut in pieces.** GGTV's Jellyfin client now refuses a sort, limit or starting point
  that it could only have applied to part of a long list, instead of returning a wrong order. (#167)

## Fixed

- **A failing health check says why.** When GGTV can't use its database, the container was marked unhealthy with
  nothing in the log to explain it. Each failing check now writes one line with the reason, for example "Health check
  failed: GGTV can't use its database (SQLITE_READONLY): attempt to write a readonly database". A healthy check still
  writes nothing. (#162)
- **A Jellyfin address without `http://` or `https://` is named as a wrong address.** An address such as
  `jellyfin:8096` used to be tried three times and then reported as a server that could not be reached. GGTV's
  Jellyfin client now refuses it at once and says what is wrong with it. (#164)

## Known limitations

- There is no Settings screen yet; it will show any saved value that is no longer used (#51).
- There is no screen to enter the Jellyfin address or API key yet; both come with the setup wizard (#52).
- Back up `ggtv.key` with the `ggtv.db*` files once it exists; the README's "Back up and restore" section says how.
- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
