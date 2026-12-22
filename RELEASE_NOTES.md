## Overview

This release makes the feasibility test mode safe to misconfigure: a mistake in its settings no longer stops GGTV
from starting. It is the first fix under the rule that problems with Jellyfin's connection never stop GGTV. There are
still no channels to create, and no Settings screen.

## Fixed

- **A bad test-mode API key no longer stops GGTV.** A key holding a character an HTTP header can't carry (for example
  one pasted with its quote marks) used to stop GGTV before it started listening, so the container restarted over and
  over. GGTV now starts, its status page and `/healthz` answer, and the test mode reports the key as the problem.
  (#163)
- **A wrong test-mode Jellyfin address is named, not reported as ready.** An address without `http://` or
  `https://` (such as `jellyfin:8096`), one that isn't an address at all, or one copied from the browser with a login,
  a `?` or a `#` used to be logged as "It is ready." and then fail every request. It is now named at start-up, and the
  test mode's three URLs answer 503 saying what to change. An address with a path, such as
  `http://server/jellyfin`, is still accepted. (#163)

## Known limitations

- There is no Settings screen yet; it will show any saved value that is no longer used (#51).
- There is no screen to enter the Jellyfin API key yet; it comes with the setup wizard (#52). Refusing a saved key a
  header can't carry, when it is saved, is tracked in #179.
- Back up `ggtv.key` with the `ggtv.db*` files once it exists; the README's "Back up and restore" section says how.
- GGTV doesn't yet refuse a Jellyfin server older than 12.4.0 when it connects: the connection check that will do
  this is tracked in #52.
- The test mode's stream playlist contains the Jellyfin API key in every segment address, and it answers anyone on
  your network. Use it only with a dedicated key, and turn it off when the test is done (#92).
- If one entry in a list Jellyfin returns is malformed, the whole list is refused for now (#91).
- While the repository is private, run `docker login ghcr.io` (with a GitHub token that can read packages) before the
  first pull.
