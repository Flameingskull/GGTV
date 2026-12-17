## Overview

A maintenance release. GGTV's automated checks now build and test on exactly the Node.js version the image runs, and
the development workflow guards its own settings more tightly. Nothing changes for a running install, and there are
still no channels to create.

## Improved

- **Checks run on the image's own Node.js version.** Every check and release build now installs Node.js 22.23.5, the
  version the GGTV image ships, read from one `.nvmrc` file, so a test pass means the same Node.js the image runs.
  A future Node.js update changes the image and that file together. (#94)

## Internal

- **The coding workflow protects its own settings.** If an automated coding run changes one of the workflow's
  protected files (its permissions, its instructions or the repository's git settings), the run now fails and the
  file is put back. (#134)

## Known limitations

- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
