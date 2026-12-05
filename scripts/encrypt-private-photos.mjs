// Seals every photograph in a folder into content/photos/<trip-id>/private/album.sealed.
//
//   node scripts/encrypt-private-photos.mjs <trip-id> <folder> [--max-edge 2560] [--quality 82]
//
// Run in a terminal, it asks for the album password twice without showing it. Automation can pipe the password on
// stdin instead. Works on macOS, Windows and Linux after `npm ci`.
//
// The folder holds the photographs (JPEG, PNG, WebP, AVIF or TIFF; HEIC must be exported as JPEG first). They are
// shown in file-name order, with numbers compared by value (IMG_2 before IMG_10); rename files to reorder them.
// Private photographs carry no alt text or captions: the trip page names each one by its place in the set.
//
// Each photograph is prepared by scripts/photo-pipeline.mjs: turned upright, shrunk to the maximum long edge, and
// encoded as WebP without location or camera metadata. The prepared copies stay in memory; the sealed album is the
// only file written.
import { randomBytes, webcrypto } from 'node:crypto'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { heicHint, inParallel, isHeic, photoTypes, preparePhoto, wholeNumber } from './photo-pipeline.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const byName = new Intl.Collator('en', { numeric: true }).compare

function fail(message) {
  console.error(message)
  process.exit(1)
}

const { values: options, positionals: [tripId, folder] } = parseArgs({
  allowPositionals: true,
  options: { 'max-edge': { type: 'string', default: '2560' }, quality: { type: 'string', default: '82' } },
})
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tripId ?? '') || !folder) {
  fail('Usage: node scripts/encrypt-private-photos.mjs <trip-id> <folder> [--max-edge 2560] [--quality 82]')
}
const maxEdge = wholeNumber(options['max-edge'], 'max-edge', 320)
const quality = wholeNumber(options.quality, 'quality', 1, 100)

// The trip must exist, so a typo cannot seal an album that no journey shows.
const tripFiles = (await readdir(join(root, 'content/trips'))).filter(name => name.endsWith('.geojson'))
const tripIds = await Promise.all(tripFiles.map(async name => {
  const trip = JSON.parse(await readFile(join(root, 'content/trips', name), 'utf8'))
  return trip?.properties?.id ?? name.replace(/\.geojson$/, '')
}))
if (!tripIds.includes(tripId)) fail(`No trip in content/trips has the ID "${tripId}".`)

if (!(await stat(folder).catch(() => null))?.isDirectory()) fail(`${folder} is not a folder.`)
const names = await readdir(folder)
const heic = names.filter(isHeic)
if (heic.length) fail(`${heicHint}\n  ${heic.sort(byName).join('\n  ')}`)
const files = names.filter(name => photoTypes.has(extname(name).toLowerCase())).sort(byName)
if (!files.length) fail(`${folder} has no photographs (${[...photoTypes].join(', ')}).`)

/** Reads one line from the terminal without echoing it. */
function askHidden(prompt) {
  return new Promise(done => {
    let value = ''
    const finish = () => {
      process.stdin.off('data', onData)
      process.stdin.setRawMode(false)
      process.stdin.pause()
      process.stderr.write('\n')
    }
    const onData = chunk => {
      if (chunk.startsWith('\u001b')) return // arrow and other escape keys
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish()
          done(value)
          return
        }
        if (char === '\u0003') { // Ctrl+C
          finish()
          process.exit(130)
        }
        if (char === '\u007f' || char === '\b') value = [...value].slice(0, -1).join('')
        else if (char >= ' ') value += char
      }
    }
    process.stderr.write(prompt)
    process.stdin.setEncoding('utf8')
    process.stdin.setRawMode(true)
    process.stdin.resume()
    process.stdin.on('data', onData)
  })
}

let password
if (process.stdin.isTTY) {
  password = await askHidden('Album password: ')
  if (password && password !== await askHidden('Repeat the password: ')) fail('The passwords do not match.')
} else {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  password = Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '')
}
if (!password) fail('Provide a nonempty password.')

const prepared = await inParallel(files.map(file => () => preparePhoto(resolve(folder, file), { maxEdge, quality })),
  Math.min(4, availableParallelism())).catch(error => fail(error.message))
const photos = prepared.map(({ data, width, height }, index) => {
  console.log(`  ${String(index + 1).padStart(3)}  ${files[index]}  ${width}×${height}  ${Math.round(data.length / 1024)} KB`)
  return { mime: 'image/webp', width, height, base64: data.toString('base64') }
})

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
