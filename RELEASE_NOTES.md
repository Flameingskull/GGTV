## Overview

This release adds the encrypted store for your Jellyfin API key. Nothing changes for a running install yet: no screen
uses the store until the setup wizard arrives, and there are still no channels to create.

## Improved

- **Your Jellyfin API key can be kept encrypted on disk.** GGTV can now store the key encrypted, locked with a key file
  (`ggtv.key`) that each install creates for itself beside its database. The key is never kept in plain text, and a
  missing or damaged key file only means entering the API key again. The setup screens that use it arrive in a later
  release (#52). (#17)
- **One more database update on start-up.** The first start after updating adds an empty table for stored secrets.
  Every existing record is kept, and the data folder gains no `ggtv.key` until a later release saves a key.

## Known limitations

- There is no screen to enter the Jellyfin API key yet; it comes with the setup wizard (#52).
- Back up `ggtv.key` with the `ggtv.db*` files once it exists; the README's "Back up and restore" section says how.
- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
