// Shared photo preparation for scripts/prepare-public-photos.mjs and scripts/encrypt-private-photos.mjs.
//
// Each photograph is turned upright, shrunk (never enlarged) to the maximum long edge with a Lanczos filter, and
// encoded as WebP that keeps only its colour profile, so location and camera metadata are dropped. sharp's prebuilt
// binaries work on macOS, Windows and Linux after `npm ci`. They do not read HEIC: export iPhone photos as JPEG first.
import { extname } from 'node:path'
import sharp from 'sharp'

export const photoTypes = new Set(['.avif', '.jpeg', '.jpg', '.png', '.tif', '.tiff', '.webp'])
const heicTypes = new Set(['.heic', '.heif'])
export const isHeic = name => heicTypes.has(extname(name).toLowerCase())
export const heicHint = 'HEIC photos are not supported. Export them as JPEG first, for example from the Photos app ' +
  'or by setting the iPhone camera to Most Compatible.'

/** Reads a whole-number option and stops the script when it is out of range. */
export function wholeNumber(value, name, min, max = Infinity) {
  const number = Number(value)
  if (!Number.isInteger(number) || number < min || number > max) {
    console.error(`--${name} must be a whole number from ${min}${max === Infinity ? ' up' : ` to ${max}`}.`)
    process.exit(1)
  }
  return number
}

/** Returns the WebP bytes and pixel size of one prepared photograph. */
export async function preparePhoto(input, { maxEdge, quality }) {
  try {
    const { data, info } = await sharp(input, { failOn: 'error' })
      .autoOrient()
      .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' })
      .keepIccProfile()
      .webp({ quality, effort: 6, smartSubsample: true })
      .toBuffer({ resolveWithObject: true })
    return { data, width: info.width, height: info.height }
  } catch (error) {
    throw new Error(`Cannot prepare ${input}: ${error.message}`, { cause: error })
  }
}

/** Runs the tasks with at most `limit` of them at a time and returns their results in order. */
export async function inParallel(tasks, limit) {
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
