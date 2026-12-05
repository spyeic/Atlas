# Add Road Atlas photos

A trip can have two kinds of photos. **Public photos** are WebP files under `content/photos/<trip-id>/` that the trip’s GeoJSON references. A **private album** is one encrypted file, `content/photos/<trip-id>/private/album.sealed`, that the site finds by its path. The GeoJSON never mentions it. The [trip photo conventions](../AGENTS.md#trip-photo-files) are the rules; this guide turns them into steps.

## Before you start

- **Find the trip.** Read `properties.id` from the trip’s file in `content/trips/`. The photo folder and the album must use exactly this ID. If the trip does not exist yet, create it first with the [trip guide](create-trip.md).
- **Sort the photos.** Establish which photos are public and which belong in the private album. For each public photo, establish whether it represents a stop and which one. Ask the owner when the request does not say. Never put a private photo in a public folder, not even temporarily.
- **Check the tools.** Conversion needs macOS with the Xcode Command Line Tools (`swift --version`; install with `xcode-select --install`) and libwebp (`cwebp -version`; install with `brew install webp`).
- **Keep work files in `temp/`.** The repository ignores `temp/`. Copy originals and intermediate PNG files there, never into `content/`.

## 1. Public photos

### Choose each file’s path

All paths are relative to `content/photos/`.

| Photo | Path | Example |
| --- | --- | --- |
| The one representative photo of a stop | `<trip-id>/d<N>/<place-slug>.webp` | `sedona-monument-valley-loop/d1/bell-rock.webp` |
| Any other public photo | `<trip-id>/all/<NNN>.webp` | `sedona-monument-valley-loop/all/001.webp` |

- `N` is the 1-based position of the **first** day whose `stopIds` contains the stop. A stop shared by days 1 and 2, such as an overnight town, goes in `d1/`.
- The place slug is the place name in lowercase words joined by hyphens, such as `devils-bridge-trail`. It usually matches the stop’s `id`. Drop suffixes that only distinguish visits, so the stop `flagstaff-first-night` gets `flagstaff.webp`.
- Give each stop at most one representative photo. Put extra photos of the same place in `all/`.
- Number `all/` from `001` with three digits. Take the next number after the highest one already in the folder. Never renumber or reuse existing files.
- When you move or rename an existing public file, use `git mv` and keep its bytes unchanged. Do not re-encode it.

### Convert the photos

Existing public photos are WebP at 1920 pixels on the long edge, upright, with only a colour profile and no location or camera metadata. Convert each new camera image the same way with the project’s resize script and `cwebp`. Run the commands from the repository root:

```sh
mkdir -p temp/TRIP_ID/public content/photos/TRIP_ID/d1
swift scripts/resize-photos.swift 1920 \
  ~/Pictures/IMG_0101.HEIC temp/TRIP_ID/public/bell-rock.png \
  ~/Pictures/IMG_0102.HEIC temp/TRIP_ID/public/001.png
cwebp -quiet -q 82 -m 6 -sharp_yuv -metadata icc \
  temp/TRIP_ID/public/bell-rock.png -o content/photos/TRIP_ID/d1/bell-rock.webp
```

- `resize-photos.swift` takes the long edge, then any number of `input output.png` pairs. It reads HEIC, JPEG, PNG, WebP, AVIF and TIFF. It applies the stored rotation and scales with a Lanczos filter, but never enlarges a photo. It writes the colour profile and nothing else.
- Run `cwebp` once for each PNG file. `-metadata icc` keeps only the colour profile.
- Delete `temp/TRIP_ID/public/` after you check the results.

### Check every result

- Open each WebP and look at it. The photo must be upright and sharp, with no unexpected crop.
- Run `webpmux -info <file>`. The only feature listed should be `ICC profile`, with no `EXIF` or `XMP`.
- Run `sips -g pixelWidth -g pixelHeight <file>`. The long edge should be 1920 pixels, or smaller if the original was smaller.

### Reference the photos in the GeoJSON

Each photo entry is an object with `src`, `alt` and an optional `caption`:

```json
{
  "src": "sedona-monument-valley-loop/d1/bell-rock.webp",
  "alt": "Bell Rock and sunlit red sandstone ledges under a clear blue sky.",
  "caption": "Bell Rock"
}
```

- **Stop photo.** Put the entry in that stop’s `photo` field.
- **Gallery.** Add the entry to the trip’s `photos` array as well, with the same `src`, `alt` and `caption`. Add each `all/` photo only to `photos`. The array’s order is the viewing order, independent of the file names. Place new entries where they belong in the journey, usually in travel order.
- **Cover.** `cover` is optional. The trip page shows it at the top and leaves it out of the photo wall. Use it only when the owner asks for a cover.
- **Alt text.** Look at the image and describe what it shows in one sentence, including the landscape, light and any people. Do not just repeat the caption. Write it in the trip’s authored language. Every public photo needs `alt`.
- **Caption.** Usually the place name. Stop details and the lightbox show it, while the photo wall shows no place labels.

### Record where the photos came from

The **Add photos** (添加照片) section of [README.md](../README.md) and [README.zh-CN.md](../README.zh-CN.md) names who supplied each trip’s photos. When a trip gets its first public photos, add the trip to that sentence in both files. For photos that are not the owner’s, also name the photographer and the licence.

## 2. Private album

The sealing script rebuilds the whole album on every run. It replaces any existing `album.sealed` with the photos in the folder you give it.

### Prepare the folder

1. Copy the originals into `temp/<trip-id>/`. Accepted formats are HEIC, JPEG, PNG, WebP, AVIF and TIFF.
2. The folder must hold **every** photo in the album, not only the new ones. To add photos to an existing album, keep the earlier originals in the folder. If they are gone, tell the owner before sealing, because sealing would drop them from the album.
3. The album shows photos in file-name order, with numbers compared by value, so `IMG_2` comes before `IMG_10`. To change the order, rename the copies in `temp/`, for example by adding a `01-` prefix. Never rename the owner’s originals.
4. Private photos have no `alt` or `caption`. The page names them by position, such as “Private photograph 3 of 6”.

### Seal the album

The owner enters the album password. **Do not ask for it and do not handle it.** Never put it in a command line, file, environment file, code, test, log or commit message. All albums share one password, so the owner uses the same password as for the existing albums.

Give the owner this command to run in their own terminal from the repository root, with `TRIP_ID` replaced:

```sh
read -rs atlas_photo_password
printf '%s' "$atlas_photo_password" | node scripts/encrypt-private-photos.mjs TRIP_ID temp/TRIP_ID
unset atlas_photo_password
```

The first line waits for the password without showing it. The script checks that the trip ID exists, then makes each photo upright, scales it to 2560 pixels on the long edge, and encodes WebP at quality 82 without location or camera metadata. `--max-edge` and `--quality` change those settings. It prints one line per photo and writes `content/photos/<trip-id>/private/album.sealed`. Its intermediate files go to a system temporary folder that it removes afterwards.

### Check the result

- Ask the owner for the script’s output. Confirm the number of photos and their order against the folder.
- Confirm that `content/photos/<trip-id>/private/album.sealed` exists and that `git status` shows no other new files under `content/photos/<trip-id>/private/`.
- The originals stay in `temp/`, which Git ignores. Keep them if the owner may add photos later. Never move them into `content/` or commit them.
- To view the album, the owner opens `/trip/<trip-id>` and presses <kbd>⌘</kbd> <kbd>K</kbd> or <kbd>Ctrl</kbd> <kbd>K</kbd>, or adds `?pwd=URL_ENCODED_PASSWORD` to the address. Do not include the password in a link you write.

## 3. Verify

Run the project checks from the repository root:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

The tests load every trip with the app’s loader. A wrong `src` fails with “an existing path under content/photos”. Correct the path or the file name it reports.

Run `npm run preview` and open `/trip/<trip-id>`. Check each stop’s photo, the gallery order, the cover if there is one, and the captions in the lightbox.

When you hand off, list the files you added or moved and the alt text you wrote, so the owner can review it. Also list any photos you were unsure how to place and anything the owner still has to do, such as sealing the album or naming who supplied the photos.
