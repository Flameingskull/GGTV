# Function audit: jellyfin-client

> No full audit yet: rows from build gates only.
> Audited 2026-12-06 against 0.1.2 (commit 5da0142). Files read in full: 27 of 27.
> Build gate 0.1.2: 49 functions checked.
> Build gate 0.1.3: 3 functions checked.
> Results: 40 Proved, 2 Read OK, 0 Fails, 6 Gap, 2 Not checked.

## Files

| File | Read in full |
| --- | --- |
| server/src/jellyfin/auth.test.ts | Yes |
| server/src/jellyfin/auth.ts | Yes |
| server/src/jellyfin/contract.ts | Yes |
| server/src/jellyfin/errors.ts | Yes |
| server/src/jellyfin/http.test.ts | Yes |
| server/src/jellyfin/http.ts | Yes |
| server/src/jellyfin/items.test.ts | Yes |
| server/src/jellyfin/items.ts | Yes |
| server/src/jellyfin/live-tv.test.ts | Yes |
| server/src/jellyfin/live-tv.ts | Yes |
| server/src/jellyfin/live.test.ts | Yes |
| server/src/jellyfin/parse.ts | Yes |
| server/src/jellyfin/playlists.test.ts | Yes |
| server/src/jellyfin/playlists.ts | Yes |
| server/src/jellyfin/sessions.test.ts | Yes |
| server/src/jellyfin/sessions.ts | Yes |
| server/src/jellyfin/streams.test.ts | Yes |
| server/src/jellyfin/streams.ts | Yes |
| server/src/jellyfin/tasks.test.ts | Yes |
| server/src/jellyfin/tasks.ts | Yes |
| server/src/jellyfin/testing/fake-fetch.ts | Yes |
| server/src/jellyfin/testing/fixtures.ts | Yes |
| server/src/jellyfin/types.ts | Yes |
| server/src/jellyfin/version.test.ts | Yes |
| server/src/jellyfin/version.ts | Yes |
| server/src/jellyfin/watch-state.test.ts | Yes |
| server/src/jellyfin/watch-state.ts | Yes |

