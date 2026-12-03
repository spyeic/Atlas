import { describe, expect, it } from 'vitest'
import { comparisonTrip as coast } from './comparison-trip'
import { buildPreview, routePath, stopFeatures } from './preview'


describe('map options preview', () => {
  it('connects every consecutive stop with road-snapped legs', () => {
    const preview = buildPreview(coast, false)
    expect(preview.snapped).toBe(true)
    expect(coast.segments).toEqual(preview.legs.map(leg => leg.coordinates))
    expect(preview.legs).toHaveLength(coast.stops.length - 1)
    for (const leg of preview.legs) {
      const [lon, lat] = leg.coordinates[0]
      expect(Math.abs(lon - leg.from.coordinates[0]) + Math.abs(lat - leg.from.coordinates[1])).toBeLessThan(0.05)
    }
    expect(preview.distanceKm).toBeGreaterThan(500)
    expect(preview.distanceKm).toBeLessThan(650)
    expect(preview.days.map((day) => day.overnight?.id)).toEqual(['monterey', 'cambria', undefined])
  })

  it('keeps the sketched trip when the road file does not match', () => {
    const preview = buildPreview(coast, true, new Map())
    expect(preview.snapped).toBe(false)
    expect(preview.durationMin).toBeUndefined()
    expect(preview.trip.title).toBe('California Coast')
    expect(preview.stops[0].name).toBe('San Francisco')
    expect(preview.trip.description).toContain('San Francisco')
    expect(preview.trip.description).not.toBe(coast.description)
    expect(preview.placeNames).toContain('Monterey')
  })

  it('walks the whole route for playback', () => {
    const preview = buildPreview(coast, false)
    const path = routePath(preview)
    expect(path.total).toBeCloseTo(preview.distanceKm, -1)
    const [lon, lat] = path.at(0).point
    expect(Math.hypot(lon - coast.stops[0].coordinates[0], lat - coast.stops[0].coordinates[1])).toBeLessThan(0.01)
    expect(stopFeatures(preview).features.filter((f) => f.properties.overnight)).toHaveLength(2)
  })
})
