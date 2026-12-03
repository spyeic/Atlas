import { randomBytes, webcrypto } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { imageSize } from 'image-size'

const [tripId, manifestPath] = process.argv.slice(2)
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tripId ?? '') || !manifestPath || process.stdin.isTTY) {
  throw new Error('Pass a trip ID and a manifest path, and pipe the password on stdin.')
}

const entries = JSON.parse(await readFile(manifestPath, 'utf8'))
if (!Array.isArray(entries) || !entries.length) throw new Error('The manifest must contain at least one photo.')
const mimeTypes = new Map([
  ['.avif', 'image/avif'], ['.gif', 'image/gif'], ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp'],
])
const photos = await Promise.all(entries.map(async ({ src, alt, caption }) => {
  if (typeof src !== 'string' || typeof alt !== 'string' || !alt.trim() ||
    (caption !== undefined && typeof caption !== 'string')) throw new Error('Invalid photo metadata.')
  const mime = mimeTypes.get(extname(src).toLowerCase())
  if (!mime) throw new Error(`Unsupported photo extension for ${src}.`)
  const bytes = await readFile(resolve(dirname(manifestPath), src))
  const { width, height, orientation } = imageSize(bytes)
  const rotated = orientation && orientation >= 5
  return {
    mime, alt, caption, width: rotated ? height : width, height: rotated ? width : height,
    base64: bytes.toString('base64'),
  }
}))

const passwordChunks = []
for await (const chunk of process.stdin) passwordChunks.push(chunk)
const password = Buffer.concat(passwordChunks).toString('utf8').replace(/\r?\n$/, '')
if (!password) throw new Error('Provide a nonempty password.')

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
const output = new URL(`../content/photos/${tripId}/private/album.mmphotos`, import.meta.url)
await mkdir(dirname(fileURLToPath(output)), { recursive: true })
// Format v1: version byte, salt, IV, then ciphertext with its 16-byte GCM tag.
await writeFile(output, Buffer.concat([Buffer.of(1), salt, iv, Buffer.from(ciphertext)]))
console.log(`Encrypted ${photos.length} photo(s) for ${tripId}.`)
