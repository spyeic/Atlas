import { describe, expect, it } from 'vitest'
import template from '../templates/trip.geojson?raw'
import { issues, trips } from './data'
import { loadTrips } from './trip-data'

const geometry = { type: 'LineString', coordinates: [[-122, 45, 10], [-121, 46]] }
const json = JSON.stringify
const feature = (properties: Record<string, unknown>) => json({ type: 'Feature', properties, geometry })
const resolvePhoto = (src: string) => src === 'cover.webp' ? '/assets/cover.webp' : undefined

describe('loadTrips', () => {
  it('normalizes bare routes and supplies defaults for missing metadata', () => {
    const result = loadTrips({ 'river-drive.geojson': json(geometry) }, resolvePhoto)
    expect(result.issues).toEqual([])
    expect(result.trips[0]).toMatchObject({
      id: 'river-drive',
      title: 'River Drive',
      region: 'Unspecified region',
      source: 'planned',
      demo: false,
      segments: [[[-122, 45], [-121, 46]]],
      photos: [],
      stops: [],
      days: [],
    })
    expect(result.trips[0].cover).toBeUndefined()
  })

  it('preserves separate geometry segments and resolves local photos', () => {
    const lines = [geometry.coordinates, [[-120, 44], [-119, 43]]]
    const result = loadTrips({
      'drive.geojson': json({
        type: 'Feature',
        properties: { cover: { src: 'cover.webp', alt: 'A coast road' } },
        geometry: { type: 'MultiLineString', coordinates: lines },
      }),
    }, resolvePhoto)
    expect(result.issues).toEqual([])
    expect(result.trips[0].segments).toEqual([[[-122, 45], [-121, 46]], lines[1]])
    expect(result.trips[0].cover).toMatchObject({ src: '/assets/cover.webp', alt: 'A coast road' })
  })

  it('carries measured photo sizes and drops unusable ones', () => {
    const sized = (width: number) => () => ({ src: '/assets/cover.webp', width, height: 1920 })
    const load = (resolve: ReturnType<typeof sized>) =>
      loadTrips({ 'drive.geojson': feature({ cover: { src: 'cover.webp', alt: 'A coast road' } }) }, resolve).trips[0].cover
    expect(load(sized(1440))).toEqual({ src: '/assets/cover.webp', alt: 'A coast road', caption: undefined, width: 1440, height: 1920 })
    expect(load(sized(0))).not.toHaveProperty('width')
  })

  it('sorts trips by start date and preserves path order for ties and missing start dates', () => {
    const result = loadTrips({
      'f-first.geojson': feature({ startDate: '2024-12-31', endDate: '2025-01-03' }),
      'e-same-day.geojson': feature({ startDate: '2025-01-01' }),
      'd-undated.geojson': json(geometry),
      'c-same-day.geojson': feature({ startDate: '2025-01-01' }),
      'b-last.geojson': feature({ startDate: '2025-01-02' }),
      'a-end-only.geojson': feature({ endDate: '2024-12-30' }),
    }, resolvePhoto)
    expect(result.issues).toEqual([])
    expect(result.trips.map((trip) => trip.id)).toEqual([
      'f-first', 'c-same-day', 'e-same-day', 'b-last', 'a-end-only', 'd-undated',
    ])
  })

  it('reports invalid files independently of valid files in stable path order', () => {
    const result = loadTrips({
      'z-bad-geometry.geojson': json({ ...geometry, coordinates: [[-122, 95], [-121, 46]] }),
      'y-duplicate.geojson': feature({ id: 'keep' }),
      'x-bad-day.geojson': feature({ days: [{ title: 'Day one', stopIds: ['unknown'] }] }),
      'w-bad-date.geojson': feature({ startDate: '2025-02-30' }),
      'v-bad-photo.geojson': feature({ cover: { src: 'missing.webp', alt: 'Cliffs' } }),
      'b-short-line.geojson': json({ ...geometry, coordinates: [[-122, 45]] }),
      'b-broken-json.geojson': '{',
      'a-valid.geojson': feature({ id: 'keep' }),
    }, resolvePhoto)
    expect(result.trips.map((trip) => trip.id)).toEqual(['keep'])
    expect(result.issues).toEqual([
      expect.stringContaining('b-broken-json.geojson'),
      expect.stringContaining('at least two positions'),
      expect.stringContaining('content/photos'),
      expect.stringContaining('calendar date'),
      expect.stringContaining('known stop ID'),
      expect.stringContaining('duplicate trip ID "keep"'),
      expect.stringContaining('longitude, latitude'),
    ])
  })
})

describe('bundled trips', () => {
  it('loads the two 2026 personal itineraries with road geometry for each driving day', () => {
    expect(issues).toEqual([])
    for (const [id, days] of [['oregon-coast-loop', 3], ['cascade-california-loop', 6]] as const) {
      const trip = trips.find(t => t.id === id)!
      expect(trip.demo).toBe(false)
      expect(trip.source).toBe('reconstructed')
      expect(trip.days).toHaveLength(days)
      expect(trip.days.flatMap(day => day.segments ?? [])).toEqual(trip.segments)
    }
    const june = trips.find(t => t.id === 'cascade-california-loop')!
    expect(june.days[2].segments ?? []).toHaveLength(0)
  })

  it('measures each bundled photograph so portraits keep their shape', () => {
    const photos = trips.flatMap(trip => [trip.cover, ...trip.photos, ...trip.stops.map(stop => stop.photo)]).filter(photo => photo !== undefined)
    expect(photos.length).toBeGreaterThan(0)
    for (const photo of photos) expect(photo).toMatchObject({ width: expect.any(Number), height: expect.any(Number) })
    const road = trips.find(t => t.id === 'sedona-monument-valley-loop')!.photos.find(photo => photo.src.includes('monument-valley-road'))!
    expect([road.width, road.height]).toEqual([1440, 1920])
  })

  it('accepts the starter template without loading it into the app', () => {
    const result = loadTrips({ 'example-trip.geojson': template }, resolvePhoto)
    expect(result.issues).toEqual([])
    expect(result.trips.map((trip) => trip.id)).toEqual(['example-trip'])
    expect(trips.some((trip) => trip.id === 'example-trip')).toBe(false)
  })
})
