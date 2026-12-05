# Road Atlas

English · [简体中文](README.zh-CN.md)

Road Atlas is a personal road trip atlas. Follow a route on the map, open a stop to read the day's notes, or browse the trip's photographs. The index lists the newest trip first. Readers can list the oldest or longest first instead, and the browser remembers that choice. The interface supports Chinese and English. Trip content stays in its original language in both interfaces.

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

The owner supplied the Florida Keys and Sedona / Monument Valley photographs. Demo photos of Big Sur, Monument Valley, and Bridal Veil Falls are by Andrew A, Roberto Shumski, and Tanya Nevidoma respectively. [Unsplash License](https://unsplash.com/license)

Store photos under `content/photos/<trip-id>/`. Name a stop's representative photo after the place and put it in that day's folder, such as `d1/sedona.webp`. Put additional public photos in `all/001.webp`, `all/002.webp`, and so on.

In the GeoJSON, photo paths are relative to `content/photos/`. Each photo has a `src`, descriptive `alt`, and optional `caption`. Reuse a stop photo's path in the gallery. The `photos` array sets viewing order. [Full naming rules](AGENTS.md#trip-photo-files)

### Private albums

Copy the original photos (HEIC, JPEG, PNG, WebP, AVIF or TIFF) into a folder under the Git-ignored `temp/` folder, such as `temp/TRIP_ID/`. Every photo in the folder goes into the album in file-name order, and numbers in names are compared by value, so `IMG_2` comes before `IMG_10`. Rename files to change the order. Private photos need no alt text. The page names each one by its position, such as “Private photograph 3 of 6”.

From the project root in Bash or Zsh, replace `TRIP_ID` with the trip's actual ID. Enter the shared album password when the first command waits for input.

```sh
read -rs atlas_photo_password
printf '%s' "$atlas_photo_password" | node scripts/encrypt-private-photos.mjs TRIP_ID temp/TRIP_ID
unset atlas_photo_password
```

The command needs macOS with the Xcode Command Line Tools and `cwebp` (`brew install webp`). It turns each photo upright, scales it to 2560 pixels on the long edge, and saves it as WebP at quality 82 without location or camera metadata. Use `--max-edge` and `--quality` to change those settings. It then creates or replaces `content/photos/<trip-id>/private/album.sealed`. Commit only the encrypted album.

On the site, a journey's private photos stay hidden until you press <kbd>⌘</kbd> <kbd>K</kbd> on macOS or <kbd>Ctrl</kbd> <kbd>K</kbd> on Windows on its page. The section appears with the cursor in the password field. Press the shortcut again, even while viewing a photo, to hide the section and lock the photos. Change the letter with `privateKey` in [brand settings](src/brand.ts), or set it to an empty string to always show the section. On any device, append `?pwd=URL_ENCODED_PASSWORD` to any atlas link, such as the index, a journey, a day or a stop, to open the albums without typing. The password stays in the address bar and in every atlas link. It survives links, map selections, new tabs, reloads, and Back or Forward. Every journey with an album shows it unlocked. Lock again keeps the album locked while you browse, and the password waits in the field for **Unlock**. If the shortcut hid the album, press it again to show the album unlocked. Reloading the link opens the album again. Links to other sites never carry the password, and other sites receive only the atlas origin as the referrer. Anyone with the link has the shared password. It also appears in browser history and bookmarks, and in hosting logs for each reload or new tab. The shortcut only hides the section; the password protects the photos. All private albums use the same password. On HTTPS or localhost, readers who type the password unlock photos in the current tab until they lock them again or reload. Previously published copies and files in Git history remain accessible.

Contributor guides cover [brand settings](src/brand.ts), [project conventions](AGENTS.md), [browser testing](docs/browser-qa.md), and [route reconstruction](docs/trip-routes.md).
