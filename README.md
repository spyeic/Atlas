# Road Atlas

English · [简体中文](README.zh-CN.md)

Road Atlas is a personal road trip atlas. Follow a route on the map, open a stop to read the day's notes, or browse the trip's photographs. The interface supports Chinese and English. Place names keep their original spelling.

## Run and deploy

Use Node.js 22.12 or later in the 22.x series, or Node.js 24+, with npm. From the project root:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The atlas is at `/` and the map style demo is at `/demo/`. The detailed map streams online tiles. A bundled overview is available when WebGL or the tile service is unavailable.

Run `npm run typecheck`, `npm run lint`, and `npm test` to check your changes. Build with `npm run build` and inspect the result with `npm run preview`. Publish the contents of `dist/` to a static HTTPS host with directory indexes so direct links to trips and stops work. Rebuild after changing trip content.

## Add a trip

1. Copy the [trip template](templates/trip.geojson) into `content/trips/`. Give it a unique lowercase slug as its `id` and name the file `YYYY-MM-DD-<id>.geojson`, or `<id>.geojson` if undated. The ID keeps the trip URL stable.
2. Supply a GeoJSON `LineString` or `MultiLineString` in `[longitude, latitude]` order. Put the title and other metadata in the Feature's `properties`. Set `demo` to `false` for a real trip and keep it `true` for an illustrative one.
3. Add dates, distance in kilometres, stops, or days as needed. Each day's `stopIds` refer to stops in the same trip. Use zero-based `segmentIndices` to associate route segments with a day. A route alone is enough to display an overview.

### Public photos

Store photos under `content/photos/<trip-id>/`. Name a stop's representative photo after the place and put it in that day's folder, such as `d1/sedona.webp`. Put additional public photos in `all/001.webp`, `all/002.webp`, and so on.

In the GeoJSON, photo paths are relative to `content/photos/`. Each photo has a `src`, descriptive `alt`, and optional `caption`. Reuse a stop photo's path in the gallery. The `photos` array sets viewing order. [Full naming rules](AGENTS.md#trip-photo-files)

### Private albums

Prepare numbered WebP files in the Git-ignored `temp/` folder. Beside them, create `photos.json` listing every private photo in viewing order:

```json
[
  { "src": "001.webp", "alt": "Two travelers at a sandstone overlook." }
]
```

From the project root in Bash or Zsh, replace `TRIP_ID` with the trip's actual ID. Enter the shared album password when the first command waits for input.

```sh
read -rs atlas_photo_password
printf '%s' "$atlas_photo_password" | node scripts/encrypt-private-photos.mjs TRIP_ID temp/photos.json
unset atlas_photo_password
```

The command creates or replaces `content/photos/<trip-id>/private/album.sealed`. Commit only the encrypted album. All private albums use the same password. On HTTPS or localhost, readers unlock photos in the current tab until they lock them again or reload. Previously published copies and files in Git history remain accessible.

For contributors: [brand settings](src/brand.ts) · [project guidance](AGENTS.md) · [design notes](docs/design-review.md) · [browser testing](docs/browser-qa.md) · [Image and map credits](docs/credits.md).
