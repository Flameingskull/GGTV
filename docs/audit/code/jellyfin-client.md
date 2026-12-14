# Code audit: jellyfin-client

> No full audit yet: rows from build gates only.
> Build gate 0.1.2: 66 functions checked.
> Audited 2026-12-06 against 0.1.2 (build gate, snapshot 5da0142). Files read in full: 27 of 27.
> Results: 20 Verified, 5 Read OK, 3 Defect, 6 Risk, 1 Improve, 2 Not checked.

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
| buildUrl | Logic | server/src/jellyfin/http.ts:48 | Verified | http.test.ts "joins lists with commas, skips unset values and keeps a path prefix", "keeps a query the path already carries" | |
| API key only in the Authorization header | Security | server/src/jellyfin/http.ts:59, :138 | Verified | http.test.ts "goes in the Authorization header and never in the address", "is left out of an anonymous call" | |
| Log lines and errors hold no key or query | Security | server/src/jellyfin/http.ts:98, :102, :109 | Verified | http.test.ts "never appears in a log line or an error, even when every attempt fails"; paths logged carry item ids only | |
| request: bounded GET retry, POST and DELETE once | Failure | server/src/jellyfin/http.ts:108 | Verified | http.test.ts "retry" block (5xx retried, 3 attempts max, 4xx not retried, POST/DELETE once, unreachable) | |
| attempt: one timeout per attempt, body included | Concurrency | server/src/jellyfin/http.ts:92 | Verified | http.test.ts "times out an attempt that never answers" | |
| attempt: catch-all classifies every throw as network or timeout | Failure | server/src/jellyfin/http.ts:100 | Risk | A malformed key (TypeError from the header) or a throwing log callback reads as "Jellyfin could not be reached", retried 3 times (F9) | #13 |
| 429 retry and growing retry delay | Tests | server/src/jellyfin/http.ts:120, :131 | Improve | No test drives a 429 or the n x retryDelayMs wait; fakeClient sets retryDelayMs 0 (F10) | #13 |
| getJson, getText, send: empty or non-JSON answers | Failure | server/src/jellyfin/http.ts:151 | Verified | http.test.ts "treats an empty or non-JSON answer to a GET as a contract error", "resolves a send with no body to null" | |
| Invalid base URL | Failure | server/src/jellyfin/http.ts:111 | Verified | http.test.ts "reports an address that is not a URL as a network error without calling fetch" | |
| fields, fieldsList readers | Logic | server/src/jellyfin/contract.ts:26, :34 | Verified | Every "fails when %s is missing" test, items.test.ts "fails when a relied-on field has the wrong type" | |
| One malformed entry fails a whole list | Failure | server/src/jellyfin/parse.ts:54; sessions.ts:72; live-tv.ts:69; tasks.ts:43 | Risk | objList/fieldsList throw on the first entry missing Name, DeviceId, etc. (F8) | #91 |
| parseUserData, parseUser, parseItem, parseItemsPage | Logic | server/src/jellyfin/parse.ts:8-57 | Verified | items.test.ts getItems full-item toEqual and "fails when" sets; auth.test.ts; watch-state.test.ts | |
| signIn: no API key, password not logged, sent once | Security | server/src/jellyfin/auth.ts:12 | Verified | auth.test.ts "reads the user and their token, and sends the name and password without the API key", "reports a wrong password as an http error with status 401, sent once" | |
| signIn: fixed DeviceId, no sign-out | Lifecycle | server/src/jellyfin/auth.ts:12; http.ts:60 | Risk | Jellyfin logs out earlier tokens of the same user and DeviceId on each sign-in; no logout call exists (F6) | #13 |
| getUsers, getSystemInfo | Logic | server/src/jellyfin/auth.ts:22, :28 | Verified | auth.test.ts getUsers and getSystemInfo blocks | |
| getItems, getNextUp, getEpisodes, getResumeItems | Logic | server/src/jellyfin/items.ts:58-97 | Verified | items.test.ts: URL asserted per call, parse and "fails when" sets for each | |
| getItems with a long ids list | Performance | server/src/jellyfin/items.ts:62 | Risk | ids joined into one query with no batching, unlike playlists.ts (F7) | #13 |
| masterPlaylistPath, buildMasterPlaylistUrl | Security | server/src/jellyfin/streams.ts:25, :43 | Verified | streams.test.ts "builds the master.m3u8 address with the session names and never the API key" | |
| variantPaths | Logic | server/src/jellyfin/streams.ts:51 | Verified | streams.test.ts variantPaths block and getMasterPlaylist test; a `../` URI would resolve outside /Videos/{id}, accepted since the source is Jellyfin itself | |
| getMasterPlaylist: text field | Security | server/src/jellyfin/streams.ts:72, :87 | Risk | Returns Jellyfin's playlist verbatim, which carries `api_key=<GGTV key>` (fixture master.m3u8 line 3) (F5) | #13 |
| stopEncoding | Data safety | server/src/jellyfin/streams.ts:94 | Verified | streams.test.ts stopEncoding block (both ids required, sent once, not retried) | |
| markPlayed, markUnplayed, getUserData, saveUserData requests | Data safety | server/src/jellyfin/watch-state.ts:27-68 | Verified | watch-state.test.ts: method, URL, body, sent once, 204 is a contract error | |
| markUnplayed documented as the undo of markPlayed | Data safety | server/src/jellyfin/watch-state.ts:6-8, :37 | Defect | Jellyfin MarkUnplayed zeroes PlayCount and PlaybackPositionTicks and clears LastPlayedDate (F3) | #13 |
| createPlaylist, getPlaylistItems, removePlaylistItems, movePlaylistItem | Logic | server/src/jellyfin/playlists.ts:45-111 | Verified | playlists.test.ts blocks for each (batches of 100, RangeError for bad index, empty sends nothing) | |
| addPlaylistItems, removePlaylistItems partial failure | Failure | server/src/jellyfin/playlists.ts:72-96 | Defect | Comment says "the error says which call failed"; every batch's error is identical, so the caller can't tell how many landed (F4) | #13 |
| getLiveTvConfiguration, deleteTunerHost, deleteListingProvider | Logic | server/src/jellyfin/live-tv.ts:66, :83, :97 | Verified | live-tv.test.ts getLiveTvConfiguration and delete blocks | |
| addTunerHost, addListingProvider changing an existing entry | Data safety | server/src/jellyfin/live-tv.ts:74-94 | Risk | Jellyfin replaces the stored entry with the posted 4 or 5 fields, dropping the owner's other settings (F2) | #13 |
| getScheduledTasks, startScheduledTask, refreshGuide | Logic | server/src/jellyfin/tasks.ts:42-58 | Verified | tasks.test.ts all blocks | |
| isSupportedVersion | Logic | server/src/jellyfin/version.ts:7 | Verified | version.test.ts both tests; no runtime caller yet (only live.test.ts), so "refused rather than half-working" isn't enforced anywhere yet | |
| Supported from Jellyfin 10.9 | Project rules | server/src/jellyfin/version.ts:1; testing/fixtures/ | Not checked | Fixtures are recorded from 12.4.0; 10.9 paths and shapes need a 10.9 server | |
| Live contract test | Tests | server/src/jellyfin/live.test.ts:20 | Read OK | Skipped unless both env values set; GET only; master.m3u8 deliberately not read | |
| Live run against a real server | Tests | server/src/jellyfin/live.test.ts | Not checked | Needs the dev Jellyfin server | |
| fakeFetch, fakeClient, fixtureJson, withoutField | Tests | server/src/jellyfin/testing/fake-fetch.ts:26; fixtures.ts:6 | Read OK | Records every call; 'hang' rejects on abort like real fetch; fixtures cloned per call | |
| Formatting of the area's files | Build | 17 files, see F1 | Defect | `prettier --check` (3.10.1, repo .prettierrc) fails on them at 5da0142, so CI's "format check" step fails (F1) | #79 |
| Shared mutable state in the client | Concurrency | server/src/jellyfin/http.ts:84 | Read OK | No state shared between calls; each attempt has its own signal | |
| Stack conventions (imports, types) | Project rules | server/src/jellyfin/*.ts | Read OK | `.js` relative imports, `import type`, `node:` prefix, no `any`, `!` or ts-ignore; exported signatures typed | |
