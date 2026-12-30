# Code audit: jellyfin-client

> No full audit yet: rows from build gates only.
> Build gate 0.1.2: 66 functions checked.
> Build gate 0.1.3: 5 functions checked (snapshot 8246395; version.ts, version.test.ts, types.ts read in full).
> Build gate 0.1.12: 9 functions checked (snapshot ecca6aedbc; http.ts, http.test.ts, items.ts, items.test.ts and
> playlists.ts read in full; streams.ts, parse.ts and the spike callers followed).
> Audited 2026-12-06 against 0.1.2 (build gate, snapshot 5da0142). Files read in full: 27 of 27.
> Results: 24 Verified, 5 Read OK, 3 Defect, 6 Risk, 4 Improve, 1 Not checked.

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

## Checks

| Function, class or concern | Check | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| JellyfinError | Structure | server/src/jellyfin/errors.ts:4 | Read OK | kind, status, endpoint set; message is endpoint plus fixed text, never the body | |
| buildUrl | Logic | server/src/jellyfin/http.ts:57-70 | Verified | http.test.ts "joins lists with commas, skips unset values and keeps a path prefix", "keeps a query the path already carries"; gate 0.1.12: "throws for an address without http:// or https://, and builds one with either" (` HTTP://host:8096 ` still works) | |
| API key only in the Authorization header | Security | server/src/jellyfin/http.ts:59, :138 | Verified | http.test.ts "goes in the Authorization header and never in the address", "is left out of an anonymous call" | |
| Log lines and errors hold no key or query | Security | server/src/jellyfin/http.ts:98, :102, :109 | Verified | http.test.ts "never appears in a log line or an error, even when every attempt fails"; paths logged carry item ids only | |
| request: bounded GET retry, POST and DELETE once | Failure | server/src/jellyfin/http.ts:108 | Verified | http.test.ts "retry" block (5xx retried, 3 attempts max, 4xx not retried, POST/DELETE once, unreachable) | |
| attempt: one timeout per attempt, body included | Concurrency | server/src/jellyfin/http.ts:92 | Verified | http.test.ts "times out an attempt that never answers" | |
| attempt: catch-all classifies every throw as network or timeout | Failure | server/src/jellyfin/http.ts:100 | Risk | A malformed key (TypeError from the header) or a throwing log callback reads as "Jellyfin could not be reached", retried 3 times (F9) | #13 |
| 429 retry and growing retry delay | Tests | server/src/jellyfin/http.ts:120, :131 | Improve | No test drives a 429 or the n x retryDelayMs wait; fakeClient sets retryDelayMs 0 (F10) | #13 |
| getJson, getText, send: empty or non-JSON answers | Failure | server/src/jellyfin/http.ts:151 | Verified | http.test.ts "treats an empty or non-JSON answer to a GET as a contract error", "resolves a send with no body to null" | |
| Invalid base URL, or one without http:// or https:// | Failure | server/src/jellyfin/http.ts:51, 142-149 | Verified | http.test.ts "reports an address that is not a URL as a network error without calling fetch"; gate 0.1.12: "refuses an address without http:// or https://, without calling fetch" (jellyfin:8096, localhost:8096, ftp, a bare IP and empty; GET and POST; exact message; no call, so no retry). Other unusable addresses: next F1 row | #164 |
| fields, fieldsList readers | Logic | server/src/jellyfin/contract.ts:26, :34 | Verified | Every "fails when %s is missing" test, items.test.ts "fails when a relied-on field has the wrong type" | |
| One malformed entry fails a whole list | Failure | server/src/jellyfin/parse.ts:54; sessions.ts:72; live-tv.ts:69; tasks.ts:43 | Risk | objList/fieldsList throw on the first entry missing Name, DeviceId, etc. (F8) | #91 |
| parseUserData, parseUser, parseItem, parseItemsPage | Logic | server/src/jellyfin/parse.ts:8-57 | Verified | items.test.ts getItems full-item toEqual and "fails when" sets; auth.test.ts; watch-state.test.ts | |
| signIn: no API key, password not logged, sent once | Security | server/src/jellyfin/auth.ts:12 | Verified | auth.test.ts "reads the user and their token, and sends the name and password without the API key", "reports a wrong password as an http error with status 401, sent once" | |
| signIn: fixed DeviceId, no sign-out | Lifecycle | server/src/jellyfin/auth.ts:12; http.ts:60 | Risk | Jellyfin logs out earlier tokens of the same user and DeviceId on each sign-in; no logout call exists (F6) | #13 |
| getUsers, getSystemInfo | Logic | server/src/jellyfin/auth.ts:22, :28 | Verified | auth.test.ts getUsers and getSystemInfo blocks | |
| getItems, getNextUp, getEpisodes, getResumeItems | Logic | server/src/jellyfin/items.ts:64-125 | Verified | items.test.ts: URL asserted per call, parse and "fails when" sets for each; gate 0.1.12: re-read, only the fields and the batch check changed | |
| getItems with a long ids list | Performance, logic | server/src/jellyfin/items.ts:68-79 | Verified | Gate 0.1.12: items.test.ts "asks for a long id list in batches of 100 and joins the answers in order" (100, 100, 50) and "refuses a sort, limit or start index with more than 100 ids, sending nothing" (each of the four alone, startIndex 0 included; 101 ids without them send 2 calls; 100 ids with them send 1). The one production caller passes 2 ids and none of them. Was Risk (F7, no batching, #13) | #167 |
| masterPlaylistPath, buildMasterPlaylistUrl | Security | server/src/jellyfin/streams.ts:25, :43 | Verified | streams.test.ts "builds the master.m3u8 address with the session names and never the API key" | |
| variantPaths | Logic | server/src/jellyfin/streams.ts:51 | Verified | streams.test.ts variantPaths block and getMasterPlaylist test; a `../` URI would resolve outside /Videos/{id}, accepted since the source is Jellyfin itself | |
| getMasterPlaylist: text field | Security | server/src/jellyfin/streams.ts:72, :87 | Risk | Returns Jellyfin's playlist verbatim, which carries `api_key=<GGTV key>` (fixture master.m3u8 line 3) (F5) | #13 |
| stopEncoding | Data safety | server/src/jellyfin/streams.ts:94 | Verified | streams.test.ts stopEncoding block (both ids required, sent once, not retried) | |
| markPlayed, markUnplayed, getUserData, saveUserData requests | Data safety | server/src/jellyfin/watch-state.ts:27-68 | Verified | watch-state.test.ts: method, URL, body, sent once, 204 is a contract error | |
| markUnplayed documented as the undo of markPlayed | Data safety | server/src/jellyfin/watch-state.ts:6-8, :37 | Defect | Jellyfin MarkUnplayed zeroes PlayCount and PlaybackPositionTicks and clears LastPlayedDate (F3) | #13 |
| createPlaylist, getPlaylistItems, removePlaylistItems, movePlaylistItem | Logic | server/src/jellyfin/playlists.ts:44-136 | Verified | playlists.test.ts blocks for each (batches of 100, RangeError for bad index, empty sends nothing); gate 0.1.12: only getPlaylistItems changed, its fields (row below) | |
| addPlaylistItems, removePlaylistItems partial failure | Failure | server/src/jellyfin/playlists.ts:72-96 | Defect | Comment says "the error says which call failed"; every batch's error is identical, so the caller can't tell how many landed (F4) | #13 |
| getLiveTvConfiguration, deleteTunerHost, deleteListingProvider | Logic | server/src/jellyfin/live-tv.ts:66, :83, :97 | Verified | live-tv.test.ts getLiveTvConfiguration and delete blocks | |
| addTunerHost, addListingProvider changing an existing entry | Data safety | server/src/jellyfin/live-tv.ts:74-94 | Risk | Jellyfin replaces the stored entry with the posted 4 or 5 fields, dropping the owner's other settings (F2) | #13 |
| getScheduledTasks, startScheduledTask, refreshGuide | Logic | server/src/jellyfin/tasks.ts:42-58 | Verified | tasks.test.ts all blocks | |
| isSupportedVersion, versionParts | Logic | server/src/jellyfin/version.ts:8, :17 | Verified | Gate 0.1.3: version.test.ts "accepts 12.4.0 and every later version" (incl. ` 12.4.0 `, 12.10.0 numeric compare) and "refuses older versions..." (12.3.9 fails the old 10.9 logic; 12.4.0 fails a `>` for `>=`; '12.4', '' and 'unknown' cover the null path). Suffixed versions (12.4.0-rc1) read by their first three numbers. Still no runtime caller; comment names the connection check (#52) as the refuser | #52 |
| Supported from = proven version (12.4.0) | Project rules | server/src/jellyfin/version.ts:1-5; types.ts:1-3 | Verified | Gate 0.1.3: version.test.ts "supports from the proven version, 12.4.0" fails if either constant moves; fixtures recorded from 12.4.0 (fixtures.ts:3, system-info.json Version); types.ts header matches. Was Not checked (10.9 claim) | #90 |
| PROVEN_AGAINST tied to the recorded fixtures | Tests | server/src/jellyfin/version.test.ts:6-9 | Improve | Literal '12.4.0' only; re-recording the fixtures from another version leaves every test green. Assert system-info.json `Version` equals PROVEN_AGAINST; gate 0.1.3 F7 | #90 |
| Live contract test | Tests | server/src/jellyfin/live.test.ts:20 | Read OK | Skipped unless both env values set; GET only; master.m3u8 deliberately not read | |
| Live run against a real server | Tests | server/src/jellyfin/live.test.ts | Not checked | Needs the dev Jellyfin server | |
| fakeFetch, fakeClient, fixtureJson, withoutField | Tests | server/src/jellyfin/testing/fake-fetch.ts:26; fixtures.ts:6 | Read OK | Records every call; 'hang' rejects on abort like real fetch; fixtures cloned per call | |
| Formatting of the area's files | Build | 17 files, see F1 | Defect | `prettier --check` (3.10.1, repo .prettierrc) fails on them at 5da0142, so CI's "format check" step fails (F1) | #79 |
| Shared mutable state in the client | Concurrency | server/src/jellyfin/http.ts:84 | Read OK | No state shared between calls; each attempt has its own signal | |
| Stack conventions (imports, types) | Project rules | server/src/jellyfin/*.ts | Read OK | `.js` relative imports, `import type`, `node:` prefix, no `any`, `!` or ts-ignore; exported signatures typed | |
| Item fields: Overview and Genres plus the caller's, no duplicates | Logic | server/src/jellyfin/items.ts:54, server/src/jellyfin/playlists.ts:67 | Verified | Gate 0.1.12: items.test.ts "adds a caller's fields to Overview and Genres" (all four item reads, with a repeated Genres) and "asks for Overview and Genres when a caller names no fields" (unset and empty list); playlists.test.ts "adds a caller's fields to Overview and Genres". No other read takes `fields` (grep) | #166 |
| headerSafe | Security, logic | server/src/jellyfin/http.ts:73-75 | Verified | Gate 0.1.12: http.test.ts "refuses an API key or version a header cannot carry, ..." (newline, quote, e acute, carriage return at the end) and "refuses a device id or token a header cannot carry, ..."; now also called by db/secrets.ts. http.ts imports only errors.ts, so no import cycle | |
| buildUrl accepts `http://` alone, a login, `?` or `#` | Failure, security | server/src/jellyfin/http.ts:57-62 | Risk | `http://` becomes `http://items/Items`, and the API key goes to that host; a login makes fetch throw, reported as "could not be reached" after 3 attempts; `#` or `?` swallows the path. Only the spike calls the client today and it refuses these first; the settings screen will need the same check; gate 0.1.12 F1 | #183 |
| Field-merging rule written in two files | Structure | server/src/jellyfin/items.ts:54, server/src/jellyfin/playlists.ts:67 | Improve | The same expression twice; #166 was one mistake in both places. One exported `itemFields` helper; gate 0.1.12 F3 | #185 |
| Extra item fields dropped by parseItem | Structure | server/src/jellyfin/parse.ts:26-49, items.ts:16, playlists.ts:29 | Improve | `fields: ['ProviderIds']` is asked for, but parseItem copies a fixed list, so the item lacks it with no error; no caller passes `fields` yet. Say so in both comments; gate 0.1.12 F4 | #185 |
