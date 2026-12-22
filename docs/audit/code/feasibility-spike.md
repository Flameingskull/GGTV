# Code audit: feasibility-spike

> No full audit yet: rows from build gates only.
> Build gate 0.1.2: 31 functions checked.
> Build gate 0.1.11: 12 functions checked.
> Audited 2026-12-06 against 0.1.2 (build gate, snapshot 5da0142). Files read in full: 11 of 11 (the area's only files so far).
> Gate 0.1.11 (2026-12-22, working tree on ab7a171): config.ts, routes.ts, routes.test.ts and config.test.ts read in full again.
> Results: 23 Verified, 6 Read OK, 0 Defect, 7 Risk, 2 Improve, 2 Not checked.

## Files

| File | Read in full |
| --- | --- |
| server/src/spike/channel.ts | Yes |
| server/src/spike/config.test.ts | Yes |
| server/src/spike/config.ts | Yes |
| server/src/spike/hls.test.ts | Yes |
| server/src/spike/hls.ts | Yes |
| server/src/spike/m3u.ts | Yes |
| server/src/spike/routes.test.ts | Yes |
| server/src/spike/routes.ts | Yes |
| server/src/spike/testing/xml.test.ts | Yes |
| server/src/spike/testing/xml.ts | Yes |
| server/src/spike/xmltv.ts | Yes |

## Checks

| Function, class or concern | Check | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| readSpikeConfig off unless GGTV_SPIKE is exactly '1' | Logic, release safety | server/src/spike/config.ts:29-32 | Verified | config.test.ts "is off unless GGTV_SPIKE is 1" ('0', 'true', unset, and loadConfig({})); the release compose file sets no GGTV_SPIKE | |
| readSpikeConfig required settings, trimming, start validation | Logic | server/src/spike/config.ts:33-42 | Verified | config.test.ts "reads every setting, trimmed", "starts at 0 seconds", "names every missing setting and a start that is not a whole number" (-5, 1.5, 'soon'); gate 0.1.11: the new checks skip an empty address or key, so the missing-settings list is unchanged | |
| readSpikeConfig: the address must parse and be http:// or https:// (#163) | Logic, failure | server/src/spike/config.ts:45-48 | Verified | routes.test.ts "still starts GGTV, and names both mistakes ..." ('jellyfin:8096') and "takes an https:// address ..." ('https://jellyfin.example:8920' passes, 'ftp://jellyfin:8096' named); replaces the 0.1.2 row "Jellyfin URL not validated" | |
| readSpikeConfig: `URL.canParse` short-circuit before `new URL` | Failure, tests | server/src/spike/config.ts:46, server/src/index.ts:8 | Risk | Right today, but no test uses an address that doesn't parse ('192.168.1.10:8096', 'jellyfin 8096'); without the short-circuit `new URL` throws in loadConfig and GGTV doesn't start; gate 0.1.11 F1 | #163 (fixed in its 0.1.11 fix round) |
| readSpikeConfig: address with user name, password, query or fragment | Failure | server/src/spike/config.ts:46, server/src/jellyfin/http.ts:52-61, 120-127 | Risk | 'http://user:pass@host' and 'http://host/?x=1' pass the check and start "ready", then fail every call (undici refuses credentials, reported as "could not be reached"; buildUrl puts the path after the query); gate 0.1.11 F5 | #163 (fixed in its 0.1.11 fix round) |
| readSpikeConfig: the key must be one a header can carry (#163) | Logic, failure | server/src/spike/config.ts:49-52 | Verified | routes.test.ts '"abc"' and 'café-key' each named; 'key-0123' passes; the key is trimmed first (config.ts:33) | |
| readSpikeConfig key regex duplicates headerSafe | Structure | server/src/spike/config.ts:50, server/src/jellyfin/http.ts:64-66 | Improve | Two copies of the rule #163's start-up safety rests on; export headerSafe and call it; gate 0.1.11 F2 | #163 (fixed in its 0.1.11 fix round) |
| spikeStartupWarning names the new problems | Logic | server/src/spike/config.ts:68-75 | Verified | routes.test.ts "still starts GGTV ..." `toContain('It is not ready: ' + both sentences)`; config.test.ts exact sentences for ready and not ready | |
| createSpikeChannel: one read per tune-in, window moves with the injected clock, new sessions after 60 s idle | Logic, time | server/src/spike/channel.ts:60-86 | Verified | routes.test.ts "moves with the clock, keeps Jellyfin playlists while polled, and starts again after a minute idle" (4 calls, then 8, new playSessionId) | |
| createSpikeChannel: concurrent first requests share one read | Concurrency | server/src/spike/channel.ts:67-74 | Read OK | `tuneIn` is set before the first await, so a second request in the same tick awaits the same promise; no test drives two at once | |
| createSpikeChannel: a failed read is discarded and retried | Failure | server/src/spike/channel.ts:73-81 | Verified | routes.test.ts "answers 502 with the reason when Jellyfin refuses, and tries Jellyfin again"; only the current tune-in is cleared (`tuneIn === current`) | |
| readEpisode start past the end of episode 1 | Failure | server/src/spike/channel.ts:38-41 | Verified | routes.test.ts "answers 502 when the start position is past the end of episode 1" | |
| readEpisode passes the configured id unchanged as mediaSourceId | Logic | server/src/spike/channel.ts:28-30, server/src/spike/routes.ts:49-52 | Risk | routes.ts `sameId` accepts ids with dashes or capitals for the guide, but the stream sends the raw text as `mediaSourceId`; gate 0.1.2 F9 | #14 |
| Transcodes started per tune-in are never ended (stopEncoding unused) | Lifecycle | server/src/spike/channel.ts:69 | Not checked | Each tune-in and idle reset opens two new playSessionIds; whether Jellyfin's own idle kill ends the old ones needs a live server (#15's probes) | |
| Worst-case wait for the first playlist | Failure, performance | server/src/spike/channel.ts:49-53, server/src/jellyfin/http.ts:108-136 | Read OK | 4 sequential GETs, each up to 3 attempts of 10 s plus 0.5 s and 1 s waits: about 2 min before a 502 when Jellyfin hangs. Acceptable for a test harness | |
| parseMediaPlaylist | Logic, failure | server/src/spike/hls.ts:28-49 | Verified | hls.test.ts "reads each segment ... CRLF" and "fails on text that is not HLS, ... no segment, ... no duration" | |
| segmentsFrom | Logic | server/src/spike/hls.ts:52-58 | Verified | hls.test.ts boundaries 0, 6 (exactly at an end), 7 and past the end | |
| signedSegmentUrl: origin check, key replaced, path prefix kept | Security | server/src/spike/hls.ts:66-76 | Verified | hls.test.ts "resolves the segment on Jellyfin, keeps a path prefix and replaces any key", "refuses an address on another server" | |
| renderLivePlaylist: MEDIA-SEQUENCE, DISCONTINUITY-SEQUENCE, DISCONTINUITY, ENDLIST | Logic | server/src/spike/hls.ts:83-118 | Verified | hls.test.ts three tests (0, 35, 40, past the end). Hand trace: the tag dropped with segment `first` is counted, so each segment's discontinuity number stays constant across refreshes (RFC 8216 6.2.2) | |
| renderLivePlaylist: TARGETDURATION and empty input | Logic | server/src/spike/hls.ts:99 | Read OK | ceil of the longest segment satisfies RFC 8216 4.3.3.1 and is the same on every refresh; an empty list (`-Infinity`) is unreachable because parseMediaPlaylist and readEpisode throw first | |
| renderLivePlaylist: where the playing segment sits in the window | Logic (HLS clients) | server/src/spike/hls.ts:83-98 | Risk | The playing segment is listed first with 5 future segments after it; HLS clients (ffmpeg `live_start_index` -3, hls.js, AVPlayer) start about 3 target durations before the end, so a tune-in begins about 3 segments after the start position and ahead of the guide; gate 0.1.2 F1 | #14 |
| API key in the stitched playlist's segment URLs | Security | server/src/spike/hls.ts:60-76, server/src/spike/routes.ts:115-126 | Risk | Any LAN caller of `/spike/channel.m3u8` (no authentication) reads GGTV's Jellyfin API key in clear; the doc comment's "never reaches a viewer's client" holds only for clients that go through Jellyfin; gate 0.1.2 F2 | #14, #92 |
| renderChannelList and its stream URL | Logic | server/src/spike/m3u.ts:9-12, server/src/spike/routes.ts:95-96 | Verified | routes.test.ts "lists the one channel, pointing at the stream on the address Jellyfin used" (Host header, 4 lines) | |
| Stream URL built from the Host header | Security | server/src/spike/routes.ts:95 | Read OK | A forged Host changes only that caller's own answer; nothing is cached; Node's HTTP parser refuses CR/LF in headers | |
| renderGuide, programmeLines, escapeXml for `&`, `<`, `>`, quotes | Logic, escaping | server/src/spike/xmltv.ts:16-82 | Verified | routes.test.ts "serves XMLTV that parses" with 'Show & Friends' and '<Morning>' through the strict test parser; channel, title, sub-title, desc, episode-num checked | |
| escapeXml and XML 1.0's forbidden characters | Escaping, failure | server/src/spike/xmltv.ts:16-23 | Risk | C0 control characters (other than tab, LF, CR) in a title or overview pass through, which makes the whole guide ill-formed for Jellyfin's XML reader; the test parser doesn't refuse them either; gate 0.1.2 F4 | #14 |
| xmltvTime in UTC | Time | server/src/spike/xmltv.ts:26-28 | Verified | routes.test.ts start '20261127200000 +0000' and stop strings asserted | |
| guideProgrammes: start position taken off episode 1, episode 2 straight after | Logic | server/src/spike/xmltv.ts:31-46 | Verified | routes.test.ts: 50 s - 15 s gives stop 20:00:35, episode 2 20:00:35-20:01:05 | |
| guideProgrammes: no running time | Failure | server/src/spike/xmltv.ts:38-40, server/src/spike/routes.ts:110-112 | Read OK | Throws a sentence naming the episode; the route answers 502 with it. No test | |
| Guide start while watched and while idle | Time | server/src/spike/routes.ts:108, server/src/spike/channel.ts:83-85 | Verified | routes.test.ts "puts the guide at the tune-in while the channel is watched"; idle falls back to the request time (first guide test) | |
| Spike routes: 404 when off, 503 naming problems without calling Jellyfin | Logic | server/src/spike/routes.ts:65-79, server/src/app.ts:68-70 | Verified | routes.test.ts "answers 404 at every spike URL when the spike is off", "answers 503 naming what is missing ... asks Jellyfin nothing"; gate 0.1.11: 503 is now the early branch for all three SPIKE_PATHS, each request still logged | |
| registerSpikeRoutes: a config with problems never builds the Jellyfin client, so buildApp resolves (#163) | Failure, lifecycle | server/src/spike/routes.ts:69-87, server/src/app.ts:69, server/src/index.ts:23 | Verified | routes.test.ts "still starts GGTV, and names both mistakes ..." calls buildApp with no fake client and key '"abc"': before the change createJellyfinHttp threw (http.ts:94-96) and buildApp rejected | |
| registerSpikeRoutes: `config.problems` checks inside the ready routes | Structure | server/src/spike/routes.ts:92-94, 102-104, 117-119 | Improve | Unreachable since the early return at :78; `notReady` is built for every config; gate 0.1.11 F3 | #163 (fixed in its 0.1.11 fix round) |
| registerSpikeRoutes: what can still throw while building the client | Failure | server/src/spike/routes.ts:80-87, server/src/jellyfin/http.ts:97-99, server/src/config.ts:32 | Read OK | With no problems the key is header-safe (same rule); only a GGTV_VERSION holding `"` or non-ASCII would throw, and the Dockerfile sets it from the build number | |
| #163 config-only test and the file's afterEach | Tests | server/src/spike/routes.test.ts:81-87, 430-437 | Risk | The test opens no database but afterEach calls `db.close()`; run alone (`-t "takes an https"`) `db` is undefined and the test fails; in the full file it re-closes the previous test's database (a no-op); gate 0.1.11 F4 | #163 (fixed in its 0.1.11 fix round) |
| readEpisodes: an episode Jellyfin doesn't return | Failure | server/src/spike/routes.ts:54-63 | Verified | routes.test.ts "answers 502 naming the episode Jellyfin does not have"; dashed or upper-case ids in `sameId` have no test | |
| logSpikeRequest: time, path, user agent, address; no query, no key | Privacy | server/src/spike/routes.ts:31-39 | Verified | routes.test.ts "logs time, path, user agent and remote address ... never the key" (`probe=1` and the key absent from every log line) | |
| 502 answers carry no key | Security | server/src/spike/routes.ts:110-125, server/src/jellyfin/errors.ts:12-18 | Verified | routes.test.ts "answers 502 ... not.toContain(TEST_API_KEY)"; JellyfinError messages hold method and path only | |
| parseXml test helper | Tests | server/src/spike/testing/xml.ts:25-76 | Verified | xml.test.ts: bare `&`, crossed tags, unclosed tag, text outside the root, duplicate attribute all refused; excluded from the build by tsconfig.build.json | |
| Live behaviour with Jellyfin's M3U tuner and clients | Lifecycle | server/src/spike/* | Not checked | Needs the dev Jellyfin and the client matrix: the spike's own purpose (#15) | |
