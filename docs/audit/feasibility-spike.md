# Function audit: feasibility-spike

> Audited 2026-12-22 against 0.1.11-2. Files read in full: 11 of 11.
> Build gate 0.1.11: 6 functions checked. Gate finding F1 is in the build's gate findings; line references in
> routes.ts (+11) and config.ts (+10) refreshed for rows whose code moved but didn't change.
> Results: 33 Proved, 8 Read OK, 3 Fails, 4 Gap, 2 Not checked.

Callers and callees followed outside the area (read, not audited here): `server/src/app.ts`, `server/src/index.ts`,
`server/src/config.ts` (spike wiring), `server/src/jellyfin/http.ts`, `server/src/jellyfin/streams.ts`,
`server/src/jellyfin/items.ts`, `docs/FINDINGS.md` sections 3 and "Client matrix". Finding ids (F1 to F7) are this
audit's; the audit's end step files them and replaces `(F<n>, to file)` with the issue number.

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

## Functions

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Spike off by default | The three /spike/ URLs answer 404 on a normal install | server/src/spike/config.ts:29-31, server/src/index.ts:22, server/src/app.ts:68-70 | Proved | routes.test.ts:103 (buildApp without spike, 404 at all three); config.test.ts:18-23 (`loadConfig({}).spike` null) | |
| Spike switch value | Only GGTV_SPIKE=1 turns it on; 0 and true don't | server/src/spike/config.ts:30 | Proved | config.test.ts:18-23 | |
| Spike settings read | URL, key, user, both episodes and start read and trimmed | server/src/spike/config.ts:33-38, 53-60 | Proved | config.test.ts:25-35 | |
| Ids copied with dashes or capitals | Written as Jellyfin does: 32 lower-case hex digits | server/src/spike/config.ts:35, routes.ts:50-52 | Proved | config.test.ts:56-66; routes.test.ts:380-399 drives the stream with such ids | |
| Start position default | 0 seconds when GGTV_SPIKE_START_SECONDS is empty | server/src/spike/config.ts:38 | Proved | config.test.ts:37-39 | |
| Missing or bad settings named | One sentence per missing setting; -5, 1.5 and "soon" refused, start falls back to 0 | server/src/spike/config.ts:36-42 | Proved | config.test.ts:41-54 (exact list, so an empty key or URL gets only "is not set": the #163 checks skip ''). Gate 0.1.11 | |
| API key holding a character a header can't carry | Named as a problem; spike URLs answer 503; the rest of GGTV keeps running | server/src/spike/config.ts:49-52, routes.ts:69-79, jellyfin/http.ts:63-66, 94-96 | Proved | Same character class as headerSafe on the same trimmed key, so any key readSpikeConfig accepts the client accepts; with a problem the client is never built. routes.test.ts:415-428 ('"abc"', real client path: buildApp resolves, 503 at all three URLs) and 430-437 ('café-key'). Gate 0.1.11 | #163 |
| Jellyfin URL that isn't an http(s) address | Named as a problem at start-up | server/src/spike/config.ts:45-48 | Proved | canParse plus protocol: 'jellyfin:8096', 'ftp://...' named (routes.test.ts:415-437); '192.168.1.5:8096', 'http://' and a bad port fail canParse, read only. An address with ? or # is not covered: next row. Gate 0.1.11 | #163 |
| Jellyfin URL pasted with a page path and ? or # | Named as a problem at start-up, like any bad address (#163) | server/src/spike/config.ts:45-48, jellyfin/http.ts:52-61 | Fails | 'http://jellyfin:8096/web/#/home.html' passes the check, start-up says "It is ready.", and buildUrl puts '/Items' inside the fragment, so Jellyfin is asked GET /web/?... and the guide and stream answer 502 about Jellyfin's answer, not the address. Gate 0.1.11 F1 | #163 (gate 0.1.11 F1) |
| Spike URLs while not ready | Each answers 503 naming every problem, asks Jellyfin nothing, and GGTV keeps running | server/src/spike/routes.ts:68-79, app.ts:68-70, index.ts:23-25 | Proved | routes.test.ts:112-123 (fake client: no call), 415-428 (no client given: buildApp resolves). index.ts's listen after it is read only. Gate 0.1.11 | #163 |
| Start-up warning | Says where the spike is, that its playlist hands out the key, and whether it is ready | server/src/spike/config.ts:68-75, index.ts:24-26 | Proved | config.test.ts:74-82 (text); routes.test.ts:418 (names both #163 problems); the warn call at index.ts:25 is read only. Gate 0.1.11 | |
| GET /spike/channels.m3u | One channel (tvg-id, name, number 901) pointing at the stream on the host Jellyfin used | server/src/spike/routes.ts:90-97, m3u.ts:9-12 | Proved | routes.test.ts:126-144, every line and the content type | |
| GET /spike/guide.xml | Well-formed XMLTV: the channel, then episode 1 and episode 2 | server/src/spike/routes.ts:99-113, xmltv.ts:84-95 | Proved | routes.test.ts:147-178, parsed by the strict reader | |
| Guide text escaping | & < > " ' escaped in titles and descriptions | server/src/spike/xmltv.ts:22-31 | Proved | routes.test.ts:147 ('Example Show & Friends', 'The First <Morning>') | |
| Guide drops characters XML forbids | A control character or lone surrogate in an overview doesn't break the guide | server/src/spike/xmltv.ts:18-25 | Proved | routes.test.ts:366-378 | |
| Guide episode number | xmltv_ns season-1.episode-1.; left out when either is missing or 0 | server/src/spike/xmltv.ts:74-78 | Proved | routes.test.ts:164-175 ('0.4.', '0.5.'); the left-out branch is read only | |
| Guide title for an episode or a film | Series name as title and episode name as sub-title; a film's own name, no sub-title | server/src/spike/xmltv.ts:66-70 | Read OK | Episode branch tested (routes.test.ts:164); film branch (seriesName null) read only | |
| Guide names a missing episode | 502 "Jellyfin has no episode N (id) for this user." | server/src/spike/routes.ts:54-63, 110-112 | Proved | routes.test.ts:180-188 | |
| Guide episode without a running time | 502 naming the episode | server/src/spike/xmltv.ts:51-53, routes.ts:110-112 | Read OK | guideProgrammes throws; the route answers 502 with the reason. No test | |
| Guide while watched follows the stream | Episode 1 lasts its stitched segments, so the guide changes episode where the stream does | server/src/spike/xmltv.ts:54, channel.ts:91-106, routes.ts:107-108 | Proved | routes.test.ts:343-363 (stop +40 s = 4 stitched segments) | |
| Guide while no one is tuned in | From the request time, running times, less the start for episode 1 | server/src/spike/xmltv.ts:49-58, routes.ts:108 | Proved | routes.test.ts:147-175, routes.test.ts:355-361 | |
| Guide and stream agree in Jellyfin | What Jellyfin's guide says is on is what a tuned-in viewer sees | server/src/spike/routes.ts:108, channel.ts:73-76, hls.ts:82-88 | Gap | An idle guide is anchored at the moment it is read; every tune-in starts at the start position at the moment of tuning in. They agree only if Jellyfin re-reads the guide after the tune-in, and nothing tells the tester to. Bears on the client matrix's "Guide shows now and next". F2 | #171 |
| Start past the end of episode 1: guide | Same answer as the stream: 502 naming GGTV_SPIKE_START_SECONDS | server/src/spike/xmltv.ts:54-55 | Fails | `Math.max(0, ...)` turns a negative length into a zero-length episode 1 and answers 200, while the stream answers 502. F3 | #169 |
| Same user rule on guide and stream | Both are built only from episodes the configured user can see | server/src/spike/routes.ts:54-63 vs channel.ts:27-52 | Fails | The guide asks /Items for GGTV_SPIKE_USER_ID; the stream reads master.m3u8 with the API key and no user. An episode the user can't see: guide 502, stream 200. F4 | #170 |
| GET /spike/channel.m3u8 stitched order | Episode 1 from the start position, #EXT-X-DISCONTINUITY, then episode 2, all Jellyfin segments | server/src/spike/routes.ts:115-126, channel.ts:27-58, hls.ts:89-125 | Proved | routes.test.ts:192-227 asserts every line | |
| Stream answer headers | application/vnd.apple.mpegurl, no-cache | server/src/spike/routes.ts:122 | Proved | routes.test.ts:203-204 | |
| Jellyfin playlist reads carry the key in the header only | master.m3u8 and main.m3u8 fetched with Token in Authorization, never in the URL; deviceId and per-episode playSessionId sent | server/src/spike/channel.ts:33-42, jellyfin/streams.ts:77-87, jellyfin/http.ts:163-173 | Proved | routes.test.ts:229-251 | |
| Segment URL signing | Resolved under /Videos/{id}/, path prefix kept, old key replaced by ApiKey, other hosts refused | server/src/spike/hls.ts:70-80 | Proved | hls.test.ts:55-70 | |
| Segment key reaches only Jellyfin | The API key never reaches a client | server/src/spike/hls.ts:63-80, routes.ts:115-126 | Gap | Any LAN caller of /spike/channel.m3u8 reads the key on every segment. Now warned at start-up (config.ts:68-75); FINDINGS.md section 3 shows Jellyfin needs a key on each segment (#92). Carried from gate 0.1.2 F2. F5 | #92 (from #14, gate 0.1.2 F2) |
| Join point at tune-in | The playing segment sits third from the end, where players join | server/src/spike/hls.ts:89-105 | Proved | hls.test.ts:73-88; routes.test.ts:197-199 | |
| Live window moves with the clock | Media and discontinuity sequences count what has left; up to 6 segments | server/src/spike/hls.ts:96-120 | Proved | hls.test.ts:90-109; routes.test.ts:255-275 | |
| Discontinuity leaves the window | Discontinuity sequence goes up by one and the tag is no longer written | server/src/spike/hls.ts:98-103, 115-118 | Proved | hls.test.ts:104-107 (+75 s: DSN 1, no tag) | |
| Target duration | Whole seconds, at least every segment's length | server/src/spike/hls.ts:106 | Read OK | ceil of the longest segment: 6.006 s segments (FINDINGS.md section 3) give 7, as Jellyfin's own. Tests use 10 s only | |
| Past the end of both episodes | Last segment kept, #EXT-X-ENDLIST | server/src/spike/hls.ts:92, 121-123 | Proved | hls.test.ts:111-124 | |
| Idle reset | After 60 s without a stream request, a new tune-in from the start with new Jellyfin sessions | server/src/spike/channel.ts:12, 70-77 | Proved | routes.test.ts:255-275 (8 calls, new playSessionId) | |
| Guide requests don't keep a tune-in alive | Only stream requests count as watching | server/src/spike/channel.ts:77, 89, 93 | Read OK | lastRequestAt is set only in playlist(); startedAt and episodeSeconds only read it | |
| Simultaneous first requests | Share one Jellyfin read | server/src/spike/channel.ts:73-76 | Read OK | tuneIn is set before the await, so a second request reuses the promise. No test | |
| Jellyfin refuses | 502 with the reason and no key; the next request tries again | server/src/spike/channel.ts:78-86, routes.ts:120-125 | Proved | routes.test.ts:286-302 | |
| Guide while the tune-in's read failed | Falls back to running times | server/src/spike/channel.ts:96-105 | Read OK | The rejected read is caught and null returned; the stream request that started it reports the failure. No test | |
| Start past the end of episode 1: stream | 502 naming GGTV_SPIKE_START_SECONDS | server/src/spike/channel.ts:43-46 | Proved | routes.test.ts:304-310 | |
| Clock moves back (time sync) | No crash, no negative window | server/src/spike/channel.ts:73, 79, hls.ts:92 | Read OK | A negative position keeps segment 0 playing; all times are UTC milliseconds, so a clock change (BST) does nothing | |
| Read Jellyfin's media playlist | Segments with durations, CRLF accepted; non-HLS, empty or durationless refused | server/src/spike/hls.ts:31-52 | Proved | hls.test.ts:28-42 | |
| Start at a position | Keep from the segment playing at the start; none past the end | server/src/spike/hls.ts:55-61 | Proved | hls.test.ts:44-53 | |
| Spike request log | One line per request: time, path without query, user agent, remote address; no key | server/src/spike/routes.ts:31-39 | Proved | routes.test.ts:313-341 | |
| Jellyfin call log lines | Each Jellyfin call logged by path and status, no query or key | server/src/spike/routes.ts:80-87, jellyfin/http.ts:125, 129, 134 | Read OK | The real client logs `jellyfin <METHOD path> <status>` with the query cut; tests use the fake client | |
| Strict XML reader for the guide tests | Refuses what Jellyfin couldn't read: bare &, misnested or unclosed tags, text outside the root, repeated attributes, forbidden characters | server/src/spike/testing/xml.ts:31-85 | Proved | xml.test.ts:6-32 | |
| Stitched channel through Jellyfin's tuner and clients | Jellyfin takes the M3U and XMLTV, segments with ApiKey play, playback crosses the discontinuity, players keep up | server/src/spike/ (whole) | Not checked | Needs the dev Jellyfin and devices: FINDINGS.md client matrix is all "Owner to fill"; R1 and R3 not checked | |
| Jellyfin transcodes after an idle reset | Old streaming sessions end | server/src/spike/channel.ts:73-75 | Not checked | Each tune-in opens two sessions and never calls stopEncoding (jellyfin/streams.ts:93-98); whether Jellyfin ends them is FINDINGS.md R2, not observed | |
| Owner can set up and run the spike test | Steps to turn it on and register its URLs in Jellyfin, where a person reads | README.md, docs/FINDINGS.md | Gap | No file outside the code names GGTV_SPIKE or the three URLs (docs/plans and RELEASE_NOTES.md not searched: barred during the audit). The client matrix asks the owner to "play the spike channel". F6 | #171 |
| Spike settings shown (rule 4, no hidden settings) | Every setting shown with its default, explanation and reset, or an owner-recorded exception | server/src/spike/config.ts:1-3 | Gap | Environment-only; config.ts calls this "a deliberate, temporary exception", but no owner decision in CLAUDE.md records it. Owner decision. F7 | #172 |
