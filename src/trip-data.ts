import type { Coordinate, Day, Photo, Stop, Trip } from './contract'

type Fields = Record<string, unknown>
/** Maps an authored path to its URL, optionally with the image's pixel size. */
export type ResolvePhoto = (src: string) => string | { src: string; width?: number; height?: number } | undefined

function invalid(field: string, expected: string): never {
  throw new Error(`${field} must be ${expected}`)
}

function object(value: unknown, field: string): Fields {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    invalid(field, 'an object')
  }
  return value as Fields
}

function list(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) invalid(field, 'an array')
  return value
}

function string(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) invalid(field, 'a non-empty string')
  return value.trim()
}

function optionalString(value: unknown, field: string): string | undefined {
  return value === undefined ? undefined : string(value, field)
}

function identifier(value: unknown, field: string): string {
  const id = string(value, field)
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) invalid(field, 'a lowercase slug')
  return id
}

function coordinate(value: unknown, field: string): Coordinate {
  const position = list(value, field)
  const [lon, lat] = position
  if (
    position.length < 2 || position.length > 3 ||
    position.some((part) => typeof part !== 'number' || !Number.isFinite(part)) ||
    typeof lon !== 'number' || Math.abs(lon) > 180 ||
    typeof lat !== 'number' || Math.abs(lat) > 90
  ) {
    invalid(field, 'a [longitude, latitude] position with optional elevation')
  }
  return [lon, lat]
}

function line(value: unknown, field: string): Coordinate[] {
  const points = list(value, field)
  if (points.length < 2) invalid(field, 'a line with at least two positions')
  return points.map((point, index) => coordinate(point, `${field}[${index}]`))
}

function multiLine(value: unknown, field: string): Coordinate[][] {
  const lines = list(value, field)
  if (!lines.length) invalid(field, 'a non-empty array of lines')
  return lines.map((segment, index) => line(segment, `${field}[${index}]`))
}

function geometry(value: unknown, field = 'geometry'): Coordinate[][] {
  const shape = object(value, field)
  const path = `${field}.coordinates`
  if (shape.type === 'LineString') return [line(shape.coordinates, path)]
  if (shape.type === 'MultiLineString') return multiLine(shape.coordinates, path)
  return invalid(`${field}.type`, 'LineString or MultiLineString')
}

function date(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined
  const text = string(value, field)
  const parsed = new Date(text)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(parsed.valueOf()) ||
    parsed.toISOString().slice(0, 10) !== text) {
    invalid(field, 'a calendar date in YYYY-MM-DD format')
  }
  return text
}

function photo(value: unknown, field: string, resolve: ResolvePhoto): Photo {
  const entry = object(value, field)
  const file = string(entry.src, `${field}.src`)
  const resolved = resolve(file)
  if (!resolved) invalid(`${field}.src`, `an existing path under content/photos (received "${file}")`)
  const image: Exclude<ReturnType<ResolvePhoto>, string | undefined> = typeof resolved === 'string' ? { src: resolved } : resolved
  const { src, width = 0, height = 0 } = image
  const measured = width > 0 && height > 0
  return {
    src,
    alt: string(entry.alt, `${field}.alt`),
    caption: optionalString(entry.caption, `${field}.caption`),
    ...(measured ? { width, height } : {}),
  }
}

