# Code audit: gui

> No full audit yet: rows from build gates only.
> Build gate 0.1.1: 7 functions checked.
> Audited 2026-11-27 against 0.1.1. Files read in full: 6 of 6.
> Results: 4 Verified, 8 Read OK, 1 Defect, 2 Risk, 3 Improve, 1 Not checked.

## Files

| File | Read in full |
| --- | --- |
| web/src/App.tsx | Yes |
| web/src/App.test.tsx | Yes |
| web/src/health.ts | Yes |
| web/src/health.test.ts | Yes |
| web/src/main.tsx | Yes |
| web/src/styles.css | Yes |

## Checks

| Function, class or concern | Check | Where | Result | Evidence | Issue |
| --- | --- | --- | --- | --- | --- |
| App status states | Logic | web/src/App.tsx:14 | Verified | App.test.tsx "says what GGTV is and shows a healthy server with its version", "shows the problem, then checks again when asked" | |
| App.check | Concurrency | web/src/App.tsx:17 | Read OK | Button disabled while checking stops overlapping checks; StrictMode dev double-mount sends two identical requests with the same result; setState after unmount is ignored | |
| App.check rejection | Failure | web/src/App.tsx:19 | Verified | App.test.tsx "shows a problem when the check itself fails" | |
| App Server panel announcements and focus | Accessibility | web/src/App.tsx:35 | Defect | Checking and ok messages outside any live region; focused button gets `disabled`, focus drops to body (gate 0.1.1 F2) | #11 (fix round in 0.1.1's gate) |
| App one-time check | Lifecycle | web/src/App.tsx:22 | Improve | Checked once on mount; an open tab shows "Running" after the server stops (gate 0.1.1 F3) | #11 (fix round in 0.1.1's gate) |
| App rendering of server text | Security | web/src/App.tsx:36 | Read OK | version and message rendered as React text (escaped), no raw HTML | |
| App project rules | Project rules | web/src/App.tsx:13 | Read OK | Own API only, no channel selection or playback, full sentences, colours via classes | |
| fetchHealth outcome mapping | Logic | web/src/health.ts:19 | Verified | health.test.ts five tests (healthy, database, no answer, unreadable, empty) | |
| fetchHealth network and body errors | Failure | web/src/health.ts:21 | Verified | health.test.ts "explains a server that does not answer", "explains an answer it cannot read" | |
| fetchHealth time limit | Concurrency | web/src/health.ts:19 | Risk | No timeout; a server that accepts but never answers leaves the panel on "Checking" with the button disabled (gate 0.1.1 F1) | #11 (fix round in 0.1.1's gate) |
| fetchHealth input handling | Security | web/src/health.ts:35 | Read OK | `unknown` narrowed; only a typeof-checked string is used; same-origin root path | |
| /healthz contract (Health vs HealthBody) | Structure | web/src/health.ts:13 | Improve | Duplicated with server/src/app.ts:13; a server rename passes every test (gate 0.1.1 F6) | #11 (fix round in 0.1.1's gate) |
| main.tsx entry | Failure | web/src/main.tsx:7 | Read OK | Missing #root throws a clear error; StrictMode only affects dev | |
| styles.css colours and contrast | Project rules | web/src/styles.css:2 | Read OK | Only colour file; #1a7f37 on white about 5.1:1, #b42318 about 6.6:1, dark pairs higher | |
| styles.css light-dark() support | Platform lifecycle | web/src/styles.css:4 | Risk | Colours and panel border drop to unset in browsers without light-dark() (gate 0.1.1 F4) | #71 |
| App.test.tsx can fail | Tests | web/src/App.test.tsx:8 | Read OK | Each test asserts visible outcome and call count; cleanup per test; no time dependence | |
| health.test.ts can fail | Tests | web/src/health.test.ts:8 | Read OK | Asserts exact results and the URL asked | |
| Untested branches | Tests | web/src/App.test.tsx:8 | Improve | Checking text, disabled button, 200 without version, non-2xx without database untested (gate 0.1.1 F5) | #11 (fix round in 0.1.1's gate) |
| Real-browser rendering and screen readers | Accessibility | web/src/App.tsx:26 | Not checked | Needs a device and browser with a screen reader | |