## Functions

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| API key sent in the Authorization header only | Key in `Token=` of the MediaBrowser header, never in the URL | server/src/jellyfin/http.ts:59 | Proved | http.test.ts "goes in the Authorization header and never in the address" | |
| API key kept out of logs and errors | No log line, error message or endpoint holds the key or a query string | server/src/jellyfin/http.ts:92 | Proved | http.test.ts "never appears in a log line or an error, even when every attempt fails" | |
| Anonymous call (sign-in) leaves the key out | No `Token=`; body sent as JSON | server/src/jellyfin/http.ts:159 | Proved | http.test.ts "is left out of an anonymous call" | |
| Bounded retry of a GET | 5xx, 429, network and timeout retried, at most 3 attempts | server/src/jellyfin/http.ts:108 | Proved | http.test.ts "retries a GET after a 5xx answer...", "stops after the bounded number of attempts...", "retries an unreachable server..." (429 path Read OK, same branch) | |
| A 4xx answer is not retried | One attempt, http error with the status | server/src/jellyfin/http.ts:131 | Proved | http.test.ts "does not retry a 4xx answer" | |
| POST and DELETE sent once | Never retried | server/src/jellyfin/http.ts:116 | Proved | http.test.ts "never retries a POST or a DELETE" | |
| Timeout per attempt | Abandoned after timeoutMs, kind timeout | server/src/jellyfin/http.ts:93 | Proved | http.test.ts "times out an attempt that never answers" (a body that stalls after headers: Read OK, same signal) | |
| Empty or non-JSON GET answer | Contract error, never an empty result | server/src/jellyfin/http.ts:67 | Proved | http.test.ts "treats an empty or non-JSON answer to a GET as a contract error" | |
| POST/DELETE answer with or without a body | null for no body, parsed JSON otherwise | server/src/jellyfin/http.ts:165 | Proved | http.test.ts "resolves a send with no body to null..." | |
| Server address that isn't a URL | Typed error without calling fetch | server/src/jellyfin/http.ts:111 | Proved | http.test.ts "reports an address that is not a URL as a network error" | |
| buildUrl | Lists joined with commas, unset values skipped, path prefix and existing query kept | server/src/jellyfin/http.ts:48 | Proved | http.test.ts describe "buildUrl" | |
| Contract field readers | A missing or wrong-typed relied-on field is a contract error naming it | server/src/jellyfin/contract.ts:34 | Proved | items.test.ts "fails when a relied-on field has the wrong type" and every "fails when %s is missing" | |
| signIn | Reads user, admin flag and token; wrong password is http 401, sent once | server/src/jellyfin/auth.ts:12 | Proved | auth.test.ts describe "signIn" | |
| Two sign-ins by the same person | Each sign-in keeps its own Jellyfin session | server/src/jellyfin/http.ts:60 | Gap | Fixed `DeviceId="ggtv-server"` for every sign-in; Jellyfin logs out a user's sessions on the same DeviceId at each sign-in. Gate finding F5 | #13 |
| getUsers | Every user with admin flag; none is an empty list | server/src/jellyfin/auth.ts:22 | Proved | auth.test.ts describe "getUsers" | |
| getSystemInfo | Server id, name, version | server/src/jellyfin/auth.ts:28 | Proved | auth.test.ts describe "getSystemInfo" | |
| getItems | Items with metadata and the user's progress; empty and 2,000 items | server/src/jellyfin/items.ts:58 | Proved | items.test.ts describe "getItems" | |
| getNextUp | The user's next episodes, optionally one series | server/src/jellyfin/items.ts:76 | Proved | items.test.ts describe "getNextUp" | |
| getEpisodes | A series' episodes in Jellyfin's order | server/src/jellyfin/items.ts:82 | Proved | items.test.ts describe "getEpisodes" | |
| getResumeItems | Started-but-unfinished items with resume position | server/src/jellyfin/items.ts:91 | Proved | items.test.ts describe "getResumeItems" | |
| Per-user reads without UserData | A read that names a user fails when an item has no UserData | server/src/jellyfin/parse.ts:26 | Gap | `optObj('UserData')` reads a missing block as `userData: null` ("no progress"); NextUp, Episodes, Resume and playlist items don't ask for user data. Gate finding F1 | #13 |
| getLiveTvConfiguration | Every registered tuner and guide; none as empty lists | server/src/jellyfin/live-tv.ts:66 | Proved | live-tv.test.ts describe "getLiveTvConfiguration" | |
| addTunerHost (new) | Registers an M3U tuner, sent once, read back | server/src/jellyfin/live-tv.ts:75 | Proved | live-tv.test.ts "registers an M3U tuner, sent once, and reads it back" | |
| addListingProvider (new) | Registers an XMLTV guide for all tuners, validation opt-in | server/src/jellyfin/live-tv.ts:88 | Proved | live-tv.test.ts describe "addListingProvider" | |
| Change a registered tuner or guide by id | Only the given fields change | server/src/jellyfin/live-tv.ts:75 | Gap | Body carries only Id/Type/Url(/Path); Jellyfin replaces the whole stored entry, resetting the admin's other settings. Gate finding F4 | #13 |
| deleteTunerHost, deleteListingProvider | Remove the one named, sent once; refusal is an http error | server/src/jellyfin/live-tv.ts:83 | Proved | live-tv.test.ts describe "deleteTunerHost and deleteListingProvider" | |
| createPlaylist (request) | Name, first items, user, media type; answers the id | server/src/jellyfin/playlists.ts:45 | Proved | playlists.test.ts describe "createPlaylist" | |
| createPlaylist visibility | A person's mirror playlist is private unless shared | server/src/jellyfin/playlists.ts:46 | Gap | No `IsPublic` sent and no option for it; visibility is the server's default. Gate finding F3 | #13 |
| getPlaylistItems | Entries in order with their playlistItemId; empty playlist | server/src/jellyfin/playlists.ts:58 | Proved | playlists.test.ts describe "getPlaylistItems" | |
| addPlaylistItems | In order, batches of 100, none sends nothing, stops at a failed batch | server/src/jellyfin/playlists.ts:76 | Proved | playlists.test.ts describe "addPlaylistItems" | |
| removePlaylistItems | By entry id, batches of 100, none sends nothing | server/src/jellyfin/playlists.ts:88 | Proved | playlists.test.ts describe "removePlaylistItems" | |
| movePlaylistItem | Moves the entry; refuses a negative or fractional index without calling Jellyfin | server/src/jellyfin/playlists.ts:102 | Proved | playlists.test.ts describe "movePlaylistItem" | |
| getSessions | Who watches what; nothing playing; no user; empty list | server/src/jellyfin/sessions.ts:67 | Proved | sessions.test.ts describe "getSessions" | |
| buildMasterPlaylistUrl | master.m3u8 address with session names, never the key | server/src/jellyfin/streams.ts:43 | Proved | streams.test.ts describe "buildMasterPlaylistUrl" | |
| getMasterPlaylist and variantPaths | Reads HLS, lists stream playlists with any key removed; non-HLS, no stream or absolute address is a contract error | server/src/jellyfin/streams.ts:78 | Proved | streams.test.ts describes "getMasterPlaylist" and "variantPaths" (fixture carries `api_key`, stripped) | |
| stopEncoding | Ends one stream by device and session, sent once; refuses empty ids | server/src/jellyfin/streams.ts:94 | Proved | streams.test.ts describe "stopEncoding" | |
| getScheduledTasks | Every task with state, progress and last result | server/src/jellyfin/tasks.ts:42 | Proved | tasks.test.ts describe "getScheduledTasks" | |
| startScheduledTask | Starts the task, sent once | server/src/jellyfin/tasks.ts:47 | Proved | tasks.test.ts describe "startScheduledTask" | |
| refreshGuide | Finds RefreshGuide by key and starts it; none is a contract error starting nothing | server/src/jellyfin/tasks.ts:52 | Proved | tasks.test.ts describe "refreshGuide" | |
| isSupportedVersion | True for 12.4.0 (SUPPORTED_FROM) and later; false for older versions and text that isn't a version | server/src/jellyfin/version.ts:17 | Proved | version.test.ts describe "isSupportedVersion" (accepts 12.4.0, ' 12.4.0 ', 12.4.1, 12.5.0, 12.10.0, 13.0.0; refuses 12.3.9, 11.99.99, 10.11.0, 10.9.0, '', 'unknown', '12.4'). By hand: 12.10.0 vs floor 12.4.0, major equal, minor 10 > 4, true. A pre-release suffix ('12.4.0-rc1') counts as 12.4.0. Gate 0.1.3 | |
| Supported from Jellyfin 12.4.0 | The supported-from version is one the recorded fixtures prove | server/src/jellyfin/version.ts:4 | Read OK | SUPPORTED_FROM = PROVEN_AGAINST = '12.4.0' (version.test.ts "supports from the proven version"); fixtures.ts header and fixtures/system-info.json say 12.4.0, asserted by auth.test.ts describe "getSystemInfo". No test ties the constant to the fixture's Version field. Gate 0.1.3 (#90) | |
| Older Jellyfin servers refused | A server before 12.4.0 is refused, not left half-working | server/src/jellyfin/version.ts:1-3 | Gap | `isSupportedVersion` and `getSystemInfo` have no caller outside tests (live.test.ts, auth.test.ts); the comment now says the connection check (#52) is to refuse, which isn't built. Gate 0.1.3 finding F3 | #52 |
| markPlayed | Marks played for the user, optional date, sent once; no body is a contract error | server/src/jellyfin/watch-state.ts:27 | Proved | watch-state.test.ts describe "markPlayed" | |
| markUnplayed (request) | DELETE for the user, sent once, reads the user data | server/src/jellyfin/watch-state.ts:38 | Proved | watch-state.test.ts describe "markUnplayed" | |
| Undo of markPlayed | Restores the exact prior progress | server/src/jellyfin/watch-state.ts:37 | Gap | Documented as "the undo of markPlayed", but Jellyfin's mark-unplayed clears play count, position and last-played date; no restore function. Gate finding F2 | #13 |
| getUserData | The user's progress on an item; never watched has no date | server/src/jellyfin/watch-state.ts:44 | Proved | watch-state.test.ts describe "getUserData" | |
| saveUserData | Sends only the parts set, sent once | server/src/jellyfin/watch-state.ts:53 | Proved | watch-state.test.ts describe "saveUserData" | |
| Opt-in live contract test | Runs read-only calls when GGTV_LIVE_URL and GGTV_LIVE_KEY are set; CI skips it | server/src/jellyfin/live.test.ts:20 | Read OK | `describe.skipIf` on either unset; GET calls only, no stream | |
| Live check recorded | Date and client version of a live run on record | server/src/jellyfin/live.test.ts:25 | Not checked | No run record in the gate pack; the console line has no GGTV version (`clientVersion: 'live-test'`). Settled by the saved output of a live run | |
| Writes and streams against a real server | Each POST/DELETE and master.m3u8 behave as the fixtures say | server/src/jellyfin/ | Not checked | Live test is read-only by design; only fixtures prove these. Settled by a recorded manual run on the dev server | |
