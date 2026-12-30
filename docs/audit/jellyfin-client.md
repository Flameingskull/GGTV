# Function audit: jellyfin-client

> Audited 2026-12-22 against 0.1.11-2. Files read in full: 28 of 28.
> Results: 71 Proved, 3 Read OK, 2 Fails, 2 Gap, 4 Not checked.
> Build gate 0.1.12: 14 functions checked.

The client is a library: today only the feasibility spike calls it (`server/src/spike/routes.ts` uses
`createJellyfinHttp` and `getItems`, `server/src/spike/channel.ts` uses `getMasterPlaylist`). A person reaches the
other functions only through features not built yet, so each row judges the function against its own contract and
Jellyfin's, with the data it could meet. "Proved" here means a fake-fetch test drives the function and asserts both the
request sent and the answer read, against answers recorded from Jellyfin 12.4.0; whether a real server accepts each
write is a separate `Not checked` row. The gate rows from 0.1.2 that were `Gap` (UserData not required, no undo, no
`IsPublic`, updates replacing stored settings, one device id for every sign-in) are fixed in this version and are now
`Proved` below.

## Files

| File | Read in full |
| --- | --- |
| server/src/jellyfin/auth.test.ts | Yes |
| server/src/jellyfin/auth.ts | Yes |
| server/src/jellyfin/batches.ts | Yes |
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
| API key sent in the Authorization header only | Key in `Token=` of the MediaBrowser header, never in the address | server/src/jellyfin/http.ts:163 | Proved | http.test.ts "goes in the Authorization header and never in the address" | |
| API key kept out of logs and errors | No log line, error message or endpoint holds the key or a query string | server/src/jellyfin/http.ts:116 | Proved | http.test.ts "never appears in a log line or an error, even when every attempt fails" (a 500 whose body is the key) | |
| Anonymous call (sign-in) leaves the key out | No `Token=`; body sent as JSON with its content type | server/src/jellyfin/http.ts:164 | Proved | http.test.ts "is left out of an anonymous call" | |
| A person's own token sent instead of the key | `accessToken` replaces the API key in `Token=` | server/src/jellyfin/http.ts:164 | Proved | auth.test.ts "ends the session with the token of the person, never the API key, sent once" | |
| Device id per call | `deviceId` replaces `ggtv-server` in the header | server/src/jellyfin/http.ts:166 | Proved | auth.test.ts "sends each sign-in with its own device id, so a second sign-in never ends the first" | |
| Unsafe API key or version refused | A key or version a header can't carry fails at creation, without the key in the error | server/src/jellyfin/http.ts:94 | Proved | http.test.ts "refuses an API key or version a header cannot carry..." (newline, quote, non-ASCII, CR) | |
| Unsafe device id or token refused | Fails before any call | server/src/jellyfin/http.ts:186 | Proved | http.test.ts "refuses a device id or token a header cannot carry, without calling Jellyfin" | |
| Bounded retry of a GET | 5xx, network and timeout retried, at most 3 attempts, then the last error | server/src/jellyfin/http.ts:141 | Proved | http.test.ts "retries a GET after a 5xx answer...", "stops after the bounded number of attempts...", "retries an unreachable server..." | |
| Retry after 429 | A GET answered 429 is retried | server/src/jellyfin/http.ts:156 | Proved | http.test.ts "retries a GET after a 429 answer and returns the next good answer". Retry-After is not read; the waits are 500 ms then 1 s | |
| Longer wait before each retry | Retry n waits n x retryDelayMs | server/src/jellyfin/http.ts:145 | Proved | http.test.ts "waits longer before each retry" (20 ms then 40 ms) | |
| A 4xx answer is not retried | One attempt, http error with the status | server/src/jellyfin/http.ts:156 | Proved | http.test.ts "does not retry a 4xx answer" | |
| POST and DELETE sent once | Never retried | server/src/jellyfin/http.ts:141 | Proved | http.test.ts "never retries a POST or a DELETE" | |
| Timeout per attempt | Abandoned after timeoutMs, kind timeout, message names the time | server/src/jellyfin/http.ts:117 | Proved | http.test.ts "times out an attempt that never answers". The body read is inside the same signal (Read OK) | |
| Empty or non-JSON GET answer | Contract error, never an empty result | server/src/jellyfin/http.ts:76 | Proved | http.test.ts "treats an empty or non-JSON answer to a GET as a contract error" | |
| POST/DELETE answer with or without a body | null for no body, parsed JSON otherwise | server/src/jellyfin/http.ts:197 | Proved | http.test.ts "resolves a send with no body to null and one with JSON to the parsed value" | |
| A log that throws | The call still answers | server/src/jellyfin/http.ts:106 | Proved | http.test.ts "still answers when the log throws" | |
| Server address that isn't a URL | Typed error without calling fetch | server/src/jellyfin/http.ts:145 | Proved | http.test.ts "reports an address that is not a URL as a network error without calling fetch" ('not a url') and, with the message, "refuses an address without http:// or https://, without calling fetch" ('192.168.1.5:8096' and '') | |
| Server address typed without http:// | Refused as an address mistake, without calling Jellyfin and without a retry | server/src/jellyfin/http.ts:60 | Proved | http.test.ts "refuses an address without http:// or https://, without calling fetch" ('jellyfin:8096', 'localhost:8096', 'ftp://host:8096'; a GET and a POST, 0 calls). Fixed in 0.1.12 | #164 |
| Server address with no host, a login, ? or # | Refused as an address mistake, without calling Jellyfin | server/src/jellyfin/http.ts:58 | Fails | The path is joined on before the address is parsed: 'http://' + '/Items' becomes http://items/, and 'http://jellyfin:8096/web/#/home' asks for /web/ on every call, so the person is told "could not be reached" or "not valid JSON". An address with a login is refused by fetch after 3 attempts. The spike checks all of these itself (spike/config.ts:46). Gate 0.1.12 F1 | #183 |
| buildUrl | Lists joined with commas, unset values skipped, path prefix and existing query kept; an address without http or https throws | server/src/jellyfin/http.ts:57 | Proved | http.test.ts describe "buildUrl" | |
| JellyfinError | Kind, status (http only) and endpoint without a query | server/src/jellyfin/errors.ts:4 | Proved | Asserted by kind/status/endpoint in http.test.ts, streams.test.ts "reports a refused stop..." and every contract test | |
| Contract field readers | A missing or wrong-typed relied-on field is a contract error naming it | server/src/jellyfin/contract.ts:34 | Proved | items.test.ts "fails when a relied-on field has the wrong type" and every "fails when %s is missing" | |
| fieldsList | A list answer; a non-list is a contract error | server/src/jellyfin/contract.ts:26 | Proved | auth.test.ts "reads no users as an empty list, and a non-list as a contract error"; sessions.test.ts "fails when the answer is not a list" | |
| idBatches | At most 100 ids per list, in order; none gives none | server/src/jellyfin/batches.ts:8 | Proved | items.test.ts "asks for a long id list in batches of 100..." (100, 100, 50) and "asks for 100 ids in one call..."; playlists.test.ts batch tests | |
| parseItemsPage start index | A missing StartIndex reads as 0 | server/src/jellyfin/parse.ts:60 | Proved | items.test.ts "reads an empty library as no items, and a large one in full" (2,000 items, no StartIndex) | |
| signIn | Reads the user, admin flag and token; name and password in the body, no API key | server/src/jellyfin/auth.ts:14 | Proved | auth.test.ts "reads the user and their token, and sends the name and password without the API key"; password not in any log line | |
| signIn with a wrong password | http error 401, sent once | server/src/jellyfin/auth.ts:23 | Proved | auth.test.ts "reports a wrong password as an http error with status 401, sent once" | |
| signIn without a device id | Refused, nothing sent | server/src/jellyfin/auth.ts:20 | Proved | auth.test.ts "refuses an empty device id without calling Jellyfin" | |
| Two sign-ins by the same person | Each keeps its own Jellyfin session | server/src/jellyfin/auth.ts:26 | Proved | auth.test.ts "sends each sign-in with its own device id..." (0.1.2 gate Gap fixed) | #13 |
| signOut | Ends the person's session with their token, sent once; refusal is an http error | server/src/jellyfin/auth.ts:33 | Proved | auth.test.ts describe "signOut". A token Jellyfin already ended answers 401; a caller must treat that as signed out | |
| getUsers | Every user with the admin flag; none is an empty list | server/src/jellyfin/auth.ts:38 | Proved | auth.test.ts describe "getUsers". Policy.IsDisabled and IsHidden are not read, so a disabled account is listed like any other; matters only to the user picker, not built | |
| getSystemInfo | Server id, name and version | server/src/jellyfin/auth.ts:44 | Proved | auth.test.ts describe "getSystemInfo". /System/Info/Public answers with any key or none, so it can't prove the API key (see F5) | |
| getItems | Items with metadata and the user's progress; empty and 2,000 items | server/src/jellyfin/items.ts:64 | Proved | items.test.ts "reads every item with its metadata...", "reads an empty library as no items, and a large one in full" | |
| getItems with no ids | No items, Jellyfin not asked | server/src/jellyfin/items.ts:65 | Proved | items.test.ts "asks for 100 ids in one call, and answers no ids as no items without asking Jellyfin" | |
| getItems with more than 100 ids | Batches of 100 joined in order, total summed | server/src/jellyfin/items.ts:68 | Proved | items.test.ts "asks for a long id list in batches of 100 and joins the answers in order" | |
| getItems with more than 100 ids and a sort, limit or start | Refused with a RangeError before any call, since each batch would be sorted and limited on its own | server/src/jellyfin/items.ts:69 | Proved | items.test.ts "refuses a sort, limit or start index with more than 100 ids, sending nothing" (sortBy, sortOrder, startIndex 0 and limit each; 100 ids with a sort and a limit still go). Fixed in 0.1.12 | #167 |
| Asking for extra item fields | Extra fields added to Overview and Genres, none twice | server/src/jellyfin/items.ts:54 | Proved | items.test.ts "adds a caller's fields to Overview and Genres" (getItems, getNextUp, getEpisodes, getResumeItems) and "asks for Overview and Genres when a caller names no fields"; playlists.test.ts "adds a caller's fields to Overview and Genres" (playlists.ts:67). Fixed in 0.1.12 | #166 |
| getNextUp | The user's next episodes, optionally one series | server/src/jellyfin/items.ts:97 | Proved | items.test.ts describe "getNextUp" | |
| getEpisodes | A series' episodes in Jellyfin's order | server/src/jellyfin/items.ts:107 | Proved | items.test.ts describe "getEpisodes" | |
| getResumeItems | Started-but-unfinished videos with resume position | server/src/jellyfin/items.ts:117 | Proved | items.test.ts describe "getResumeItems" | |
| Per-user reads require UserData | A read that names a user fails when an item has no progress | server/src/jellyfin/parse.ts:27 | Proved | "fails when Items.0.UserData is missing" in items.test.ts (all four reads) and playlists.test.ts (0.1.2 gate Gap fixed) | #13 |
| Episodes Jellyfin knows of but has no file for | Not listed as playable, or marked so | server/src/jellyfin/items.ts:102 | Not checked | No isMissing filter is sent and LocationType is not read. Whether 12.4.0 lists virtual (missing) episodes when a user has "display missing episodes" on can't be settled from this code. Settled by a live read of /Shows/{id}/Episodes for such a user on the dev server | |
| getLiveTvConfiguration | Every registered tuner and guide; none as empty lists | server/src/jellyfin/live-tv.ts:75 | Proved | live-tv.test.ts describe "getLiveTvConfiguration" | |
| addTunerHost | Registers an M3U tuner, sent once, read back | server/src/jellyfin/live-tv.ts:84 | Proved | live-tv.test.ts describe "addTunerHost" | |
| addListingProvider | Registers an XMLTV guide for every tuner; Jellyfin's check opt-in | server/src/jellyfin/live-tv.ts:97 | Proved | live-tv.test.ts describe "addListingProvider" | |
| Guide limited to GGTV's own tuner | `enableAllTuners: false` covers GGTV's tuner only | server/src/jellyfin/live-tv.ts:100 | Fails | No EnabledTuners can be given or read, so false sends an empty tuner list and Jellyfin uses the guide for no channel; true is the only working value and also applies GGTV's guide to every other tuner. Finding F1 | #165 |
| deleteTunerHost, deleteListingProvider | Remove the one named, sent once; refusal is an http error | server/src/jellyfin/live-tv.ts:92 | Proved | live-tv.test.ts describe "deleteTunerHost and deleteListingProvider" | |
| updateTunerHost | Only the given fields change; dashboard settings stay | server/src/jellyfin/live-tv.ts:132 | Proved | live-tv.test.ts "reads the stored tuner and sends every stored setting back with only the change" (0.1.2 gate Gap fixed) | #13 |
| updateListingProvider | Only the given fields change; mappings and categories stay | server/src/jellyfin/live-tv.ts:148 | Proved | live-tv.test.ts "keeps the stored channel mappings and categories, and changes only the guide address" | |
| Update of an id that isn't registered | Contract error, nothing sent | server/src/jellyfin/live-tv.ts:121 | Proved | live-tv.test.ts "fail with a contract error and send nothing". An id written with dashes or capitals doesn't match Jellyfin's 32 lower-case digits | |
| createPlaylist | Name, first items, user, media type; answers the id; none gives an empty playlist | server/src/jellyfin/playlists.ts:44 | Proved | playlists.test.ts "creates the playlist for the user...", "creates an empty playlist when no items are given", "fails when Id is missing" | |
| createPlaylist visibility | Private to its owner unless asked | server/src/jellyfin/playlists.ts:51 | Proved | playlists.test.ts "creates an empty playlist..." (IsPublic false) and "makes the playlist visible to everyone only when asked" (0.1.2 gate Gap fixed) | #13 |
| getPlaylistItems | Entries in order with their playlistItemId; empty playlist | server/src/jellyfin/playlists.ts:58 | Proved | playlists.test.ts describe "getPlaylistItems" | |
| addPlaylistItems | In order, batches of 100, none sends nothing, stops at a failed batch saying how far it got | server/src/jellyfin/playlists.ts:78 | Proved | playlists.test.ts describe "addPlaylistItems" | |
| removePlaylistItems | By entry id, batches of 100, none sends nothing, failure says how far it got | server/src/jellyfin/playlists.ts:103 | Proved | playlists.test.ts describe "removePlaylistItems" | |
| movePlaylistItem | Moves the entry; refuses a negative or fractional index without calling Jellyfin | server/src/jellyfin/playlists.ts:126 | Proved | playlists.test.ts describe "movePlaylistItem" | |
| Playlist removal and move accepted with GGTV's API key | Jellyfin removes or moves the entry in a person's playlist | server/src/jellyfin/playlists.ts:111 | Not checked | Both send no userId (add sends one). If 12.4.0 checks playlist ownership against the calling user, as Jellyfin's playlist controller has since 10.9, an API-key call names no user and would be refused (403). No fixture or live run covers either write. Settled by a manual run on the dev server: create a playlist for a user, then remove and move an entry with the API key | |
| getSessions | Who watches what; nothing playing; empty list | server/src/jellyfin/sessions.ts:67 | Proved | sessions.test.ts describe "getSessions" | |
| A session no one signed in to | Reads as no user (all-zero id, with or without dashes) | server/src/jellyfin/sessions.ts:55 | Proved | sessions.test.ts "reads no sessions as an empty list, and a session no one signed in to as having no user" | |
| buildMasterPlaylistUrl | master.m3u8 address with session names, never the key | server/src/jellyfin/streams.ts:43 | Proved | streams.test.ts describe "buildMasterPlaylistUrl" | |
| getMasterPlaylist | Reads HLS and lists stream playlists with any key removed; non-HLS is a contract error | server/src/jellyfin/streams.ts:77 | Proved | streams.test.ts describe "getMasterPlaylist" (fixture carries api_key, stripped) | |
| variantPaths | Several streams, CRLF line ends, ApiKey removed; none or an absolute address is a contract error | server/src/jellyfin/streams.ts:51 | Proved | streams.test.ts describe "variantPaths" | |
| stopEncoding | Ends one stream by device and session, sent once; refuses empty ids | server/src/jellyfin/streams.ts:93 | Proved | streams.test.ts describe "stopEncoding" | |
| getScheduledTasks | Every task with state, progress and last result | server/src/jellyfin/tasks.ts:42 | Proved | tasks.test.ts describe "getScheduledTasks" | |
| startScheduledTask | Starts the task, sent once | server/src/jellyfin/tasks.ts:47 | Proved | tasks.test.ts describe "startScheduledTask" | |
| refreshGuide | Finds RefreshGuide by key and starts it; none is a contract error starting nothing | server/src/jellyfin/tasks.ts:52 | Proved | tasks.test.ts describe "refreshGuide" | |
| isSupportedVersion | True for 12.4.0 and later; false for older and for text that isn't a version | server/src/jellyfin/version.ts:17 | Proved | version.test.ts "accepts 12.4.0 and every later version", "refuses older versions and text that is not a version". By hand: 12.10.0, minor 10 > 4, true. '12.4.0-rc1' counts as 12.4.0 | |
| Supported-from tied to the recorded fixtures | SUPPORTED_FROM equals the fixtures' Jellyfin version | server/src/jellyfin/version.ts:4 | Proved | version.test.ts "supports from the proven version, 12.4.0" asserts system-info.json's Version equals PROVEN_AGAINST | |
| Older Jellyfin servers refused | A server before 12.4.0 is refused, not left half-working | server/src/jellyfin/version.ts:1 | Gap | `isSupportedVersion` and `getSystemInfo` have no caller outside tests; the connection check that is to refuse is not built. Finding F5 | #52 |
| markPlayed | Marks played for the user, optional date, sent once; no body is a contract error | server/src/jellyfin/watch-state.ts:27 | Proved | watch-state.test.ts describe "markPlayed" | |
| markUnplayed | DELETE for the user, sent once, reads the user data | server/src/jellyfin/watch-state.ts:41 | Proved | watch-state.test.ts describe "markUnplayed" | |
| getUserData | The user's progress on an item; never watched has no date | server/src/jellyfin/watch-state.ts:47 | Proved | watch-state.test.ts describe "getUserData" | |
| saveUserData | Sends only the parts set, sent once | server/src/jellyfin/watch-state.ts:56 | Proved | watch-state.test.ts describe "saveUserData" | |
| restoreUserData, earlier date present | One write puts back position, played, count and date | server/src/jellyfin/watch-state.ts:81 | Proved | watch-state.test.ts "puts back the earlier position, played state, play count and date in one write" (0.1.2 gate Gap fixed) | #13 |
| restoreUserData, no earlier date | Marks unplayed first, then saves; never sends a null date | server/src/jellyfin/watch-state.ts:87 | Proved | watch-state.test.ts "clears the date by marking the item unplayed first when it had none..." | |
| restoreUserData cut off between its two writes | Item left never watched; calling again finishes the undo | server/src/jellyfin/watch-state.ts:79 | Read OK | Followed by hand: the second call repeats markUnplayed (no change) and the save. No test fails the second write and repeats the call | |
| Opt-in live contract test | Read-only calls when GGTV_LIVE_URL and GGTV_LIVE_KEY are set; CI skips it | server/src/jellyfin/live.test.ts:20 | Read OK | `describe.skipIf` on either unset; GET calls only, no stream | |
| Live check recorded | Date and client version of a live run on record | server/src/jellyfin/live.test.ts:30 | Not checked | The console line names the date and Jellyfin's version but not GGTV's (`clientVersion: 'live-test'`); no saved run was in scope. Settled by the saved output of a live run | |
| Writes and streams against a real server | Each POST/DELETE and master.m3u8 behaves as the fixtures say | server/src/jellyfin/ | Not checked | The live test is read-only by design; fake-fetch tests prove the client's side only. Settled by a recorded manual run on the dev server | |
| fakeFetch and fakeClient | Record each call; answer status, JSON, text, hang (aborts on the timeout) or unreachable | server/src/jellyfin/testing/fake-fetch.ts:26 | Read OK | Followed: 204 has no body, 'hang' rejects only on abort, headers lower-cased. Left out of the build (tsconfig.build.json excludes src/**/testing/**) | |
| fixtureJson and withoutField | A fresh copy each call; a copy without one dotted field | server/src/jellyfin/testing/fixtures.ts:11 | Proved | Every "fails when %s is missing" test depends on it and asserts the named field | |
| Design v2 source modes the client can serve | Rewatch (D2), Likes and New arrivals (D1) readable through the client | server/src/jellyfin/items.ts:92 | Gap | getNextUp sends no enableRewatching; UserData.Likes and DateCreated are not read into JellyfinItem. Finding F6 | #168 |
