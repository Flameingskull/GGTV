# Code audit: feasibility-spike

> No full audit yet: rows from build gates only.
> Build gate 0.1.2: 31 functions checked.
> Audited 2026-12-06 against 0.1.2 (build gate, snapshot 5da0142). Files read in full: 11 of 11 (the area's only files so far).
> Results: 19 Verified, 6 Read OK, 0 Defect, 4 Risk, 0 Improve, 2 Not checked.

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
| readSpikeConfig required settings, trimming, start validation | Logic | server/src/spike/config.ts:33-48 | Verified | config.test.ts "reads every setting, trimmed", "starts at 0 seconds", "names every missing setting and a start that is not a whole number" (-5, 1.5, 'soon') | |
| Jellyfin URL not validated by readSpikeConfig | Failure | server/src/spike/config.ts:42, server/src/jellyfin/http.ts:111-115 | Read OK | A bad URL is not a `problem` (no 503), but every call then fails as JellyfinError 'the Jellyfin address is not a valid URL' and the route answers 502 with that sentence. No test | |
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
| API key in the stitched playlist's segment URLs | Security | server/src/spike/hls.ts:60-76, server/src/spike/routes.ts:103-114 | Risk | Any LAN caller of `/spike/channel.m3u8` (no authentication) reads GGTV's Jellyfin API key in clear; the doc comment's "never reaches a viewer's client" holds only for clients that go through Jellyfin; gate 0.1.2 F2 | #14, #92 |
| renderChannelList and its stream URL | Logic | server/src/spike/m3u.ts:9-12, server/src/spike/routes.ts:84-85 | Verified | routes.test.ts "lists the one channel, pointing at the stream on the address Jellyfin used" (Host header, 4 lines) | |
| Stream URL built from the Host header | Security | server/src/spike/routes.ts:84 | Read OK | A forged Host changes only that caller's own answer; nothing is cached; Node's HTTP parser refuses CR/LF in headers | |
| renderGuide, programmeLines, escapeXml for `&`, `<`, `>`, quotes | Logic, escaping | server/src/spike/xmltv.ts:16-82 | Verified | routes.test.ts "serves XMLTV that parses" with 'Show & Friends' and '<Morning>' through the strict test parser; channel, title, sub-title, desc, episode-num checked | |
| escapeXml and XML 1.0's forbidden characters | Escaping, failure | server/src/spike/xmltv.ts:16-23 | Risk | C0 control characters (other than tab, LF, CR) in a title or overview pass through, which makes the whole guide ill-formed for Jellyfin's XML reader; the test parser doesn't refuse them either; gate 0.1.2 F4 | #14 |
| xmltvTime in UTC | Time | server/src/spike/xmltv.ts:26-28 | Verified | routes.test.ts start '20261127200000 +0000' and stop strings asserted | |
| guideProgrammes: start position taken off episode 1, episode 2 straight after | Logic | server/src/spike/xmltv.ts:31-46 | Verified | routes.test.ts: 50 s - 15 s gives stop 20:00:35, episode 2 20:00:35-20:01:05 | |
| guideProgrammes: no running time | Failure | server/src/spike/xmltv.ts:38-40, server/src/spike/routes.ts:98-100 | Read OK | Throws a sentence naming the episode; the route answers 502 with it. No test | |
| Guide start while watched and while idle | Time | server/src/spike/routes.ts:96, server/src/spike/channel.ts:83-85 | Verified | routes.test.ts "puts the guide at the tune-in while the channel is watched"; idle falls back to the request time (first guide test) | |
| Spike routes: 404 when off, 503 naming problems without calling Jellyfin | Logic | server/src/spike/routes.ts:65-114, server/src/app.ts:68-70 | Verified | routes.test.ts "answers 404 at every spike URL when the spike is off", "answers 503 naming what is missing ... asks Jellyfin nothing" | |
| readEpisodes: an episode Jellyfin doesn't return | Failure | server/src/spike/routes.ts:54-63 | Verified | routes.test.ts "answers 502 naming the episode Jellyfin does not have"; dashed or upper-case ids in `sameId` have no test | |
| logSpikeRequest: time, path, user agent, address; no query, no key | Privacy | server/src/spike/routes.ts:31-39 | Verified | routes.test.ts "logs time, path, user agent and remote address ... never the key" (`probe=1` and the key absent from every log line) | |
| 502 answers carry no key | Security | server/src/spike/routes.ts:98-113, server/src/jellyfin/errors.ts:12-18 | Verified | routes.test.ts "answers 502 ... not.toContain(TEST_API_KEY)"; JellyfinError messages hold method and path only | |
| parseXml test helper | Tests | server/src/spike/testing/xml.ts:25-76 | Verified | xml.test.ts: bare `&`, crossed tags, unclosed tag, text outside the root, duplicate attribute all refused; excluded from the build by tsconfig.build.json | |
| Live behaviour with Jellyfin's M3U tuner and clients | Lifecycle | server/src/spike/* | Not checked | Needs the dev Jellyfin and the client matrix: the spike's own purpose (#15) | |
