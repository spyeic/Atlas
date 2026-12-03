import { describe, expect, it } from 'vitest'
import { coverHeight, coverWidth, journeyCoverMap } from './journey-cover-map'

describe('journey cover registration', () => {
  it('aligns the Florida sheet corners and route coordinates in one frame', () => {
    const map = journeyCoverMap([[[-81.8, 24.55], [-80.19, 25.77]]])!
    const [sheet] = map.sheets
    expect(sheet.file).toBe('south-florida.webp')
    const [left, top] = map.locate([-83, 27])
    const [right, bottom] = map.locate([-79, 23.6])
    expect(sheet.x).toBeCloseTo(left)
    expect(sheet.y).toBeCloseTo(top)
    expect(sheet.x + sheet.width).toBeCloseTo(right)
    expect(sheet.y + sheet.height).toBeCloseTo(bottom)
    expect(map.start).toEqual(map.locate([-81.8, 24.55]))
    expect(map.end).toEqual(map.locate([-80.19, 25.77]))
  })

  it('keeps date-line routes close together and fills both sides with world imagery', () => {
    const map = journeyCoverMap([[[179, -16], [-179, -16]], [[-178.8, -16], [-178.7, -16]]])!
    expect(map.sheets.map(sheet => sheet.file)).toEqual(['world.webp', 'world.webp'])
    expect(map.path.split('M')).toHaveLength(3)
    expect(map.start[0]).toBeCloseTo(30)
    expect(map.end[0]).toBeCloseTo(coverWidth - 30)
    expect(map.end[1]).toBeCloseTo(coverHeight / 2)
  })
})
