import { describe, expect, it } from 'vitest'
import { comparisonTrip } from '../demo/options/comparison-trip'
import { chineseTrip } from './localized-trips'

describe('Chinese edition of demo trips', () => {
  it('keeps geographic names as authored and translates only prose', () => {
    for (const trip of [comparisonTrip]) {
      const zh = chineseTrip(trip)
      expect(zh.title).toBe(trip.title)
      expect(zh.region).toBe(trip.region)
      expect(zh.stops.map((s) => s.name)).toEqual(trip.stops.map((s) => s.name))
      expect(zh.cover?.caption).toBe(trip.cover?.caption)
      expect(zh.description).not.toBe(trip.description)
      for (const [i, day] of zh.days.entries()) expect(day.title).not.toBe(trip.days[i].title)
    }
  })

  it('keeps place names in English inside translated prose', () => {
    const coast = chineseTrip(comparisonTrip)
    expect(coast.days[1].title).toBe('Monterey 至 Cambria')
    expect(coast.description).toContain('Big Sur')
    expect(coast.description).toMatch(/[一-鿿]/)
  })
})
