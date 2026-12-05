# Road Atlas

English · [简体中文](README.zh-CN.md)

Road Atlas is a personal road trip atlas. Follow a route on the map, open a stop to read the day's notes, or browse the trip's photographs. The index lists the newest trip first. Readers can list the oldest or longest first instead, and the browser remembers that choice. The interface supports Chinese and English. Trip content stays in its original language in both interfaces.

## Run and deploy

Use Node.js 22.12 or later in the 22.x series, or Node.js 24+, with npm. From the project root:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The atlas is at `/`. The detailed map streams online tiles. A bundled overview is available when WebGL or the tile service is unavailable.

Run `npm run typecheck`, `npm run lint`, and `npm test` to check your changes. Build with `npm run build` and inspect the result with `npm run preview`. Publish the contents of `dist/` to a static HTTPS host with directory indexes so direct links to trips and stops work. Rebuild after changing trip content.

## Add a trip

### Manually

1. Copy the [trip template](templates/trip.geojson) into `content/trips/`. Give it a unique lowercase slug as its `id` and name the file `YYYY-MM-DD-<id>.geojson`, or `<id>.geojson` if undated. The ID keeps the trip URL stable.
2. Supply a GeoJSON `LineString` or `MultiLineString` in `[longitude, latitude]` order. Put the title and other metadata in the Feature's `properties`. Set `demo` to `false` for a real trip and keep it `true` for an illustrative one.
3. Add dates, distance in kilometres, stops, or days as needed. Each day's `stopIds` refer to stops in the same trip. Use zero-based `segmentIndices` to associate route segments with a day. A route alone is enough to display an overview.

The [trip guide](docs/create-trip.md) explains every field.

### With an agent

Give a coding agent, such as Claude Code or Codex, the dates and each day's stops in order. It follows the [trip guide](docs/create-trip.md), draws the route and runs the checks. For example:

> Add my May 2–4, 2026 road trip. Day 1: San Francisco → Monterey → Big Sur. Day 2: Big Sur → San Luis Obispo. Day 3: San Luis Obispo → Los Angeles.

Without a GPS track, the agent routes between the stops with OSRM on OpenStreetMap data, so the roads and mileage are estimates. [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

## Add photos

The owner supplied the Florida Keys, Sedona / Monument Valley, and Cascades and California photographs.

A trip can have public photos and a private album that needs a password. All private albums share one password.

### Manually

The photo scripts run on macOS and Windows once `npm ci` has installed the dependencies. They can't read HEIC, so export iPhone photos as JPEG first.

#### Public photos

Store photos under `content/photos/<trip-id>/`. Name a stop's representative photo after the place and put it in that day's folder, such as `d1/sedona.webp`. Put additional public photos in `all/001.webp`, `all/002.webp`, and so on.

Convert each camera photo with the script below. It turns the photo upright, scales it to 1920 pixels on the long edge, and saves it as WebP without location data. List more `photo output` pairs to convert several at once.

```sh
node scripts/prepare-public-photos.mjs IMG_0101.jpg content/photos/TRIP_ID/d1/PLACE.webp
```

In the GeoJSON, photo paths are relative to `content/photos/`. Each photo has a `src`, descriptive `alt`, and optional `caption`. Reuse a stop photo's path in the gallery. The `photos` array sets viewing order. [Full naming rules](AGENTS.md#trip-photo-files)

#### Private albums

Copy the original photos (JPEG, PNG, WebP, AVIF or TIFF) into a folder under the Git-ignored `temp/` folder, such as `temp/TRIP_ID/`. Every photo in the folder goes into the album in file-name order, and numbers in names are compared by value, so `IMG_2` comes before `IMG_10`. Rename files to change the order. Private photos need no alt text. The page names each one by its position, such as “Private photograph 3 of 6”.

From the project root, replace `TRIP_ID` with the trip's actual ID and run:

```sh
node scripts/encrypt-private-photos.mjs TRIP_ID temp/TRIP_ID
```

It asks for the shared album password twice and doesn't show what you type. It turns each photo upright, scales it to 2560 pixels on the long edge, and saves it as WebP at quality 82 without location or camera metadata. Use `--max-edge` and `--quality` to change those settings. It then creates or replaces `content/photos/<trip-id>/private/album.sealed`. Commit only the encrypted album.

### With an agent

Tell a coding agent which trip the photos are for, where they are, and which ones are private. It follows the [photo guide](docs/create-image.md). For example:

> Add the photos in `~/Pictures/Oregon` to the Oregon coast trip. Use IMG_0101 for Cannon Beach, make IMG_0102 public too, and put the rest in the private album.

The agent converts the public photos, writes their descriptions and updates the trip. For the private album, it gives you a command to run yourself, so only you type the password. Check the photo descriptions before you commit.

### Open private albums

On a trip's page, press <kbd>⌘</kbd> <kbd>K</kbd> on macOS or <kbd>Ctrl</kbd> <kbd>K</kbd> on Windows and enter the password. Press it again to hide the photos.

Contributor guides cover [brand settings](src/brand.ts), [project conventions](AGENTS.md) and [browser testing](docs/browser-qa.md).
