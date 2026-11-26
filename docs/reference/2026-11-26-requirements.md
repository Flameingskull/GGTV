Requirements
These four blocks are the acceptance criteria for GGTV. Paste them into Claude Code ahead of any build prompt.
Block 1: TV experience
## TV EXPERIENCE REQUIREMENTS (non-negotiable; every design decision must preserve these)
1. Lineup: numbered channels with names and logos. Channel up/down and number entry work.
2. Guide: a grid showing what's on now and next on every channel, with real series names,
   episode titles, SxxEyy, synopsis and artwork. The guide is truthful: tuning in plays
   exactly what the guide says is on now.
3. Tune in = instant playback. No menus, no "resume or start over?" prompts, no picking
   an episode. Something is simply on.
4. Continuous: episodes roll into each other with no return to a menu. Optional
   between-episode idents ("Up next on Comedy: Series - S02E04"), optional channel logo.
5. Now/next info overlay available while watching.
6. Continuation, not broadcast: a channel only advances while someone watches it. When
   nobody is watching it's frozen, and the guide re-projects from "now". Returning to a
   channel picks up from your true next episode (resume point minus a short configurable
   recap, e.g. 10s).
7. Watching counts: finished episodes are marked played in Jellyfin, and partial ones save a
   resume point. Channel surfing must not mess up watch state: below a minimum time
   watched (e.g. 2 min), nothing gets written.
8. Personal: each viewer's channels reflect their own progress.
9. A channel with nothing left to continue shows as off air (or is hidden), never as an
   error or a black screen.
Block 2: Channel builder
## CHANNEL BUILDER REQUIREMENTS (user-facing; as important as the TV experience)
Users create, edit, duplicate, reorder and delete their own channels through a friendly UI.
No config files, no admin involvement, no restart. Changes take effect immediately.

### Filter rules
A channel's content is defined by rules, combinable with AND / OR groups and NOT (exclude).
Every rule field offers only values that actually exist on the server (pick lists, not
free text), with counts where useful. Fields:
- Specific series (pick list with artwork), plus "always include" / "always exclude" overrides
- Library
- Media type: episodes, movies, and any other video types the server actually has
- Genre, tag, studio / network
- Country of origin (British, US, Japanese, etc.)
- Original language / available audio languages / available subtitle languages
- Content / parental rating
- Production year and decade, first-air-date range
- Community and critic rating
- Episode / movie runtime range
- People: actor, director, writer, creator
- Series status: continuing / ended
- Watch-based: last watched within N days, series progress % (e.g. "over halfway through"),
  date added to the server
- Video properties: resolution, HDR (optional, low priority)
Rules are re-evaluated continuously. A series that newly matches (e.g. you start a new
British drama) joins the channel automatically, and finished series drop off.
The "started content only" principle applies on top of any rules.

### Continuation semantics per media type
- Series: remaining episodes in season/episode order from the true next episode.
- Movies: in-progress movies, and the next unwatched film of any started collection or
  franchise, in collection order (release order by default, custom order respected).
- Any other type: in-progress items only, unless a sensible ordering exists.

### Per-channel settings
Name, channel number, logo (upload, pick from series artwork, or auto-generate), interleave
mode (round_robin / blocks of N / sequential), series rotation order, include specials,
recap seconds, idents on/off, off-air behaviour (hide vs "off air" card), and visibility:
private to me, or shared with the household (if shared, each viewer still gets their own
progress).

### Builder UX
- Live preview while editing: "matches 9 series, 2 movies", the series list with
  artwork, and the first 20 items of the queue in the order they'd air.
- Explain empty results ("0 matches: no started series are Japanese AND Comedy").
- Starter templates (e.g. "British Comedy", "Anime", "Crime Dramas", "All Next Up")
  that users can copy and edit.
- Drag to reorder the lineup and renumber channels. Import/export channels as JSON.
- Content can appear on several channels. Progress is always Jellyfin's single watch
  state, so watching an episode on one channel moves it on everywhere.

### Permissions & safety
Strictly respect each user's Jellyfin library access and parental controls: a channel can
never surface an item the user couldn't open in Jellyfin. Shared channels are filtered per
viewer.

### Metadata reality check (investigate first; report gaps honestly)
Use Jellyfin's own metadata wherever it exists (e.g. ProductionLocations for country).
Where Jellyfin doesn't store a field reliably (e.g. original language), fill it in from
TMDb/TVDB using the item's provider IDs, cache the result, refresh periodically, and allow
manual correction per series in the UI. Report in FINDINGS.md which fields are native,
looked up, or unavailable on my server.
Block 3: Queue engine
## QUEUE ENGINE (pure, unit-tested module, no I/O)
Input: a channel definition (rules + settings per CHANNEL BUILDER REQUIREMENTS), the user's
accessible items with metadata, and the user's watch state. Output: an ordered queue and a
projected schedule (start/end times from "now"), used for both playback and the guide.
Steps: evaluate rules -> keep only started content -> build each item's continuation sequence
(per media type) -> interleave by the channel's mode and rotation order -> project times.
Started = >=1 episode played or in progress, with unplayed episodes remaining. Never
unstarted series. Each series runs in strict season/episode order from the user's true
next episode (an in-progress episode comes first). Season 0 excluded by default.
Interleaving: round_robin (1 each, rotating), blocks(N), or sequential. Default rotation:
most recently watched series first. New episodes of started series slot in automatically.
Must be deterministic (same input = same queue, so the guide is stable) and fast enough to
re-run on every watch-state change for every channel. Fully unit-tested, including rule
logic (AND/OR/NOT), per-type continuation, interleaving, and permission filtering.
Block 4: Clients and media delivery (rewritten for this design)
## CLIENTS AND MEDIA DELIVERY REQUIREMENTS (hard requirements)
Viewing:
- Channels are found, selected, tuned and changed ONLY inside the viewer's client: Jellyfin
  web, Jellyfin desktop apps and third-party Jellyfin clients. Nothing about watching
  happens in any other app or UI.
- Every client with Jellyfin Live TV support shows the channels in its Live TV guide (e.g.
  web, Jellyfin Media Player / Jellyfin Desktop, official Android and Android TV apps,
  Swiftfin, Streamyfin, Moonfin, Jellyfin for Kodi / JellyCon).
- Clients without Live TV (e.g. Infuse, Findroid, Swiftly Player) get each channel as a
  private, auto-updated Jellyfin playlist with the same name and queue order, updated in
  place so the playlist ID never changes. Playback there is native Jellyfin playback.
  Documented honestly as a fallback without a guide.
Media:
- Jellyfin delivers all media. GGTV never stores, transcodes or streams video. It presents
  each channel to Jellyfin as a continuous run of episodes using Jellyfin's own streams,
  and Jellyfin's own transcoding and hardware acceleration settings apply.
GUI:
- The GGTV GUI is for creating and managing channels, configuring GGTV and seeing status
  only. No channel selection, no playback controls.
Verification:
- Keep a client matrix (client x requirement) in the README, filled in from real testing on
  my devices, never from vendor claims. My clients: <list every app + device>.
