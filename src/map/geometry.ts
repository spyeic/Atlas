import type { Coordinate, Trip } from '../contract'

export function allCoordinates(trip: Trip): Coordinate[] {
  return [...trip.segments.flat(), ...trip.stops.map(stop => stop.coordinates), ...trip.days.flatMap(day => day.segments?.flat() ?? [])]
}

export function nearestLongitude(longitude: number, center: number) {
  return longitude + 360 * Math.round((center - longitude) / 360)
}

// Cut the world at the largest empty longitude interval so Fiji and Samoa stay neighbors.
export function longitudeCenter(points: Coordinate[]) {
  if (!points.length) return -116
  const values = [...new Set(points.map(([lon]) => ((lon % 360) + 360) % 360))].sort((a, b) => a - b)
  let gap = -1
  let center = 0
  for (let i = 0; i < values.length; i++) {
    const end = values[(i + 1) % values.length] + (i === values.length - 1 ? 360 : 0)
    if (end - values[i] > gap) {
      gap = end - values[i]
      center = (end + values[i] + 360) / 2
    }
  }
  return nearestLongitude(center, 0)
}

export function projectPoint([lon, lat]: Coordinate, center: number): [number, number] {
  return [Math.min(85.05, Math.max(-85.05, lat)), nearestLongitude(lon, center)]
}

export function projectSegment(segment: Coordinate[], center: number) {
  let previous = center
  return segment.map(position => {
    const point = projectPoint(position, previous)
    previous = point[1]
    return point
  })
}
