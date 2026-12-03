import type { Coordinate } from '../contract'
import { longitudeCenter, projectSegment } from '../map/geometry'

export const coverWidth = 360
export const coverHeight = 240

type Point = [x: number, y: number]
type Bounds = { left: number; top: number; width: number; height: number }

// The bundled relief sheets use the same north-down, normalized Web Mercator
// space as XYZ tiles. Keep longitude unwrapped so routes can cross the date line.
function mercator(latitude: number, longitude: number): Point {
  const radians = latitude * Math.PI / 180
  return [(longitude + 180) / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2]
}

function regionalSheet(file: string, west: number, south: number, east: number, north: number) {
  const [left, top] = mercator(north, west)
  const [right, bottom] = mercator(south, east)
  return { file, left, top, width: right - left, height: bottom - top }
}

const westernSheet = { file: 'west.webp', left: 17 / 128, top: 42 / 128, width: 14 / 128, height: 13 / 128 }
const coastalSheets = [
  regionalSheet('south-florida.webp', -83, 23.6, -79, 27),
  regionalSheet('southern-california.webp', -119, 32, -116, 34.5),
]

function intersects(a: Bounds, b: Bounds) {
  return a.left < b.left + b.width && b.left < a.left + a.width
    && a.top < b.top + b.height && b.top < a.top + a.height
}

function contains(outer: Bounds, inner: Bounds) {
  return inner.left >= outer.left && inner.top >= outer.top
    && inner.left + inner.width <= outer.left + outer.width
    && inner.top + inner.height <= outer.top + outer.height
}

export function journeyCoverMap(segments: Coordinate[][]) {
  const lines = segments.filter(segment => segment.length > 1)
  if (!lines.length) return null

  const center = longitudeCenter(lines.flat())
  const projected = lines.map(line => projectSegment(line, center).map(([lat, lon]) => mercator(lat, lon)))
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const [x, y] of projected.flat()) {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  const pad = 30
  const scale = Math.min(
    (coverWidth - 2 * pad) / Math.max(maxX - minX, 0.0001),
    (coverHeight - 2 * pad) / Math.max(maxY - minY, 0.0001),
  )
  const frame = {
    left: (minX + maxX - coverWidth / scale) / 2,
    top: (minY + maxY - coverHeight / scale) / 2,
    width: coverWidth / scale,
    height: coverHeight / scale,
  }
  const pixel = ([x, y]: Point): Point => [(x - frame.left) * scale, (y - frame.top) * scale]
  const sheets = []
  for (let wrap = Math.floor(frame.left); wrap < frame.left + frame.width; wrap++) {
    const closeup = coastalSheets
      .map(sheet => ({ ...sheet, left: sheet.left + wrap }))
      .find(sheet => contains(sheet, frame))
    if (closeup) {
      sheets.push(closeup)
      continue
    }
    const west = { ...westernSheet, left: westernSheet.left + wrap }
    if (!contains(west, frame)) sheets.push({ file: 'world.webp', left: wrap, top: 0, width: 1, height: 1 })
    if (intersects(west, frame)) sheets.push(west)
  }
  const path = projected.map(line => {
    // Subpixel rounding trims redundant vertices without cutting route corners.
    const vertices = line.map(point => pixel(point).map(value => value.toFixed(1)).join(' '))
    return vertices.filter((vertex, i) => vertex !== vertices[i - 1]).map((vertex, i) => `${i ? 'L' : 'M'}${vertex}`).join('')
  }).join('')
  return {
    path,
    start: pixel(projected[0][0]),
    end: pixel(projected[projected.length - 1].at(-1)!),
    locate: (coordinate: Coordinate) => {
      const [[lat, lon]] = projectSegment([coordinate], center)
      return pixel(mercator(lat, lon))
    },
    sheets: sheets.map(sheet => ({
      file: sheet.file,
      x: (sheet.left - frame.left) * scale,
      y: (sheet.top - frame.top) * scale,
      width: sheet.width * scale,
      height: sheet.height * scale,
    })),
  }
}
