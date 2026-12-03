# Browser QA

Run the suite against the production bundle.

```sh
npm ci
npx playwright install chromium firefox webkit
npm run build
npm run lint
npm run typecheck
npm test
npm run test:e2e
```

The suite starts Vite Preview on loopback port 4173. Chromium runs with SwiftShader WebGL flags so the vector map, not its fallback, is tested. The vector map tests need network access to OpenFreeMap and the terrain tiles. One test aborts those requests to exercise the offline overview fallback, and another removes WebGL. Set `MILEMARK_BASE_URL` to test an existing deployment, with a trailing slash for a subdirectory deployment. Set `MILEMARK_BROWSERS=chromium,webkit` to select installed engines. The Chromium project captures the reference screenshots and paint timings.

## Evidence

- `tests/e2e/artifacts/evidence/` contains viewport screenshots and raw performance samples.
- `tests/e2e/artifacts/results.json` contains per-engine assertions and attached axe and page-error results.
- `tests/e2e/artifacts/run/` contains traces and screenshots for failed tests. Open a trace with `npx playwright show-trace path/to/trace.zip`.

## Scope

Browser checks cover path navigation, place card and map pill synchronization, the no-WebGL and offline map fallbacks, the style comparison page, history and reload, day and stop selection, the sticky journey bar and its compact day switch, map controls and markers, reduced motion, keyboard focus, the native photo dialog, the two-column photo wall keeping portrait and landscape shapes, View Transition feature detection, narrow-screen touch navigation, and degraded behavior with missing routes, basemap files, or photos. Automated axe scans use WCAG 2.2 A/AA rule tags on the index and California Coast detail.

Measurements use unthrottled cold-cache Chromium navigations on the local production server with external requests blocked. They are local lab observations and do not measure field Web Vitals or INP.
