import { describe, expect, it } from 'vitest'
import { photoRatio, placeInColumns } from './photo-layout'

describe('photoRatio', () => {
  it('keeps a photograph’s own shape between a 3:4 portrait and a 2:1 panorama', () => {
    expect(photoRatio({ src: 'a', alt: '', width: 1920, height: 1440 })).toBeCloseTo(4 / 3)
    expect(photoRatio({ src: 'a', alt: '', width: 1440, height: 1920 })).toBeCloseTo(3 / 4)
    expect(photoRatio({ src: 'a', alt: '', width: 1080, height: 2340 })).toBeCloseTo(3 / 4)
    expect(photoRatio({ src: 'a', alt: '', width: 6000, height: 1000 })).toBe(2)
    expect(photoRatio({ src: 'a', alt: '' })).toBeUndefined()
  })
})

describe('placeInColumns', () => {
  it('drops each item, in order, into the shorter column', () => {
    // A landscape, then two portraits: the third goes under the short landscape, not below the portrait.
    const { places, height } = placeInColumns([150, 260, 260, 150], 10)
    expect(places).toEqual([
      { column: 0, top: 0 },
      { column: 1, top: 0 },
      { column: 0, top: 160 },
      { column: 1, top: 270 },
    ])
    expect(height).toBe(420)
  })

  it('prefers the left column on a tie and handles an empty wall', () => {
    expect(placeInColumns([100, 100, 100], 0).places.map((place) => place.column)).toEqual([0, 1, 0])
    expect(placeInColumns([], 10)).toEqual({ places: [], height: 0 })
  })
})
