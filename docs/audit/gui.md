# Function audit: gui

> No full audit yet: rows from build gates only.
> Build gate 0.1.1: 18 functions checked.
> Audited 2026-11-27 against 0.1.1. Files read in full: 6 of 6.
> Results: 10 Proved, 4 Read OK, 1 Fails, 2 Gap, 1 Not checked.

## Files

| File | Read in full |
| --- | --- |
| web/src/main.tsx | Yes |
| web/src/App.tsx | Yes |
| web/src/App.test.tsx | Yes |
| web/src/health.ts | Yes |
| web/src/health.test.ts | Yes |
| web/src/styles.css | Yes |

## Functions

| Function | Expected | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| Open the GUI at `http://<server>:8410/` | The GGTV page is served at the root of port 8410 | server/src/app.ts:35, server/src/config.ts:22, Dockerfile:33 | Proved | smoke-image.sh:88 (image serves `<title>GGTV` at `/`); app.test.ts "serves index.html at /, keeps /healthz and answers 404 for a missing file". Bundle assets rendering in a browser not driven (see Not checked row) | |
| Say what GGTV is | Heading GGTV and the one-paragraph description | web/src/App.tsx:28-32 | Proved | App.test.tsx "says what GGTV is and shows a healthy server with its version" | |
| Check the server on opening the page | One check runs at once and its result is shown | web/src/App.tsx:17-24 | Proved | App.test.tsx first test (loader called once, result shown). Default wiring `loadHealth = fetchHealth` read, not driven | |
| Show "Checking the server now." while a check runs | Shown from the start of a check until its result | web/src/App.tsx:18,35 | Read OK | Set on every check; replaced by the result. Not asserted by any test | |
| Show a healthy server and its version | "Running, version X." with the release's version | web/src/health.ts:36-37, web/src/App.tsx:36 | Proved | health.test.ts "asks /healthz and reports a healthy server with its version"; App.test.tsx first test. Version traced: build.yml VERSION, ci-build.sh:48 `--build-arg VERSION`, Dockerfile:21,27 `GGTV_VERSION`, config.ts:21, app.ts:31 | |
| Explain a server that doesn't answer | "The GGTV server didn't answer. Check that its container is running." | web/src/health.ts:21-25 | Proved | health.test.ts "explains a server that does not answer"; App.test.tsx "shows the problem, then checks again when asked" | |
| Explain a database problem | "...running, but it can't use its database in /data." on a 503 with `database: error` | web/src/health.ts:39-41, server/src/app.ts:24-33 | Proved | health.test.ts "explains a database problem"; app.test.ts "answers 503 when the database is not available" | |
| Explain an answer it can't read | "...an answer this page couldn't read (HTTP n)." | web/src/health.ts:27-34 | Proved | health.test.ts "explains an answer it cannot read" | |
| Explain any other answer | "...reported a problem (HTTP n)." | web/src/health.ts:42 | Proved | health.test.ts "treats an empty answer as a problem" | |
| Show a problem when the check itself fails | "This page couldn't check the GGTV server. Try again in a moment." | web/src/App.tsx:11,19 | Proved | App.test.tsx "shows a problem when the check itself fails" (only an injected loader can reject: fetchHealth catches every error) | |
| Check again | Runs a new check; a fixed server replaces the problem with the result | web/src/App.tsx:42-44 | Proved | App.test.tsx "shows the problem, then checks again when asked" (2 calls, alert gone, result shown) | |
| Check again is unavailable while a check runs | Disabled during a check, enabled after | web/src/App.tsx:42 | Read OK | `disabled={status.kind === 'checking'}`; only one check can be in flight. Not asserted by any test | |
| A check that never answers | Gives up within seconds and says the server didn't answer | web/src/health.ts:19-25, web/src/App.tsx:17-20,42 | Fails | No timeout or abort: a frozen server (`docker pause`) or hung route leaves "Checking the server now." and a disabled Check again until the browser gives up. Gate finding F1 (low) | #11 (fix round in 0.1.1's gate) |
| How fresh the shown status is | The result says when it was checked and refreshes when the person returns | web/src/App.tsx:4,22-24,36 | Gap | One check on open, no time shown, no re-check on return: a tab left open says "Running" after the server stops. Gate finding F2 (low) | #11 (fix round in 0.1.1's gate) |
| Screen-reader announcement of a check | "Checking" and the result are announced | web/src/App.tsx:35-41 | Gap | Only the problem paragraph is a live region (`role="alert"`); a healthy result after Check again is silent. Gate finding F3 (low) | #11 (fix round in 0.1.1's gate) |
| Colours for a healthy server and a problem, light and dark | Green for healthy, red for a problem, readable in both schemes | web/src/styles.css:2-6,43-49 | Read OK | `light-dark()` pairs; contrast on default backgrounds about 5:1 or better. Browsers without `light-dark()` (before Chrome 123, Firefox 120, Safari 17.5) show inherited text colour: the message still reads | |
| The note on what this release does | True for the release it ships in | web/src/App.tsx:46-49 | Read OK | Accurate for 0.1.1. Release-specific text: must be rewritten when the Jellyfin connection ships | |
| Keyboard focus after pressing Check again | Focus stays on the button | web/src/App.tsx:42 | Not checked | The focused button is disabled during the check, which some browsers turn into focus loss. jsdom doesn't model it; needs a real-browser run | |
