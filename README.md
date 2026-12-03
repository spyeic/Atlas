# Milemark

Milemark is a static map and field log for road trips across the American West.

## Run locally

Use Node.js 22.12+ on the 22.x line or Node.js 24+ with npm.

```sh
npm ci
npm run dev
```

Run `npm run typecheck`, `npm run lint`, and `npm test` to check the code and trip content. Run `npm run build` to generate `dist/` and `npm run preview` to serve that build locally.

## Host

Publish the contents of `dist/` to a static host over HTTP(S). Vite builds relative asset URLs so the site works at a domain root or under a subdirectory. The trip files, photos, and relief basemap are bundled at build time. Rebuild and publish after editing content. The detailed map streams vector tiles from OpenFreeMap and needs an internet connection; without one, the bundled overview map is shown.

Browser support follows Baseline Widely Available. Use feature detection and a working fallback when adopting newer browser capabilities. [Web Platform Baseline](https://web.dev/baseline)

## Add a trip

1. Copy [templates/trip.geojson](templates/trip.geojson) to `content/trips/` and set a unique lowercase `id`. Name the file `YYYY-MM-DD-<id>.geojson` using the trip's start date, or `<id>.geojson` for an undated trip. The explicit ID keeps the trip URL stable if you rename the file. Vite discovers all `.geojson` files in that directory and its subdirectories. The atlas lists trips by start date, earliest first, followed by trips without a start date. File paths break ties within either group.
2. Supply a GeoJSON [LineString or MultiLineString](https://www.rfc-editor.org/rfc/rfc7946#section-3.1) as a bare geometry or as the geometry of a single Feature. Use decimal WGS 84 positions in `[longitude, latitude]` order. Each line needs at least two positions. An optional third elevation value is accepted and dropped for display. Use separate lines for disconnected segments.
3. Put trip metadata in the Feature’s `properties`. Every property is optional. Missing names use the filename slug converted to words, an unspecified region, and a default route color. An explicit ID must be a unique lowercase slug made from letters, digits, and hyphens.
4. Store stop photos under `content/photos/<trip-id>/d<day-number>/<place-slug>.webp` and additional public photos under `<trip-id>/all/001.webp`, `002.webp`, and so on. Reference paths relative to `content/photos/`. The GeoJSON array sets the gallery order. See [trip photo rules](AGENTS.md#trip-photo-files). Provide meaningful alt text and credit the photographer in this README when adding sourced imagery.
5. Run `npm test` and preview the trip. Invalid files produce a filename and diagnostic in the data module’s `issues` list. Other valid trips continue to load.

| Property | Format |
| --- | --- |
| `id`, `title`, `region`, `description` | Strings. The ID defaults to the file stem. |
| `color` | Six-digit hex color, e.g. `#347c69`. |
| `demo` | Boolean. Set to `true` for illustrative content. Defaults to `false`. |
| `source` | `planned`, `reconstructed`, or `recorded`. Defaults to `planned`. |
| `startDate`, `endDate` | Calendar dates in `YYYY-MM-DD` format. |
| `distanceKm` | Non-negative number in kilometers. |
| `cover`, `photos` | A photo object and an array of photo objects, respectively. Each photo has `src`, `alt`, and an optional `caption`. Supported extensions are `.avif`, `.gif`, `.jpeg`, `.jpg`, `.png`, and `.webp`. The build reads each file’s pixel size, so portrait and landscape photos keep their own shape in the photo wall, the open stop and the enlarged view; shapes taller than 3:4 or wider than 2:1 are cropped to those limits. The cover and index cards keep a fixed landscape crop. |
| `stops` | Array of objects with unique lowercase slug `id`, `name`, `coordinates`, and optional `description` and `photo`. |
| `days` | Ordered array of objects with `title`, optional `description`, and `stopIds` referencing stops by ID. Optional `segments` use MultiLineString coordinate nesting. |

## Personal trips and comparison imagery

The main atlas includes the Oregon Coast Loop, Cascades and California, the Florida Keys Loop, California Coast to Davis, San Diego and La Jolla, and Sedona and Monument Valley. Each day references its driving legs by zero-based `segmentIndices`. June 10 and March 25 have no driving geometry. [Route sources, assumptions and daily distances](docs/trip-routes.md)

The Florida Keys Loop uses three user-supplied photographs of Key Largo, Lower Matecumbe Key, and Key West. WebP copies are stored under `content/photos/florida-keys-loop/`.

The Sedona and Monument Valley public gallery uses five user-supplied photographs from Sedona, Bell Rock, Monument Valley and Devil's Bridge Trail. The trip also includes six user-supplied private photographs converted from local HEIC originals at their original pixel count and encrypted together.

### Private photo collections

To add a private photo section to a trip, create `private/album.mmphotos` inside its trip photo directory. Trips without a collection have no private photo section. Keep the originals and authoring manifest in a local staging directory, such as the ignored `temp/` folder. Number converted inputs `001.webp`, `002.webp`, and so on, and list them in viewing order. The manifest is a JSON array of objects with `src` (relative to the manifest or absolute), `alt`, and an optional `caption`. To create or replace a trip's collection, list all of its private photos in the manifest and run this from the project root in Bash or Zsh:

```sh
read -rs milemark_photo_password
printf '%s' "$milemark_photo_password" | node scripts/encrypt-private-photos.mjs TRIP_ID /path/to/photos.json
unset milemark_photo_password
```

Use the same shared password for each collection. The script writes `content/photos/TRIP_ID/private/album.mmphotos`, using PBKDF2-SHA-256 with a fresh salt and AES-256-GCM with a fresh IV. Only the encrypted collection belongs in the project. Remove any public copies and references in trip galleries, covers, and stop photos before rebuilding.

The static host publishes the encrypted collections. A browser on HTTPS or localhost decrypts them after password entry and retains them in the current tab until relock or reload. The shared password travels separately from the site. Anyone can download the collections and guess the password offline, and viewers can keep copies of images they unlock. Remove older deployments and cached copies when moving a previously public photo behind the password. Copies already downloaded by visitors and plaintext in Git history remain accessible.

The standalone Map Options page keeps its California Coast fixture under `content/previews/`. The following are licensed sample images, separate from the personal trips. [Unsplash License](https://unsplash.com/license)

- `california-coast.webp` depicts the Big Sur coastline. [Andrew A on Unsplash](https://unsplash.com/photos/coastal-road-overlooking-a-vast-blue-ocean-and-green-cliffs-x4_41y-OasQ)
- `southwest.webp` depicts the road to Monument Valley. [Roberto Shumski on Unsplash](https://unsplash.com/photos/desert-highway-leading-to-monument-valley-at-sunset-fQqvheRnzpo)
- `pacific-northwest.webp` depicts Bridal Veil Falls in the Columbia River Gorge. [Tanya Nevidoma on Unsplash](https://unsplash.com/photos/timelapse-photo-of-running-stream-IASh8mBdSnE)

## Personalize the atlas

Edit `src/brand.ts` for the name, field edition, introduction, keeper, units, locale and accent. The colour, type and spacing tokens live at the top of `src/styles.css`; [docs/design-review.md](docs/design-review.md) explains the design and how it was reviewed. Published trip files and images are public.

## Map style options preview

`map-options.html` is a separate page that compares the three cartographic directions considered for the atlas. The homepage now uses option A's cartography with option C's place cards and pills. The page compares them on the California Coast demo, with the same route and starting camera in each. Open `http://localhost:5173/map-options.html` under `npm run dev`, or `map-options.html` in the `dist/` build. The page opens in Chinese and shares the atlas language setting. `#a`, `#b` and `#c` open a single option at full size. On wide screens the three maps sit side by side and can share one camera. The main atlas does not load this page's code; both share the MapLibre engine and the Clarity basemap module.

- **A · Clarity (晴空)**, after Apple Maps: soft relief, vivid water, gold highways, a blue directions line, GL waypoints with label collision, a day filter, a place callout and optional 3D terrain.
- **B · Road trip (公路)**, after Roadtrippers: strong terrain, hatched public land, highway shields, peak elevations, an orange drive line with direction chevrons, a timeline with leg distances and drive times, and drive playback. Reduced-motion mode replaces the drive animation with leg-by-leg steps.
- **C · Stay (旅居)**, after Airbnb: a quiet, near-monochrome base, place pills that collapse when they collide, photo and locator cards synced with the map, and day filters.

The preview uses the vector map engine [MapLibre GL JS](https://maplibre.org/), so it needs WebGL and a network connection. Without WebGL it shows a notice and links back to the atlas. No accounts or keys are needed. Sources, credited on each map:

- Vector tiles, glyphs and sprites from [OpenFreeMap](https://openfreemap.org/), using the [OpenMapTiles](https://openmaptiles.org/) schema, with data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
- Terrain from [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS Open Data ([attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)), used in A and B.
- `content/previews/california-coast-roads.geojson` holds the demo itinerary snapped to roads, one line per leg between consecutive stops. It was generated once with the public [OSRM](https://project-osrm.org/) demo server from OpenStreetMap data (ODbL), using the demo stops plus Highway 1 and US 101 waypoints. Durations are OSRM car estimates without traffic. If the file is missing or does not match the trip's stops, the preview falls back to the trip's own line.

## Architecture and map services

React and TypeScript manage the journal. Vite imports trip files at build time. The shared interface is in `src/contract.ts`, the parser in `src/trip-data.ts`, and the index in `src/data.ts`. The build emits a directory index for each trip, day and stop. Share paths such as `/trip/florida-keys-loop` directly on a static host that serves directory indexes. Older hash links open the corresponding clean path.

The homepage map (`src/JourneyMap.tsx`) is a persistent [MapLibre GL JS](https://maplibre.org/) instance in `src/map/VectorMap.tsx`. It uses the Clarity cartography chosen from the style comparison (`src/map/clarity-basemap.ts`): soft relief, vivid water, green parks and gold highways from [OpenFreeMap](https://openfreemap.org/) vector tiles (OpenMapTiles schema, © OpenStreetMap contributors) and [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). Routes are drawn from each trip file's own geometry. Trips on the index and stops on a trip appear as place pills, which are keyboard and touch buttons kept in sync with the place cards in the journal: hovering or focusing either highlights the other, and selecting either updates the URL. Pills that would overlap collapse to dots. The map loads after the journal and needs WebGL and a network connection, but no account or key.

The journey index covers are static Web Mercator maps. The route is drawn from each trip’s GeoJSON over the bundled western and global cartography. The close-up sheets for South Florida and Southern California use Natural Earth 1:10m land, roads, and rivers and 1:50m lakes to show features such as Florida Bay, the Keys, and San Diego Bay. All cover imagery is served with the site. [Bundled cartography credits](public/cartography/credits.txt)

If WebGL is unavailable, or the vector tiles do not arrive within 15 seconds, the bundled Leaflet overview map in `src/AtlasMap.tsx` takes over and a notice explains why. It ships a global basemap and a higher-resolution western road map. At zoom 8 and above it requests OpenStreetMap street tiles. Both public tile services have usage limits and no availability guarantee. For high-volume use, configure suitable providers in `src/map/vector-kit.ts` and `src/map/basemap.ts` and update their attribution. [Tile usage policy](https://operations.osmfoundation.org/policies/tiles/) · [Bundled cartography credits](public/cartography/credits.txt)

The western US has the most detailed bundled road network. Imported GPS tracks are displayed as supplied; there is no routing or road snapping. Future content sources can return the same Trip objects, and a different tile provider can be integrated in the map adapter.

For browser setup, accessibility checks, screenshots and local performance measurements, see the [browser QA guide](docs/browser-qa.md).

The interface opens in Simplified Chinese. The language button in the header switches between Chinese and English and remembers the selection locally. Geographic names keep their authored English or local spelling in both languages: trip titles, regions, stop names, photo captions and every map label. Demo translations in `content/demo.zh-CN.json` cover only prose (descriptions, day titles and alt text), with place names left in English inside the Chinese text. Personal trip stories retain their authored language.

On the homepage, a two-second opening plays inside the map frame while the journal is already readable: a globe dives toward North America and a cloud deck parts to reveal the routes on the live map. If the map is still drawing, the clouds drift for up to 1.2 seconds more. Any key, click, tap, scroll or navigation ends it at once. It never plays with reduced motion, on a deep link, or in a background tab.

The opening globe, `content/photos/opening-globe.webp`, is an orthographic projection centred on 100° W, 36° N of the [Three.js Earth texture](https://github.com/mrdoob/three.js/blob/master/examples/textures/planets/earth_atmos_2048.jpg) and its [cloud layer](https://github.com/mrdoob/three.js/blob/master/examples/textures/planets/earth_clouds_1024.png), with lighting and atmosphere added for Milemark. The cloud banks, `opening-cloud-west.webp` and `opening-cloud-east.webp`, were generated procedurally for Milemark. All three are served locally. An atlas whose routes lie outside North America needs a globe rendered for its region, with `GLOBE` in `src/ui/AtlasOpening.tsx` updated to match.
