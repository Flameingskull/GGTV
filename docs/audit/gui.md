# Function audit: gui

> Audited 2026-12-22 against 0.1.11-2. Files read in full: 6 of 6.
> Results: 20 Proved, 5 Read OK, 1 Fails, 1 Gap, 2 Not checked.

## Files

| File | Read in full |
| --- | --- |
| web/src/main.tsx | Yes |
| web/src/App.tsx | Yes |
| web/src/App.test.tsx | Yes |
| web/src/health.ts | Yes |
| web/src/health.test.ts | Yes |
| web/src/styles.css | Yes |

Followed outside the area to settle results (not audited here): web/index.html, server/src/app.ts (`/healthz`, static
serving), server/src/db/settings.ts (`SETTINGS`), .github/scripts/smoke-image.sh.

## Functions

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Open the GUI at `http://<server>:8410/` | The GGTV page is served at the root of port 8410 | server/src/app.ts:72-74 | Proved | app.test.ts "serves index.html at /, keeps /healthz and answers 404 for a missing file"; smoke-image.sh:41 asserts `<title>GGTV` from the built image | |
| The built page renders in a real browser | main.tsx mounts App into `#root` and the page draws | web/src/main.tsx:7-15, web/index.html:10-11 | Not checked | `#root` exists, so the throw at main.tsx:9 can't fire. No test loads the built bundle in a browser: the smoke test reads only the HTML title. Settled by a browser run (e.g. Playwright against the smoke container) asserting the "Server" heading and a result line | |
| Say what GGTV is | Heading GGTV and a description true to the owner's current product direction | web/src/App.tsx:72-76 | Gap | Rendered (App.test.tsx first test), but the text describes only the 2026-11-26 baseline: "GGTV turns what each viewer has started but not finished into channels". Design v2 (approved 2026-12-15) makes that one mode among six (Start fresh, New arrivals, Rewatch, Watchlist, Whole library). Siblings: web/index.html:6, package.json:5. Finding G1 | #174 |
| Check the server on opening the page | One check runs at once and its result is shown | web/src/App.tsx:59-61 | Proved | App.test.tsx "says what GGTV is and shows a healthy server with its version" (loader called once, result shown). StrictMode's dev double effect is absorbed by `running` (App.tsx:45) | |
| Show "Checking the server now." while a check runs | Shown from the start of each check until its result | web/src/App.tsx:49,81 | Proved | App.test.tsx "announces each check and keeps the button focusable while one runs" asserts the status text during the second check | |
| Show a healthy server and its version | "Running, version X." with the release's version | web/src/health.ts:60-61, web/src/App.tsx:82 | Proved | health.test.ts "asks /healthz and reports a healthy server with its version"; App.test.tsx first test. Server body typed by `satisfies Health` (server/src/app.ts:17-21,56) | |
| Explain a server that doesn't answer | "The GGTV server didn't answer. Check that its container is running." | web/src/health.ts:42-45 | Proved | health.test.ts "explains a server that does not answer" | |
| Give up on a server that never answers | After 10 s: "...didn't answer within 10 seconds..." | web/src/health.ts:31-37,45 | Proved | health.test.ts "gives up on a server that never answers, after 10 seconds" (not aborted at 9,999 ms, aborted at 10,000) | |
| Give up on an answer that never finishes arriving | Same 10 s message when the body stalls | web/src/health.ts:48-52 | Proved | health.test.ts "gives up on an answer that never finishes arriving" | |
| Stop the time limit once answered | No stray timer after a result | web/src/health.ts:35-37 | Proved | health.test.ts "stops its time limit once the server has answered" (`getTimerCount() === 0`) | |
| Ask for a fresh answer every time | `/healthz` fetched with `cache: 'no-store'` and an abort signal | web/src/health.ts:29 | Proved | health.test.ts "asks the browser for a fresh answer, with a signal that can stop it" | |
| Explain a database problem | "...running, but it can't use its database in /data." on 503 `database: error` | web/src/health.ts:63-65, server/src/app.ts:44-57 | Proved | health.test.ts "explains a database problem"; server side in app.test.ts | |
| Explain an answer it can't read | "...an answer this page couldn't read (HTTP n)." | web/src/health.ts:53-57 | Proved | health.test.ts "explains an answer it cannot read" (502 HTML) | |
| Explain any other answer | "...reported a problem (HTTP n)." for an empty body, a missing version, a 404 | web/src/health.ts:59,66 | Proved | health.test.ts "treats an empty answer as a problem" and the `it.each` for 200 without version, 404 | |
| Show a problem when the check itself fails | "This page couldn't check the GGTV server. Try again in a moment." | web/src/App.tsx:13,55 | Proved | App.test.tsx "shows a problem when the check itself fails". Only an injected loader can reject: fetchHealth catches every error | |
| Check again | Runs a new check; a fixed server replaces the problem with the result | web/src/App.tsx:44-56,93 | Proved | App.test.tsx "shows the problem, then checks again when asked" (2 calls, alert gone, result shown) | |
| Check again while a check runs | Ignored: never a second check on top | web/src/App.tsx:45-47 | Proved | App.test.tsx "announces each check..." clicks during the check and asserts 2 calls, not 3 | |
| Check again stays focusable and looks unavailable during a check | `aria-disabled`, not `disabled`; dimmed with a progress cursor | web/src/App.tsx:93, web/src/styles.css:67-70 | Proved | App.test.tsx "announces each check..." asserts `aria-disabled` true then false and no `disabled` attribute. The dimmed look is Read OK | |
| Check again when the viewer comes back to the tab | A hidden tab made visible runs a check; hiding it doesn't | web/src/App.tsx:62-66 | Proved | App.test.tsx "says when it checked, and checks again when the viewer comes back to the tab" | |
| Stop listening when the page goes | The visibility listener is removed on unmount | web/src/App.tsx:67 | Proved | Same test: a visibilitychange after unmount makes no call | |
| Say when the check finished | "14:05" today; "Mon 26 Oct, 09:05" earlier; year added in another year; browser's language | web/src/App.tsx:23-35,88-90 | Proved | App.test.tsx "writes the check time the way people read it" (en-GB today, yesterday, 31 Dec 2025; en-US) and the tab test | |
| "Checked at" on a tab that stays on screen past midnight | Gains its day once the check is no longer today | web/src/App.tsx:88-90 | Fails | `formatCheckedAt(checkedAt, now())` runs only on render, and nothing re-renders a visible idle tab. Check at 14:05, leave the tab on screen overnight: at 09:00 next day it still reads "Checked at 14:05." (a time later than now, read as today). Finding F1 | #173 |
| Each state is in the live region | "Checking", the result and the time sit in `role="status"` | web/src/App.tsx:80-91 | Proved | App.test.tsx "announces each check..." asserts the status region's text before and after | |
| What a screen reader actually announces | Each state announced once | web/src/App.tsx:80-87 | Not checked | The problem `<p role="alert">` sits inside the polite `role="status"` region; nested live regions can be announced twice or once depending on the reader. Every tab return also announces "Checking the server now." jsdom has no reader: settled by NVDA/VoiceOver on a problem result and a tab return | |
| Colours for healthy and problem, light and dark | Green healthy, red problem, readable in both schemes | web/src/styles.css:2-6,48-54 | Read OK | `light-dark()` pairs; contrast on default canvases about 5:1 or better. Without `light-dark()` (before Chrome 123, Firefox 120, Safari 17.5) the `var()` is invalid at computed time and the text inherits the scheme's colour: still readable. `.note` at 0.8 opacity stays above 4.5:1 | |
| Layout on a narrow or wide window | Readable at phone width and on a wide monitor | web/src/styles.css:20-24 | Read OK | 42rem max width, 1.25rem side padding, no fixed widths | |
| The note on what this release does | True for the release it ships in | web/src/App.tsx:97-100 | Read OK | True for 0.1.11: no Jellyfin connection or channel is reachable by a person (spike routes only behind `GGTV_SPIKE=1`). Release-specific text with nothing tying it to a version: must be rewritten by the build that ships the Jellyfin connection | |
| No hidden settings (standing rule 4) | Every setting shown with its default, explanation and reset | web/src/App.tsx (no settings view), server/src/db/settings.ts:17-42 | Read OK | Three settings are defined in the store, but no route serves them and nothing reads them (`getSetting`/`listSettings` have no caller outside tests), so none has an effect a person could miss. The settings view is due with the first route that uses one | |
| The real page uses the real server and clock | `<App />` with no props checks `/healthz` and reads the system clock | web/src/App.tsx:15-17,38, web/src/main.tsx:13 | Read OK | Defaults `fetchHealth` and `systemClock` are stable module functions, so `check` is created once. Tests always inject, so the join is read, not driven | |
