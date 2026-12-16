# FINDINGS: GGTV feasibility run (#15, build 0.1.3)

Date of the checks: **2026-12-16**. Server: **the dev server, Jellyfin 12.4.0** (`/System/Info` and `/api-docs` both
say 12.4.0; its address and key are kept locally and never written here). Plugins active on it include Jellyfin
Enhanced, Moonfin, Intro Skipper, TMDb, TheTVDB, OMDb, AniDB and AniList. **The Webhook plugin is not installed.** The
server has 6 libraries (Movies 606, TV Shows plus Anime 129 series with 5,192 episodes, Collections 74 box sets, and
two home-video libraries with 450 videos) and **one Jellyfin user, an administrator**.

How it was done: every call below was read-only, sent with the key in the `Authorization: MediaBrowser ...` header
(never in a URL), from scripts kept outside the repository. Nothing was created, changed or deleted on the server
except what section 3 names: Jellyfin's own streaming sessions started by reading playlists, ended again with
`DELETE /Videos/ActiveEncodings`. No tuner, listing provider, playlist, policy or user was written.

**What this run could not do:** it played nothing on a device and registered no tuner (a write; the result needs the
owner's devices). Every row that depends on either says so. The stitching approach and the viewer-identity strategy
are therefore **not chosen yet** (see "Choices").

Legend: **Seen** = observed on the server on 2026-12-16. **Read** = read from `/api-docs` only. **Not checked in
0.1.3** = no evidence either way. **Needs the owner's devices** = can't be answered from the API.

## 1. The design's integration table against `/api-docs`

`GET /api-docs/openapi.json` returned OpenAPI 3.0.4, about 3 MB, `info.version` 12.4.0
(`/api-docs/swagger/v1/swagger.json` is 404 on this server). Each row of the design's table ("Jellyfin integration")
was looked up by method and path, then called live where it is a read.

| Design row | In `/api-docs` | Live (2026-12-16) | Difference from the design |
| --- | --- | --- | --- |
| `POST /Users/AuthenticateByName` | Yes. Body: `Username`, `Pw` | Not called: it creates a token and a device (a write) | None |
| `GET /Items` | Yes. Query includes `userId`, `fields`, `filters`, `genres`, `tags`, `studios`, `officialRatings`, `years`, `person`, `personTypes`, `seriesStatus`, `audioLanguages`, `subtitleLanguages`, `minCommunityRating`, `minCriticRating`, `isPlayed`, `isHd`, `is4K`, `sortBy` | Seen: 200 for every query used | `fields` is a fixed list without `OriginalLanguage`, yet items return the field unasked (section 2) |
| `GET /Shows/NextUp` | Yes. Adds `seriesId`, `enableRewatching`, `enableResumable`, `nextUpDateCutoff` | Seen: 200. `enableRewatching=true` gave 86 results against 25 without it, so rewatch (design v2 D2) has a native hook | None |
| `GET /Shows/{seriesId}/Episodes` | Yes. `userId`, `season`, `seasonId`, `startItemId`, `fields` | Seen: 200; items carry `ParentIndexNumber` and `IndexNumber` | None |
| `GET /UserItems/Resume` | Yes | Seen: 200; `UserData` has `PlaybackPositionTicks`, `PlayedPercentage`, `LastPlayedDate`, `PlayCount`, `Played` | None |
| `GET /Videos/{itemId}/master.m3u8` and segment playlists | **No** (only `/Videos/{itemId}/stream`, `stream.{container}`, `subtitles.m3u8`, trickplay `tiles.m3u8`) | Seen: **works**, 200, `application/vnd.apple.mpegurl` (section 3) | Real but undocumented. The spec can't guard it; the contract tests (#13) must keep recorded fixtures |
| `DELETE /Videos/ActiveEncodings` | **No** | Seen: **works**, 204 with `deviceId` and `playSessionId`; 400 with `deviceId` alone | Undocumented. Both parameters are required |
| `POST /UserPlayedItems/{itemId}` | Yes. `userId` and `datePlayed` are query parameters; no body | Not called (write) | None |
| `POST /UserItems/{itemId}/UserData` | Yes. `userId` query; body `UpdateUserItemDataDto` (`PlaybackPositionTicks`, `PlayCount`, `Played`, `LastPlayedDate`, `IsFavorite`, `Likes`, ...) | Not called (write) | None |
| `GET /Sessions` | Yes. Query `controllableByUserId`, `deviceId`, `activeWithinSeconds` | Seen: 200 (section 4) | None |
| `POST /Playlists` | Yes. Query `name`, `ids`, `userId`, `mediaType`; body `CreatePlaylistDto` adds `Users`, `IsPublic` | Not called (write) | Query and body both exist |
| `GET` / `POST` / `DELETE /Playlists/{id}/Items` | Yes. `POST` takes `ids` and `position`. **`DELETE` takes `entryIds`, not item ids** | Not called | `entryIds` are each entry's own id (`PlaylistItemId` from `GET .../Items`) |
| `POST /Playlists/{id}/Items/{itemId}/Move/{newIndex}` | Yes (204) | Not called | Whether `{itemId}` means the entry id: Not checked in 0.1.3 |
| `POST /LiveTv/TunerHosts` | Yes. Body `TunerHostInfo` (`Url`, `Type`, `FriendlyName`, `AllowStreamSharing`, `TunerCount`, `ImportFavoritesOnly`, `IgnoreDts`, ...) | `GET /LiveTv/Info`: Live TV enabled, no tuners. Not called (write) | None |
| `POST /LiveTv/ListingProviders` | Yes. Query `pw`, `validateListings`, `validateLogin`; body `ListingsProviderInfo` | Not called (write) | None |
| `POST /ScheduledTasks/Running/{taskId}` | Yes (204) | `GET /ScheduledTasks`: "Refresh Guide" exists (key `RefreshGuide`, idle). Not started | `taskId` is the task's `Id`; find it by key `RefreshGuide` |
| Webhook plugin to `POST /hooks/jellyfin` | Not applicable (Jellyfin sends it) | `GET /Plugins`: **the Webhook plugin is not installed** | The webhook check (#52) and change events (#44) can't be exercised on the dev server until it is installed |

Not in the table but needed later: `GET /Items/Filters2` (pick lists for genres, tags, audio and subtitle languages),
`GET /Studios`, `GET /Persons`, `GET /Years`, `GET /Localization/Countries`, and `GET /Users` with
`Policy.EnabledChannels`, `EnableAllChannels`, `BlockedChannels`, `EnableLiveTvAccess` (risk R5).

## 2. Block 2 rule fields: native, looked up or unavailable

Measured from real items (`GET /Items` with `fields=Genres,Tags,Studios,People,ProductionLocations,OriginalTitle,
ProviderIds,DateCreated,MediaStreams,MediaSources,SeriesStudio`). Samples: all 129 series, 150 random movies of 606,
150 random episodes of 5,192. Percentages are the share of the sample with a value.

| Rule field (requirements, Block 2) | Verdict | Evidence |
| --- | --- | --- |
| Specific series (pick list with artwork) | **Native** | 129 series, each with image tags |
| Library | **Native** | 6 libraries from `GET /Library/VirtualFolders`; `parentId` filter on `/Items` |
| Media type | **Native** | Movie 606, Episode 5,192, Series 129, BoxSet 74, Video 450 |
| Genre | **Native** | Series 98%, movies 98%, episodes 61% (use the series' genres) |
| Tag | **Native, series and movies only** | Series 95%, movies 82%, episodes 0% (episodes take their series' tags) |
| Studio / network | **Native** | Series 98%, movies 87%; episodes carry `SeriesStudio`. `/Studios` lists 1,019 |
| Country of origin | **Movies native; series not** | Movies: `ProductionLocations` 95%. Series: **1%**. Series country needs a look-up (no TMDb key, owner 2026-11-26) or a manual override |
| Original language | **Native** | `OriginalLanguage` on series 98% and movies 96% (codes such as `en`, `ja`, `zh`, `ko`; one non-standard `cn` seen). **This contradicts the design's risk row.** Returned by default though not in the `fields` list |
| Available audio languages | **Native from streams** | Audio stream `Language` on movies 71%, episodes 91% (some `und`). Series: derive from episodes |
| Available subtitle languages | **Native from streams** | Subtitle `Language` on movies 40%, episodes 65%. Same derivation |
| Content / parental rating | **Native, with gaps** | `OfficialRating` series 86%, movies 64%, episodes 0% (inherit the series) |
| Production year, decade | **Native** | `ProductionYear` series 98%, movies 98%, episodes 81% |
| First-air-date range | **Native** | `PremiereDate` series 98%, movies 98%, episodes 81%; series `EndDate` 98% |
| Community rating | **Native** | Series 97%, movies 97%, episodes 59% |
| Critic rating | **Movies only** | Movies 50%, series 0%, episodes 0% |
| Runtime range | **Native** | `RunTimeTicks` movies and episodes 100%, series 75% (an average; use episodes) |
| People: actor, director, writer, creator | **Native, uneven** | Series: Actor 98%, Director 10%, Writer 20%, Creator 40%. Movies: Actor 98%, Director 98%, Writer 91%. `person` and `personTypes` filter `/Items` |
| Series status | **Native** | Continuing / Ended on 98% of series |
| Last watched within N days | **Derived** | Series `UserData` has **no `LastPlayedDate`** (0%); episodes do (66%). Compute from episodes |
| Series progress % | **Native** | Series `UserData.PlayedPercentage` 99%, `UnplayedItemCount` 100%. 26 of 129 series partly watched |
| Date added to the server | **Native** | `DateCreated` 100% on series, movies and episodes |
| Video resolution | **Native** | Video stream `Height` 100% on movies and episodes; `is4K` and `isHd` filters. Series: derive from episodes |
| HDR | **Native** | `VideoRangeType` 100% on movies and episodes |

Not checked in 0.1.3: more than one user (the server has a single administrator, so per-user parental limits, hidden
libraries and each viewer's own progress weren't tested), and whether a TMDb refresh fills series country (a write).

## 3. Stream shape (one episode, Jellyfin 12.4.0)

An episode of about 49 minutes, source mkv, video H.264 1040p SDR, audio E-AC-3 6-channel, requested the way
`server/src/spike/channel.ts` does (`master.m3u8` with `mediaSourceId`, `deviceId`, `playSessionId`,
`videoCodec=h264`, `audioCodec=aac`, `segmentContainer=ts`, key in the `Authorization` header).

- **Master playlist:** 200, one variant: `CODECS="avc1.640028,mp4a.40.2"`, `RESOLUTION=1920x1040`,
  `FRAME-RATE=23.976`, `BANDWIDTH=640000` (far below a real 1040p stream: clients must not trust it).
- **Variant `main.m3u8`:** relative URL from the master. `#EXT-X-PLAYLIST-TYPE:VOD`, `#EXT-X-VERSION:3`,
  `#EXT-X-TARGETDURATION:7`, `#EXT-X-MEDIA-SEQUENCE:0`, `#EXT-X-ENDLIST`, no `#EXT-X-MAP` (MPEG-TS, not fMP4). 495
  segments, **every one 6.006 s**, no discontinuity tags.
- **Segments:** `hls1/main/{n}.ts?...&actualSegmentLengthTicks=60060000`. Segment 0: 200, `video/mp2t`, MPEG-TS sync
  byte first. A cold segment took 230 ms; one mid-episode 503 ms (a seek ahead works).
- **Does any playlist URL carry the key?** **No.** With the key in the header, the master, the variant and the segment
  addresses contain no `api_key` or `ApiKey`. (A comment in `server/src/jellyfin/streams.ts` says Jellyfin puts the key
  in each stream address; on 12.4.0 with header authentication it doesn't. The code strips it if present.)
- **Authorisation:** master and segment with **no key: 401**; segment with the key as a query parameter: 200. Jellyfin
  always needs a key for a segment, so the spike's signed segment URLs are needed for the tuner to read GGTV's
  playlist. Bears on #92: there is no unauthenticated way to have Jellyfin serve a segment.
- **Ending the session:** `DELETE /Videos/ActiveEncodings?deviceId=...&playSessionId=...` returned **204**, 204 again
  on repeat, and **400** with `deviceId` alone. A segment fetched after the stop came back in 26 ms, which looks like a
  cached file and **isn't proof** either way. That the transcode process ended was **not observed**: the API shows no
  transcode job for key-authenticated requests, and the host's process list wasn't available.
- Episode-to-episode behaviour (discontinuity, timestamps restarting at 0) is **Not checked in 0.1.3**.

## 4. Sessions (what `GET /Sessions` shows)

With the stream of section 3 open, `GET /Sessions` returned **one** session, not ours: the API key's own client,
device "Jellyfin Server", the administrator, active, no `NowPlayingItem`, no `TranscodingInfo`. **No session appeared
for our `deviceId`, `playSessionId` or episode.** Fetching HLS with a key creates no entry in `/Sessions`.

A session has `UserId`, `UserName`, `Client`, `DeviceName`, `DeviceId`, `NowPlayingItem`, `PlayState`,
`TranscodingInfo`, `IsActive`, `LastActivityDate` and more (`SessionInfoDto`). So GGTV can learn who watches only from
a **client's own** session, which exists only while a real client plays a channel. Whether a Live TV client's session
shows user, device and channel **Needs the owner's devices**.

## Risk rows of the design ("Risks and open questions")

### R1. The tuner rejects or mishandles stitched HLS, or the discontinuity at episode boundaries

**Not checked in 0.1.3** for the tuner: none was registered and nothing was played. **Needs the owner's devices.**
Seen: Jellyfin's per-episode streams are plain MPEG-TS, 6.006 s segments, H.264/AAC, VOD playlists with an end marker
and no discontinuity tags, so a stitcher must insert `#EXT-X-DISCONTINUITY` between episodes and turn each VOD list
into a live window. Fallback (#16) unchanged.

### R2. Jellyfin ends the session for an episode still in the playlist, or sessions leak

**Partly seen.** The stop call works (204 with `deviceId` and `playSessionId`, repeatable). Not seen: whether the
transcode process ends, whether an idle stream expires and after how long, whether a stopped episode still in the
playlist restarts. Bears on #39.

### R3. Jellyfin requests channel URLs during guide refresh (false tune-ins)

**Not checked in 0.1.3.** Needs a registered tuner and a started Refresh Guide task, both writes. Bears on #33 and #36.

### R4. Jellyfin shares one channel stream between viewers

**Not checked in 0.1.3.** **Needs the owner's devices** (two clients on one channel). Read: `TunerHostInfo` has
`AllowStreamSharing`, so sharing can be set per tuner at registration.

### R5. Live TV channels can't be hidden per user

**Not checked in 0.1.3.** **Needs the owner's devices** (and #98). Read: a user's policy has `EnableLiveTvAccess`,
`EnableAllChannels`, `EnabledChannels` and `BlockedChannels`. Whether each client hides the channel and its programmes
is unproven.

### R6. Sessions doesn't reliably show who is on which channel

**Partly seen** (section 4): key-authenticated HLS creates no session; a client's own session is the only source.
**Needs the owner's devices.** Per-user channels stay the default until then.

### R7. Jellyfin lacks some metadata (original language, country)

**Seen** (section 2). Original language is **present** (98% of series, 96% of movies), so the risk row is wrong for
language. Country is present for movies (95%) and **missing for series (1%)**, so series country needs enrichment
(#61) or a manual override. Critic rating exists for movies only.

### R8. A mirror playlist changing during playback interrupts it

**Not checked in 0.1.3.** **Needs the owner's devices** (Findroid playing a mirror while it is edited) and playlist
writes. Read: removal is by `entryIds`.

### R9. A Jellyfin upgrade changes the API

**Seen.** The server runs 12.4.0, the version the client was proved against and now its supported-from version
(#90). `master.m3u8` and `DELETE /Videos/ActiveEncodings`, both used by GGTV, are **absent from `/api-docs`**, so the
spec can't guard them: contract tests must run on recorded fixtures and the opt-in live test.

## Client matrix

Every cell is **owner to fill**: play the spike channel on the device and give yes or no, a short note, the client's
version and the date.

| Client | Tunes the channel | Plays across the episode boundary | Guide shows now and next | Channel up / down and number entry | Shows as this user in Sessions |
| --- | --- | --- | --- | --- | --- |
| Jellyfin web (Live TV) | Owner to fill | Owner to fill | Owner to fill | Owner to fill | Owner to fill |
| Jellyfin desktop (Live TV) | Owner to fill | Owner to fill | Owner to fill | Owner to fill | Owner to fill |
| Android TV (Live TV) | Owner to fill | Owner to fill | Owner to fill | Owner to fill | Owner to fill |
| Android (Live TV) | Owner to fill | Owner to fill | Owner to fill | Owner to fill | Owner to fill |
| Streamyfin (Live TV) | Owner to fill | Owner to fill | Owner to fill | Owner to fill | Owner to fill |
| Moonfin (Live TV) | Owner to fill | Owner to fill | Owner to fill | Owner to fill | Owner to fill |
| Findroid (mirror playlist) | n/a | Owner to fill (also edit the playlist while it plays: R8) | n/a | n/a | Owner to fill |

## Choices

- **Stitching approach (stitched HLS or the byte-joined fallback):** not chosen yet: needs the device rows.
- **Default viewer-identity strategy:** not chosen yet: needs the device rows. Until then the design's default,
  per-user channels, stands.

## Design v2

(Empty: results of #98, #99 and #100 go here.)