function readTrip(value: unknown, fallbackId: string, resolve: ResolvePhoto): Trip {
  const root = object(value, 'GeoJSON')
  const feature = root.type === 'Feature'
  const fields = feature && root.properties != null ? object(root.properties, 'properties') : {}
  const segments = geometry(feature ? root.geometry : root)
  const id = identifier(fields.id ?? fallbackId, 'id')
  const color = string(fields.color ?? '#347c69', 'color')
  if (!/^#[0-9a-f]{6}$/i.test(color)) invalid('color', 'a six-digit hex color')

  const source = fields.source ?? 'planned'
  if (source !== 'planned' && source !== 'reconstructed' && source !== 'recorded') {
    invalid('source', 'planned, reconstructed or recorded')
  }
  const demo = fields.demo ?? false
  if (typeof demo !== 'boolean') invalid('demo', 'a boolean')

  const startDate = date(fields.startDate, 'startDate')
  const endDate = date(fields.endDate, 'endDate')
  if (startDate && endDate && endDate < startDate) invalid('endDate', 'on or after startDate')

  const distanceKm = fields.distanceKm
  if (distanceKm !== undefined &&
    (typeof distanceKm !== 'number' || !Number.isFinite(distanceKm) || distanceKm < 0)) {
    invalid('distanceKm', 'a finite non-negative number')
  }

  const stopIds = new Set<string>()
  const stops: Stop[] = list(fields.stops ?? [], 'stops').map((value, index) => {
    const path = `stops[${index}]`
    const entry = object(value, path)
    const stopId = identifier(entry.id, `${path}.id`)
    if (stopIds.has(stopId)) invalid(`${path}.id`, `unique (duplicate "${stopId}")`)
    stopIds.add(stopId)
    return {
      id: stopId,
      name: string(entry.name, `${path}.name`),
      coordinates: coordinate(entry.coordinates, `${path}.coordinates`),
      description: optionalString(entry.description, `${path}.description`),
      photo: entry.photo === undefined ? undefined : photo(entry.photo, `${path}.photo`, resolve),
    }
  })

  const days: Day[] = list(fields.days ?? [], 'days').map((value, index) => {
    const path = `days[${index}]`
    const entry = object(value, path)
    const dayStops = list(entry.stopIds ?? [], `${path}.stopIds`).map((value, stopIndex) => {
      const field = `${path}.stopIds[${stopIndex}]`
      const stopId = identifier(value, field)
      if (!stopIds.has(stopId)) invalid(field, `a known stop ID (received "${stopId}")`)
      return stopId
    })
    let daySegments: Coordinate[][] | undefined
    if (entry.segmentIndices !== undefined) {
      if (entry.segments !== undefined) invalid(path, 'either segmentIndices or segments')
      daySegments = list(entry.segmentIndices, path + '.segmentIndices').map((index) => {
        if (typeof index !== 'number' || !Number.isInteger(index) || !segments[index]) {
          return invalid(path + '.segmentIndices', 'valid zero-based trip segment indices')
        }
        return segments[index]
      })
    } else if (entry.segments !== undefined) {
      daySegments = multiLine(entry.segments, path + '.segments')
    }
    if (new Set(dayStops).size !== dayStops.length) invalid(`${path}.stopIds`, 'unique within the day')
    return {
      title: string(entry.title, `${path}.title`),
      description: optionalString(entry.description, `${path}.description`),
      stopIds: dayStops,
      segments: daySegments,
    }
  })

  return {
    id,
    title: string(fields.title ?? id.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' '), 'title'),
    region: string(fields.region ?? 'Unspecified region', 'region'),
    color,
    demo,
    source,
    description: optionalString(fields.description, 'description'),
    startDate,
    endDate,
    distanceKm,
    cover: fields.cover === undefined ? undefined : photo(fields.cover, 'cover', resolve),
    photos: list(fields.photos ?? [], 'photos').map((value, index) => photo(value, `photos[${index}]`, resolve)),
    days,
    stops,
    segments,
  }
}

export function loadTrips(files: Record<string, string>, resolvePhoto: ResolvePhoto): { trips: Trip[]; issues: string[] } {
  const trips: Trip[] = []
  const issues: string[] = []
  const ids = new Set<string>()
  for (const path of Object.keys(files).sort()) {
    try {
      const stem = (path.split('/').at(-1) ?? '').replace(/\.geojson$/, '')
      const trip = readTrip(JSON.parse(files[path]), stem, resolvePhoto)
      if (ids.has(trip.id)) throw new Error(`duplicate trip ID "${trip.id}"`)
      ids.add(trip.id)
      trips.push(trip)
    } catch (error) {
      issues.push(`${path}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  trips.sort((a, b) => {
    if (a.startDate === b.startDate) return 0
    if (a.startDate === undefined) return 1
    if (b.startDate === undefined) return -1
    // Validated YYYY-MM-DD strings sort chronologically without a time zone.
    return a.startDate < b.startDate ? -1 : 1
  })
  return { trips, issues }
}
