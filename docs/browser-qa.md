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

The suite starts Vite Preview on loopback port 4173. Chromium runs with SwiftShader WebGL flags so the vector map, not its fallback, is tested. The vector map tests need network access to OpenFreeMap and the terrain tiles. One test aborts those requests to exercise the offline overview fallback, and another removes WebGL. Set `ATLAS_BASE_URL` to test an existing deployment, with a trailing slash for a subdirectory deployment. Set `ATLAS_BROWSERS=chromium,webkit` to select installed engines. The Chromium project captures the reference screenshots and paint timings.

## Evidence

- `tests/e2e/artifacts/evidence/` contains viewport screenshots and raw performance samples.
- `tests/e2e/artifacts/results.json` contains per-engine assertions and attached axe and page-error results.
- `tests/e2e/artifacts/run/` contains traces and screenshots for failed tests. Open a trace with `npx playwright show-trace path/to/trace.zip`.

## Scope

Browser checks cover the index order switch (newest first by default, oldest and longest, kept across a visit and a reload, cards gliding in a view transition or simply moving with reduced motion, and fitting at 320 pixels), path navigation, place card and map pill synchronization, the no-WebGL and offline map fallbacks, the style comparison page, history and reload, day and stop selection, the sticky journey bar and its compact day switch, map controls and markers, reduced motion, keyboard focus, the native photo dialog, the two-column photo wall keeping portrait and landscape shapes, View Transition feature detection, narrow-screen touch navigation, and degraded behavior with missing routes, basemap files, or photos. Automated axe scans use WCAG 2.2 A/AA rule tags on the index and California Coast detail.

Measurements use unthrottled cold-cache Chromium navigations on the local production server with external requests blocked. They are local lab observations and do not measure field Web Vitals or INP.

Private-photo checks cover trips without a collection, the Ctrl or ⌘ + K shortcut that shows the hidden section and hides and locks it again, from the password field and the lightbox too (not with Shift or Alt held, and with its rise and fade only when motion is welcome), wrong passwords, load failures and retry, unlock and relock, object URL revocation, lightbox navigation, and preserving the selected route and unlocked photos through a language change. Password-link checks start from the index and from deep links with a test `?pwd=`. They confirm that the parameter stays in the address and in every atlas link through map selections, day and stop links, Escape, a new tab, trip paging, the index, Back and Forward, and reload. Other query parameters and the fragment stay on load but are dropped by navigation. The album opens without typing and without taking focus from the journey title. Requests to other sites carry the password in neither the URL nor the referrer. Lock again and the shortcut hold the password back until **Unlock** or the shortcut opens the album again. A wrong link password is not retried by itself. Without a password, atlas links carry no query and the section stays hidden. Automated tests use an encrypted stand-in collection with a test password. A smoke test against the production build uses the shared password and the published Sedona collection.

`tests/e2e/photo-layout.pw.mjs` checks the photo dialog and the password form with bounding boxes. It runs from 1440×900 down to a 320×568 phone, in both orientations, and on a touch-emulated phone. It serves its own sealed stand-in collection from a loopback Vite server: a panorama, a tall strip, a small image, an image with no measured size, and captions of different lengths. The checks confirm that previous, next and close keep the same viewport positions for every photograph, and that the photograph stays whole, unscaled and uncovered. They also cover keyboard and focus, dismissal from the dark ground, reduced motion, axe on the open dialog, and the one-row form in English and Chinese. Screenshots are written beside each test's output. Run it with `npx playwright test --config tests/e2e/playwright.config.mjs photo-layout`.
