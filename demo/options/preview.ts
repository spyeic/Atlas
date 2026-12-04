import type { FeatureCollection, LineString, Point } from 'geojson'
import type { Coordinate, Stop, Trip } from '../../src/contract'
import { chineseTrip } from '../../src/localized-trips'
import roadsText from '../content/california-coast-roads.geojson?raw'

export const PREVIEW_TRIP_ID = 'california-coast'

export type Leg = {
  index: number
  day: number
  from: Stop
  to: Stop
  /** Kilometres along the road geometry, or along the straight segment when roads are unavailable. */
  distanceKm: number
  /** Car estimate in minutes when the road file supplies one. */
  durationMin?: number
  coordinates: Coordinate[]
}

export type PreviewDay = {
  index: number
  title: string
  description?: string
  stops: Stop[]
  legs: Leg[]
  distanceKm: number
  durationMin?: number
  /** The stop where this day ends, which is where the night is spent unless it is the final day. */
  overnight?: Stop
}

export type Preview = {
  trip: Trip
  stops: Stop[]
  legs: Leg[]
  days: PreviewDay[]
  distanceKm: number
  durationMin?: number
  bounds: [Coordinate, Coordinate]
  /** True when the itinerary uses road-snapped geometry rather than the trip's sketched line. */
  snapped: boolean
  /** Stop names as authored (English for the demo), used to hide duplicate basemap labels. */
  placeNames: string[]
}

type RoadFile = { features?: { properties?: { from?: unknown; to?: unknown; distanceKm?: unknown; durationMin?: unknown }; geometry?: { type?: unknown; coordinates?: unknown } }[] }

const EARTH_KM = 6371.0088
export function haversineKm([lon1, lat1]: Coordinate, [lon2, lat2]: Coordinate): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

export function lineLengthKm(line: Coordinate[]): number {
  let total = 0
  for (let i = 1; i < line.length; i++) total += haversineKm(line[i - 1], line[i])
  return total
}

function isPosition(value: unknown): value is Coordinate {
  return Array.isArray(value) && value.length >= 2 && value.every((n) => typeof n === 'number' && Number.isFinite(n))
}

function parseRoads(text: string): Map<string, { coordinates: Coordinate[]; distanceKm: number; durationMin?: number }> {
  const legs = new Map<string, { coordinates: Coordinate[]; distanceKm: number; durationMin?: number }>()
  let file: RoadFile
  try { file = JSON.parse(text) as RoadFile } catch { return legs }
  for (const feature of file.features ?? []) {
    const { from, to, distanceKm, durationMin } = feature.properties ?? {}
    const coordinates = feature.geometry?.type === 'LineString' && Array.isArray(feature.geometry.coordinates)
      ? feature.geometry.coordinates.filter(isPosition).map(([lon, lat]) => [lon, lat] as Coordinate)
      : []
    if (typeof from !== 'string' || typeof to !== 'string' || coordinates.length < 2) continue
    legs.set(from + '>' + to, {
      coordinates,
      distanceKm: typeof distanceKm === 'number' ? distanceKm : lineLengthKm(coordinates),
      durationMin: typeof durationMin === 'number' ? durationMin : undefined,
    })
  }
  return legs
}

const roads = parseRoads(roadsText)

/**
 * Assemble the comparison itinerary from the atlas trip. Road-snapped legs are used when they
 * connect the trip's own stops; otherwise the trip's sketched line is kept so the preview still opens.
 */
