// Seals every photograph in a folder into content/photos/<trip-id>/private/album.sealed.
//
//   printf '%s' "$password" | node scripts/encrypt-private-photos.mjs <trip-id> <folder> [--max-edge 2560] [--quality 82]
//
// The folder holds the photographs (HEIC, JPEG, PNG, WebP, AVIF or TIFF). They are shown in file-name order, with
// numbers compared by value (IMG_2 before IMG_10); rename files to reorder them. Private photographs carry no alt
// text or captions: the trip page names each one by its place in the set.
//
// Each photograph is turned upright, shrunk to the maximum long edge with a Lanczos filter, and encoded as WebP that
// keeps only its colour profile, so location and camera metadata are dropped. Needs macOS with the Xcode Command Line
// Tools (`swift`) and libwebp (`cwebp`, from `brew install webp`). The resized copies stay in a private temporary
// folder that is removed afterwards; the sealed album is the only file written into the project.
import { execFile } from 'node:child_process'
import { randomBytes, webcrypto } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { availableParallelism, tmpdir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { imageSize } from 'image-size'

const run = promisify(execFile)
const root = fileURLToPath(new URL('..', import.meta.url))
const photoTypes = new Set(['.avif', '.heic', '.heif', '.jpeg', '.jpg', '.png', '.tif', '.tiff', '.webp'])
const byName = new Intl.Collator('en', { numeric: true }).compare

function fail(message) {
  console.error(message)
  process.exit(1)
}

const { values: options, positionals: [tripId, folder] } = parseArgs({
  allowPositionals: true,
  options: { 'max-edge': { type: 'string', default: '2560' }, quality: { type: 'string', default: '82' } },
})
const maxEdge = Number(options['max-edge'])
const quality = Number(options.quality)
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tripId ?? '') || !folder) {
  fail('Usage: node scripts/encrypt-private-photos.mjs <trip-id> <folder> [--max-edge 2560] [--quality 82]')
}
if (!Number.isInteger(maxEdge) || maxEdge < 320) fail('--max-edge must be a whole number of pixels, at least 320.')
if (!Number.isInteger(quality) || quality < 1 || quality > 100) fail('--quality must be a whole number from 1 to 100.')

// The trip must exist, so a typo cannot seal an album that no journey shows.
const tripFiles = (await readdir(join(root, 'content/trips'))).filter(name => name.endsWith('.geojson'))
const tripIds = await Promise.all(tripFiles.map(async name => {
  const trip = JSON.parse(await readFile(join(root, 'content/trips', name), 'utf8'))
  return trip?.properties?.id ?? name.replace(/\.geojson$/, '')
}))
if (!tripIds.includes(tripId)) fail(`No trip in content/trips has the ID "${tripId}".`)

if (!(await stat(folder).catch(() => null))?.isDirectory()) fail(`${folder} is not a folder.`)
const files = (await readdir(folder)).filter(name => photoTypes.has(extname(name).toLowerCase())).sort(byName)
if (!files.length) fail(`${folder} has no photographs (${[...photoTypes].join(', ')}).`)

if (process.stdin.isTTY) fail('Pipe the album password on stdin (see the README).')
const passwordChunks = []
for await (const chunk of process.stdin) passwordChunks.push(chunk)
const password = Buffer.concat(passwordChunks).toString('utf8').replace(/\r?\n$/, '')
if (!password) fail('Provide a nonempty password.')

if (process.platform !== 'darwin') fail('Preparing photographs needs macOS (ImageIO and Core Image through `swift`).')
for (const [tool, flag, hint] of [['swift', '--version', 'xcode-select --install'], ['cwebp', '-version', 'brew install webp']]) {
  await run(tool, [flag]).catch(() => fail(`\`${tool}\` is not available. Install it with: ${hint}`))
}

/** Runs the tasks with at most `limit` of them at a time and returns their results in order. */
async function inParallel(tasks, limit) {
  const results = new Array(tasks.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (next < tasks.length) {
      const index = next++
      results[index] = await tasks[index]()
    }
  }))
  return results
}

const work = await mkdtemp(join(tmpdir(), 'atlas-private-photos-'))
let photos
try {
  const name = index => join(work, String(index + 1).padStart(3, '0'))
  await run('swift', [
    join(root, 'scripts/resize-photos.swift'), String(maxEdge),
    ...files.flatMap((file, index) => [resolve(folder, file), `${name(index)}.png`]),
  ], { maxBuffer: 16 << 20 })
  const encoded = await inParallel(files.map((_, index) => async () => {
    await run('cwebp', ['-quiet', '-q', String(quality), '-m', '6', '-sharp_yuv', '-metadata', 'icc',
      `${name(index)}.png`, '-o', `${name(index)}.webp`])
    return readFile(`${name(index)}.webp`)
  }), availableParallelism())
  photos = files.map((file, index) => {
    const { width, height } = imageSize(encoded[index])
    console.log(`  ${String(index + 1).padStart(3)}  ${file}  ${width}×${height}  ${Math.round(encoded[index].length / 1024)} KB`)
    return { mime: 'image/webp', width, height, base64: encoded[index].toString('base64') }
  })
} finally {
  await rm(work, { recursive: true, force: true })
}

const { subtle } = webcrypto
const salt = randomBytes(16)
const iv = randomBytes(12)
const passwordKey = await subtle.importKey('raw', Buffer.from(password), 'PBKDF2', false, ['deriveKey'])
const key = await subtle.deriveKey(
  { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt },
  passwordKey,
  { name: 'AES-GCM', length: 256 },
  false,
  ['encrypt'],
)
const ciphertext = await subtle.encrypt(
  { name: 'AES-GCM', iv, additionalData: Buffer.from(tripId) },
  key,
  Buffer.from(JSON.stringify(photos)),
)
const output = join(root, `content/photos/${tripId}/private/album.sealed`)
await mkdir(dirname(output), { recursive: true })
// Format v1: version byte, salt, IV, then ciphertext with its 16-byte GCM tag.
const sealed = Buffer.concat([Buffer.of(1), salt, iv, Buffer.from(ciphertext)])
await writeFile(output, sealed)
console.log(`Sealed ${photos.length} photo(s) for ${tripId} at ${maxEdge} px and WebP quality ${quality}: ` +
  `${(sealed.length / 1024 / 1024).toFixed(1)} MB.`)
