import { describe, expect, it } from 'vitest'
import type { Trip } from '../contract'
import { orderJourneys } from './journey-order'

// As loadTrips returns them: oldest first, undated last.
const trip = (id: string, startDate?: string, distanceKm?: number) => ({ id, startDate, distanceKm }) as Trip
const trips = [
  trip('keys', '2025-01-02', 520),
  trip('coast', '2025-09-20', 895),
  trip('oregon', '2026-03-20', 1197),
  trip('twin', '2026-04-01', 1197),
  trip('sedona', '2026-11-27'),
  trip('someday', undefined, 300),
  trip('blank'),
]
const ids = (list: Trip[]) => list.map((t) => t.id)

describe('orderJourneys', () => {
  it('lists the newest first and keeps undated journeys at the end', () => {
    expect(ids(orderJourneys(trips, 'newest'))).toEqual(['sedona', 'twin', 'oregon', 'coast', 'keys', 'someday', 'blank'])
  })

  it('keeps the chronological order for oldest first', () => {
    expect(orderJourneys(trips, 'oldest')).toBe(trips)
  })

  it('lists the longest first, newest first among equals, and journeys without a distance last', () => {
    expect(ids(orderJourneys(trips, 'longest'))).toEqual(['twin', 'oregon', 'coast', 'keys', 'someday', 'sedona', 'blank'])
  })

  it('leaves the input untouched', () => {
    const before = ids(trips)
    orderJourneys(trips, 'newest')
    orderJourneys(trips, 'longest')
    expect(ids(trips)).toEqual(before)
  })
})
