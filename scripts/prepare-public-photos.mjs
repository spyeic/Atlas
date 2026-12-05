// Converts camera photographs into public trip photos.
//
//   node scripts/prepare-public-photos.mjs <input> <output.webp> [<input> <output.webp> ...] [--max-edge 1920] [--quality 82]
//
// Each output path is relative to the current folder, usually content/photos/<trip-id>/d1/<place>.webp or
// content/photos/<trip-id>/all/001.webp. Missing folders are created. An existing output is never replaced, so
// published files stay byte-for-byte; delete it first to convert it again. Inputs are JPEG, PNG, WebP, AVIF or TIFF;
// export HEIC photos as JPEG first. Works on macOS, Windows and Linux after `npm ci`.
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { dirname, extname } from 'node:path'
import { parseArgs } from 'node:util'
import { heicHint, inParallel, isHeic, photoTypes, preparePhoto, wholeNumber } from './photo-pipeline.mjs'

function fail(message) {
  console.error(message)
  process.exit(1)
}

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: { 'max-edge': { type: 'string', default: '1920' }, quality: { type: 'string', default: '82' } },
})
if (!positionals.length || positionals.length % 2) {
  fail('Usage: node scripts/prepare-public-photos.mjs <input> <output.webp> [<input> <output.webp> ...] ' +
    '[--max-edge 1920] [--quality 82]')
}
const maxEdge = wholeNumber(options['max-edge'], 'max-edge', 320)
const quality = wholeNumber(options.quality, 'quality', 1, 100)

const pairs = []
for (let index = 0; index < positionals.length; index += 2) pairs.push([positionals[index], positionals[index + 1]])
const problems = []
const outputs = new Set()
for (const [input, output] of pairs) {
  if (isHeic(input)) problems.push(`${input}: ${heicHint}`)
  else if (!photoTypes.has(extname(input).toLowerCase())) problems.push(`${input}: not a photograph (${[...photoTypes].join(', ')}).`)
  else if (!(await stat(input).catch(() => null))?.isFile()) problems.push(`${input}: no such file.`)
  if (extname(output).toLowerCase() !== '.webp') problems.push(`${output}: the output must end in .webp.`)
  else if (outputs.has(output)) problems.push(`${output}: named twice.`)
  else if (await stat(output).catch(() => null)) problems.push(`${output}: already exists. Delete it first to replace it.`)
  outputs.add(output)
}
if (problems.length) fail(problems.join('\n'))

await inParallel(pairs.map(([input, output]) => async () => {
  const { data, width, height } = await preparePhoto(input, { maxEdge, quality })
  await mkdir(dirname(output), { recursive: true })
  await writeFile(output, data, { flag: 'wx' })
  console.log(`  ${output}  ${width}×${height}  ${Math.round(data.length / 1024)} KB`)
}), Math.min(4, availableParallelism())).catch(error => fail(error.message))
