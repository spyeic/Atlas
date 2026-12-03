import type { Photo } from '../contract'

/** The tallest and widest shapes a photograph keeps before it is cropped: a 3:4 portrait and a 2:1 panorama. */
export const TALLEST = 3 / 4
export const WIDEST = 2

/** The photograph's own width-to-height ratio, held between 3:4 and 2:1, or undefined when its size is unknown. */
export function photoRatio(photo: Photo): number | undefined {
  if (!photo.width || !photo.height) return undefined
  return Math.min(WIDEST, Math.max(TALLEST, photo.width / photo.height))
}

export type Place = { column: number; top: number }

/**
 * Waterfall placement: each item, in order, goes to the top of the shortest column,
 * the leftmost on a tie. Returns each item's column and offset, and the total height.
 */
export function placeInColumns(heights: number[], gap: number, columns = 2): { places: Place[]; height: number } {
  const bottoms = Array<number>(columns).fill(0)
  const places = heights.map((height) => {
    const column = bottoms.indexOf(Math.min(...bottoms))
    const top = bottoms[column]
    bottoms[column] = top + height + gap
    return { column, top }
  })
  return { places, height: places.length ? Math.max(...bottoms) - gap : 0 }
}
