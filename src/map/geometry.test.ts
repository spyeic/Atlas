import { describe, expect, it } from 'vitest'
import type { Coordinate } from '../contract'
import { longitudeCenter, projectPoint, projectSegment } from './geometry'

describe('atlas camera coordinates', () => {
  it('frames an antimeridian crossing in its two-degree extent', () => {
    const points: Coordinate[] = [[179, 18], [-179, 19]]
    const center = longitudeCenter(points)
    const projected = projectSegment(points, center)
    expect(Math.abs(projected[1][1] - projected[0][1])).toBe(2)
    expect(projected[0]).toEqual(projectPoint(points[0], center))
    expect(projected[1]).toEqual(projectPoint(points[1], center))
  })
  it('retains western hemisphere longitudes and clamps polar latitudes', () => {
    expect(longitudeCenter([[-124,40],[-110,35]])).toBe(-117)
    expect(projectPoint([-122,90],-117)).toEqual([85.05,-122])
  })
})