export function buildPreview(source: Trip, chinese: boolean, roadLegs = roads): Preview {
  const trip = chinese ? chineseTrip(source) : source
  const stops = trip.stops
  const dayOf = (stop: Stop) => Math.max(0, trip.days.findIndex((day) => day.stopIds.includes(stop.id)))
  const legs: Leg[] = []
  let snapped = stops.length > 1
  for (let i = 1; i < stops.length; i++) {
    const from = stops[i - 1], to = stops[i]
    const road = roadLegs.get(from.id + '>' + to.id)
    if (!road) snapped = false
    const coordinates = road?.coordinates ?? [from.coordinates, to.coordinates]
    legs.push({ index: i - 1, day: dayOf(to), from, to, coordinates, distanceKm: road?.distanceKm ?? lineLengthKm(coordinates), durationMin: road?.durationMin })
  }
  if (!snapped) {
    // Without a complete road file, fall back to the trip's own segments, split per day where present.
    for (const leg of legs) leg.durationMin = undefined
  }
  const days: PreviewDay[] = trip.days.map((day, index) => {
    const dayStops = stops.filter((stop) => day.stopIds.includes(stop.id))
    const dayLegs = legs.filter((leg) => leg.day === index)
    const known = dayLegs.every((leg) => leg.durationMin !== undefined)
    return {
      index, title: day.title, description: day.description, stops: dayStops, legs: dayLegs,
      distanceKm: dayLegs.reduce((sum, leg) => sum + leg.distanceKm, 0),
      durationMin: known && dayLegs.length ? dayLegs.reduce((sum, leg) => sum + (leg.durationMin ?? 0), 0) : undefined,
      overnight: index < trip.days.length - 1 ? dayStops.at(-1) : undefined,
    }
  })
  const all = (snapped ? legs.flatMap((leg) => leg.coordinates) : trip.segments.flat()).concat(stops.map((stop) => stop.coordinates))
  const lons = all.map(([lon]) => lon), lats = all.map(([, lat]) => lat)
  const bounds: [Coordinate, Coordinate] = all.length
    ? [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]]
    : [[-123, 34], [-119, 38]]
  const known = legs.length > 0 && legs.every((leg) => leg.durationMin !== undefined)
  return {
    trip, stops, legs, days, snapped, bounds, placeNames: source.stops.map((stop) => stop.name),
    distanceKm: snapped ? legs.reduce((sum, leg) => sum + leg.distanceKm, 0) : trip.distanceKm ?? legs.reduce((sum, leg) => sum + leg.distanceKm, 0),
    durationMin: known ? legs.reduce((sum, leg) => sum + (leg.durationMin ?? 0), 0) : undefined,
  }
}

export type StopProps = { id: string; index: number; name: string; day: number; overnight: boolean; first: boolean; last: boolean }
export type LegProps = { leg: number; day: number }

export function routeFeatures(preview: Preview): FeatureCollection<LineString, LegProps> {
  const lines = preview.snapped
    ? preview.legs.map((leg) => ({ coordinates: leg.coordinates, leg: leg.index, day: leg.day }))
    : preview.trip.segments.map((coordinates) => ({ coordinates, leg: -1, day: -1 }))
  return {
    type: 'FeatureCollection',
    features: lines.map(({ coordinates, leg, day }) => ({ type: 'Feature', properties: { leg, day }, geometry: { type: 'LineString', coordinates } })),
  }
}

export function stopFeatures(preview: Preview): FeatureCollection<Point, StopProps> {
  const overnight = new Set(preview.days.map((day) => day.overnight?.id).filter(Boolean))
  return {
    type: 'FeatureCollection',
    features: preview.stops.map((stop, index) => ({
      type: 'Feature', id: index,
      properties: {
        id: stop.id, index, name: stop.name, overnight: overnight.has(stop.id),
        day: Math.max(0, preview.days.findIndex((day) => day.stops.includes(stop))),
        first: index === 0, last: index === preview.stops.length - 1,
      },
      geometry: { type: 'Point', coordinates: stop.coordinates },
    })),
  }
}

/** The whole route as one polyline with cumulative distances, used for drive playback. */
export function routePath(preview: Preview) {
  const points: Coordinate[] = []
  for (const leg of preview.legs) for (const point of leg.coordinates) {
    const last = points.at(-1)
    if (!last || last[0] !== point[0] || last[1] !== point[1]) points.push(point)
  }
  const cumulative = [0]
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + haversineKm(points[i - 1], points[i]))
  const total = cumulative.at(-1) ?? 0
  const legStarts = preview.legs.map((leg) => {
    const start = leg.coordinates[0]
    const at = points.findIndex((p) => p[0] === start[0] && p[1] === start[1])
    return cumulative[Math.max(0, at)]
  })
  function at(km: number): { point: Coordinate; bearing: number; index: number } {
    const target = Math.max(0, Math.min(total, km))
    let lo = 0, hi = cumulative.length - 1
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (cumulative[mid] <= target) lo = mid; else hi = mid }
    const a = points[lo], b = points[hi] ?? a
    const span = cumulative[hi] - cumulative[lo] || 1
    const f = (target - cumulative[lo]) / span
    const point: Coordinate = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
    const rad = Math.PI / 180
    const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad)
    const x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) - Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad)
    return { point, bearing: (Math.atan2(y, x) / rad + 360) % 360, index: lo }
  }
  function slice(km: number): Coordinate[] {
    const { point, index } = at(km)
    return [...points.slice(0, index + 1), point]
  }
  return { points, total, legStarts, at, slice }
}

export function formatDuration(minutes: number | undefined, chinese: boolean): string | null {
  if (minutes === undefined) return null
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60)
  if (chinese) return h ? `${h} 小时${m ? ` ${m} 分` : ''}` : `${m} 分钟`
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`
}
