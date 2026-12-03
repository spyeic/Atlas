# Modern Web Guidance audit

Reviewed the integrated production build on December 1, 2026. The target is Baseline Widely Available, with newer features gated by capability. The installed GoogleChrome skill and CLI supplied the same-document transitions and motion guides. The review covered the trip index, detail, selected day and stop, photo dialog and persistent Leaflet map.

| Area | Finding and verification |
| --- | --- |
| Navigation | A single hash change could start two native transitions. The router now compares the intended location before committing, skips obsolete transitions and handles skipped-transition promises. Chromium and WebKit passed history, deep link, reload and selection tests. The direct-update fallback passed with the API removed. |
| Motion and input | Reduced-motion mode bypasses animated camera travel and native page transitions. Keyboard tests covered map panning, leaving map focus, route selection, dialog opening and dismissal. |
| Speech labels | Route badges originally omitted their visible number from the accessible name. The corrected number and title passed targeted axe checks. The WCAG-tagged axe scans on index and detail passed in both tested engines. Manual screen-reader testing remains outstanding. |
| Layout | Chromium screenshots cover all six requested viewports plus 1024×768 and 320×568. Touch-emulated navigation fits the narrow viewport in both tested engines. |
| Resilience | Unknown trip URLs, unavailable map assets and failed cover loads retained navigable content in the browser checks. Local map assets and hash URLs support static hosting. |
| Performance | Three unthrottled cold local Chromium measurements per view gave median LCP of 84 ms on the index and 68 ms on detail, with median CLS of 0.018 and 0.023. Initial transfers were 2.27 MB and 2.63 MB. Detailed relief is the principal cost of keeping the overview independent of a tile service. Production network and device timings may differ. |
| Engineering | TypeScript, ESLint, production build and seven Vitest cases passed. Playwright recorded 19 passes across Chromium and WebKit, with one Chromium-only evidence collection skipped on WebKit. Firefox failed during browser launch with “Could not find profile folder”, also reproduced with a fresh temporary directory. Its test assertions never ran. |

Browser simulations cover layout and interaction. Physical iOS/Android devices, field Web Vitals and production hosting were outside the measured environment. The test commands, evidence locations and measurement procedure are in [browser QA](browser-qa.md).

An additional isolated Chromium fixture added a fourth GeoJSON file with the same geometry as California Coast, omitted its photos and days, and included a malformed sibling file. The new trip appeared automatically. Keyboard activation of the overlapping map badge opened a chooser, and selecting the new route opened its detail heading.

The closing visual pass corrected map badge collisions and removed repeated cover images from the gallery and stop presentation. Browser bounding-box checks found no intersecting demo route badges at widths of 320, 360, 390, 768 and 1440 pixels. The cover now opens the native photo dialog directly. TypeScript, lint, seven unit tests, production build, and the 19 Chromium/WebKit checks passed again after these changes.
