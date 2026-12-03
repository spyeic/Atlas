# Milemark guidance

- Browser support is Baseline Widely Available. Use feature detection and a working fallback for newer browser capabilities.
- Keep the app static. Trip content belongs in `content/trips/` as GeoJSON and local imagery belongs in `content/photos/`.
- Keep coordinates in GeoJSON longitude, latitude order at the data boundary. Map adapters own conversion to mapping-library conventions.
- Preserve a trip’s overview when dates, distance, photos, stops, or day segments are absent.
- Mark illustrative trips as demos and document image provenance in the README.
- Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` when verifying changes.

## Interface and responsibilities

The map and field journal share one route selection. Keep the map instance mounted across trip changes and keep camera animation interruptible. The homepage map is the MapLibre Clarity map in `src/map/VectorMap.tsx`; the Leaflet overview in `src/AtlasMap.tsx` is its no-WebGL and offline fallback. The map owns rendering, hit testing and camera movement. The journal owns URL state, selection and focus. Keep place pills, place cards, selected stops and the keyboard-accessible trip index synchronized. Geographic names (titles, regions, stops, captions, basemap labels) keep their authored English or local spelling in both languages; only prose is translated. Follow the design system in `src/styles.css` and `docs/design-review.md`: a reading sheet beside the map, one accent (the route blue), Newsreader for reading and titles, Cabin for interface text, monospace only for coordinates, and restrained motion. Brand settings live in `src/brand.ts`.

## Modern Web Guidance

Before changing client behavior or CSS, use the installed Modern Web Guidance skill or search the CLI with a focused capability query and retrieve the matching guide. Preserve reduced-motion and feature-detection paths. Verify the changed interaction in a browser. See README for the trip template and docs/browser-qa.md for browser commands and evidence.
