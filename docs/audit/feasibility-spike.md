# Function audit: feasibility-spike

> No full audit yet: rows from build gates only.
> Build gate 0.1.2: 32 functions checked.
> Audited 2026-12-06 against 0.1.2. Files read in full: 11 of 11 (build gate scope).
> Results: 23 Proved, 5 Read OK, 1 Fails, 1 Gap, 2 Not checked.

## Files

| File | Read in full |
| --- | --- |
| server/src/spike/channel.ts | Yes |
| server/src/spike/config.ts | Yes |
| server/src/spike/config.test.ts | Yes |
| server/src/spike/hls.ts | Yes |
| server/src/spike/hls.test.ts | Yes |
| server/src/spike/m3u.ts | Yes |
| server/src/spike/routes.ts | Yes |
| server/src/spike/routes.test.ts | Yes |
| server/src/spike/testing/xml.ts | Yes |
| server/src/spike/testing/xml.test.ts | Yes |
| server/src/spike/xmltv.ts | Yes |

## Functions

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Spike off by default | /spike/channels.m3u, /spike/guide.xml and /spike/channel.m3u8 answer 404 | server/src/spike/config.ts:29, server/src/index.ts:20, server/src/app.ts:68 | Proved | routes.test.ts:80 (buildApp with no spike, 404 at all three); config.test.ts:18 (`loadConfig({}).spike` is null). index.ts:20 passes undefined for null, read | |
| Spike switch value | Only GGTV_SPIKE=1 turns it on; 0 and true don't | server/src/spike/config.ts:30 | Proved | config.test.ts:18 | |
| Spike settings read | URL, key, user, both episodes and start read and trimmed | server/src/spike/config.ts:33-48 | Proved | config.test.ts:25 | |
| Start position default | 0 seconds when GGTV_SPIKE_START_SECONDS is empty | server/src/spike/config.ts:36 | Proved | config.test.ts:37 | |
| Missing or bad settings named | One sentence per missing setting; -5, 1.5 and "soon" refused | server/src/spike/config.ts:34-40 | Proved | config.test.ts:41 | |
| Spike on without its settings | 503 naming every problem at all three URLs; Jellyfin not asked | server/src/spike/routes.ts:77-110 | Proved | routes.test.ts:89 | |
| Jellyfin URL set but not a URL | 502 saying the address isn't a valid URL | server/src/jellyfin/http.ts:111-115 to server/src/spike/routes.ts:98,111 | Read OK | buildUrl's throw becomes a JellyfinError that the guide and stream routes turn into 502 with the reason. config.ts checks only that it is set. No test | |
| GET /spike/channels.m3u | M3U with one channel (tvg-id, name, number 901) pointing at the stream on the host Jellyfin used | server/src/spike/routes.ts:79-86, server/src/spike/m3u.ts:9 | Proved | routes.test.ts:104 asserts every line and the content type | |
| GET /spike/guide.xml | Well-formed XMLTV: the channel, episode 1 less the start position, then episode 2 | server/src/spike/routes.ts:88-101, server/src/spike/xmltv.ts:31-82 | Proved | routes.test.ts:120 parses it with the strict reader (xml.test.ts:7, xml.test.ts:17) and asserts times and fields | |
| Guide text escaping | & and < in names are escaped | server/src/spike/xmltv.ts:16 | Proved | routes.test.ts:120 ('Example Show & Friends', 'The First <Morning>') | |
| Guide episode number | xmltv_ns season-1.episode-1.; left out when season or episode is missing or 0 | server/src/spike/xmltv.ts:61-65 | Proved | routes.test.ts:120 ('0.4.', '0.5.'). The left-out branch (specials, season 0) is read only | |
| Guide names a missing episode | 502 "Jellyfin has no episode N (id) for this user." | server/src/spike/routes.ts:54-63 | Proved | routes.test.ts:145 | |
| Guide episode without a running time | 502 naming the episode | server/src/spike/xmltv.ts:38-40 | Read OK | guideProgrammes throws, routes.ts:99 answers 502 with the reason. No test | |
| Guide matches ids copied with dashes or capitals | The episode is still found | server/src/spike/routes.ts:50-52 | Read OK | sameId strips dashes and lower-cases both. No test | |
| Guide times | From the tune-in while watched, otherwise from now | server/src/spike/routes.ts:96, server/src/spike/channel.ts:83-85 | Proved | routes.test.ts:234 (watched), routes.test.ts:120 (not watched: start equals the clock) | |
| Guide episode change matches the stream | The guide's episode 1 stop equals the stream's switch to episode 2 | server/src/spike/xmltv.ts:41 vs server/src/spike/hls.ts:52-58 | Fails | Guide subtracts the exact start; the stream starts at the segment playing at it. Test data: stream switches at +40 s (routes.test.ts:157, 214), guide at +35 s (routes.test.ts:132,139). Gap is start mod segment length, up to about 6 s. Gate 0.1.2 F3 | #14 (gate 0.1.2 F3) |
| GET /spike/channel.m3u8 stitched order | Episode 1 from the start position, #EXT-X-DISCONTINUITY, then episode 2, all Jellyfin segment URLs | server/src/spike/routes.ts:103-114, server/src/spike/channel.ts:22-53 | Proved | routes.test.ts:157 asserts every line; hls.test.ts:73 | |
| Jellyfin playlist reads carry the key in the header only | master.m3u8 and main.m3u8 fetched with Token in Authorization, never in the URL | server/src/spike/channel.ts:29-37, server/src/jellyfin/http.ts:155 | Proved | routes.test.ts:188 (paths, deviceId, playSessionId, segmentContainer, header, no key or Jellyfin's api_key in URLs) | |
| Segment URL signing | Resolved under /Videos/{id}/, path prefix kept, old key replaced by ApiKey, other hosts refused | server/src/spike/hls.ts:66-76 | Proved | hls.test.ts:56, hls.test.ts:65 | |
| Segment URLs reach only Jellyfin | The API key in the playlist never reaches a client | server/src/spike/routes.ts:103-114, server/src/spike/hls.ts:66-76 | Gap | No access check: any LAN caller of /spike/channel.m3u8 reads the key on every segment (design :142, :212 say it never reaches a client). The log test (routes.test.ts:271) covers only the log. Gate 0.1.2 F2 | #14 (gate 0.1.2 F2) |
| Live window moves with the clock | Media and discontinuity sequences count what left; window of 6 segments | server/src/spike/hls.ts:83-118 | Proved | routes.test.ts:214 (+40 s), hls.test.ts:97 | |
| Past the end of both episodes | Last segment and #EXT-X-ENDLIST | server/src/spike/hls.ts:86-89,114-116 | Proved | hls.test.ts:107 | |
| Idle reset | After 60 s without a request, a new tune-in from the start with new Jellyfin sessions | server/src/spike/channel.ts:65-72 | Proved | routes.test.ts:214 (8 calls, new playSessionId) | |
| Simultaneous first requests | Share one Jellyfin read | server/src/spike/channel.ts:66-71 | Read OK | tuneIn is set before the await, so a second request in the same moment reuses the promise. No test | |
| Jellyfin refuses | 502 with the reason, no key in it; the next request tries again | server/src/spike/channel.ts:73-81, server/src/spike/routes.ts:108-113 | Proved | routes.test.ts:243 | |
| Start past the end of episode 1 | 502 naming GGTV_SPIKE_START_SECONDS | server/src/spike/channel.ts:39-41 | Proved | routes.test.ts:261 | |
| Read Jellyfin's media playlist | Segments with durations, CRLF accepted; non-HLS, empty or durationless refused | server/src/spike/hls.ts:28-49 | Proved | hls.test.ts:29, hls.test.ts:37 | |
| Start at a position | Keep from the segment playing at the start; none past the end | server/src/spike/hls.ts:52-58 | Proved | hls.test.ts:47 | |
| Spike request log | One line per request: time, path without query, user agent, remote address; no key | server/src/spike/routes.ts:31-39 | Proved | routes.test.ts:271 | |
| Jellyfin call log lines | Each Jellyfin call logged by path and status, no query or key | server/src/spike/routes.ts:68-75 to server/src/jellyfin/http.ts:98,102 | Read OK | The real client logs `jellyfin <METHOD path> <status>` with the query cut at http.ts:109. Tests use the fake client, whose lines don't reach app.log | |
| Stitched channel through Jellyfin's tuner and clients | Jellyfin accepts the M3U and XMLTV, plays across the discontinuity, players keep up with the window | server/src/spike/ (whole) | Not checked | Needs the dev Jellyfin and the client matrix: #15's live checks | |
| Jellyfin transcodes after an idle reset | Old streaming sessions end | server/src/spike/channel.ts:68-70 | Not checked | Each tune-in opens two transcodes and never calls stopEncoding (jellyfin/streams.ts:94). Whether Jellyfin ends them itself is a #15 live question | |
