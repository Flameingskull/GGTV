# GUI (`web/`)

Added in 0.1.1 (#11). React and Vite, built into `web/dist` and served by the server. The GUI only uses GGTV's own
REST API by relative URL (standing rule 4).

| File | Holds |
| --- | --- |
| `web/package.json` | The `@ggtv/web` workspace: React, Vite, Vitest with jsdom, Testing Library |
| `web/tsconfig.json`, `web/vite.config.ts` | Strict settings; Vite build and the Vitest jsdom environment |
| `web/index.html` | The page shell, title `GGTV` (the smoke test looks for it) |
| `web/src/main.tsx` | Entry: renders `App` |
| `web/src/App.tsx` | The page: what GGTV is, and its Server panel with **Check again**; takes a `loadHealth` prop so tests inject a fake |
| `web/src/health.ts` | `fetchHealth`: calls `/healthz` and turns the answer into one of four messages people read |
| `web/src/styles.css` | The only colours, as `light-dark()` pairs |
| `*.test.ts(x)` beside each | Vitest with Testing Library and `afterEach(cleanup)` |
