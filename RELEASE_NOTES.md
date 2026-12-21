## Overview

This release protects your saved settings against future updates. Nothing changes for a running install yet: there
is still no Settings screen, and there are still no channels to create.

## Improved

- **A saved setting is never dropped silently.** If a later update narrows what a setting allows, or a saved value
  can't be read, GGTV keeps your saved value, falls back to the default, and records the saved value beside it so the
  Settings screen can show it to you. Resetting the setting clears it. The screen that shows this arrives with the
  Settings screen (#51). (#141)
- **Saved setting names are locked.** A test now fails if a future change renames a setting or changes its kind, so
  an update can't lose a saved choice by accident. (#141)

## Known limitations

- There is no Settings screen yet; it will show any saved value that is no longer used (#51).
- There is no screen to enter the Jellyfin API key yet; it comes with the setup wizard (#52).
- Back up `ggtv.key` with the `ggtv.db*` files once it exists; the README's "Back up and restore" section says how.
- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
