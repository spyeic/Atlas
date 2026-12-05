# Road Atlas guidance

- Browser support is Baseline Widely Available. Use feature detection and a working fallback for newer browser capabilities.
- Keep the app static. Trip content belongs in `content/trips/` as GeoJSON and local imagery belongs in `content/photos/`.
- When creating a trip, follow the [GeoJSON authoring guide](docs/create-trip.md).
- When adding public photos or a private album, follow the [photo guide](docs/create-image.md).
- Keep coordinates in GeoJSON longitude, latitude order at the data boundary. Map adapters own conversion to mapping-library conventions.
- Preserve a trip’s overview when dates, distance, photos, stops, or day segments are absent.
- Mark illustrative trips as demos and document image provenance in the README.
- Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` when verifying changes.

## Trip photo files

- Organize each trip under `content/photos/<trip-id>/`. Use `d1/`, `d2/`, and so on for the first, second, and subsequent itinerary days. Give each stop one representative image named for its place slug, for example `sedona-monument-valley-loop/d1/sedona.webp`. Reuse its path in the stop and gallery. For a stop shared by several days, use the first day that includes it.
- Put additional public images under `all/` with stable three-digit numbers starting at `001.webp`. Give new images the next available number. Preserve gallery order in the GeoJSON `photos` array independently of filenames.
- Put the sealed private collection at `private/album.sealed` inside the trip directory. Put the original photos in a folder under `temp/` and seal them with `scripts/encrypt-private-photos.mjs` as the [photo guide](docs/create-image.md) describes; the script takes them in file-name order, turns them upright, scales them to 2560 px WebP, and drops location metadata. Keep private originals, plaintext derivatives, and passwords out of published assets and Git.
- Keep descriptive alt text for every public photo. Private album photos have no alt text; the trip page names them by position. A `?pwd=…` parameter stays in the address and in every atlas link through all in-app navigation, new tabs, reloads and history, and never goes into links to other sites. On every journey with an album it reveals the section and unlocks it without typing or moving focus, unless the reader locked it by hand on that page. Never hardcode the real password in code or tests. Otherwise the section stays hidden until Ctrl or ⌘ with `brand.privateKey` is pressed on the journey page, and pressing it again hides it and locks the photos. The travel photo wall shows images without visible place labels. Stop details and the lightbox can use authored captions.
- Preserve existing public files byte-for-byte when reorganizing them. Convert new camera images with `scripts/prepare-public-photos.mjs` and check orientation and detail afterwards. The photo scripts use sharp so they run on macOS and Windows; they do not read HEIC. Keep shared site artwork under `content/photos/`.

## Interface and responsibilities

The map and field journal share one route selection. Keep the map instance mounted across trip changes and keep camera animation interruptible. The homepage map is the MapLibre Clarity map in `src/map/VectorMap.tsx`; the Leaflet overview in `src/AtlasMap.tsx` is its no-WebGL and offline fallback. The map owns rendering, hit testing and camera movement. The journal owns URL state, selection and focus. Keep place pills, place cards, selected stops and the keyboard-accessible trip index synchronized. The index lists journeys newest first, with an order switch (newest, oldest, longest) remembered per browser; journeys missing a date or distance go last. Plate numbers and previous and next links stay chronological. Localize interface labels and controls. Display all authored trip content in its original language, including descriptions, day titles, stop notes, photo captions and alt text. Basemap names keep their English or local spelling. Follow the design system in `src/styles.css`: a reading sheet beside the map, one accent (the route blue), Newsreader for reading and titles, Cabin for interface text, monospace only for coordinates, and restrained motion. Brand settings live in `src/brand.ts`.

## Modern Web Guidance

Before changing client behavior or CSS, use the installed Modern Web Guidance skill or search the CLI with a focused capability query and retrieve the matching guide. Preserve reduced-motion and feature-detection paths. Verify the changed interaction in a browser. See README for the trip template and docs/browser-qa.md for browser commands and evidence.
