import coast from '../content/california-coast-trip.geojson?raw'
import cover from '../photos/california-coast.webp'
import { loadTrips } from '../../src/trip-data'

// A stable fixture keeps the three map designs comparable as the personal atlas grows.
const result = loadTrips({ 'california-coast.geojson': coast }, file =>
  file === 'california-coast.webp' ? cover : undefined,
)
if (result.issues.length) throw new Error(result.issues.join('\n'))
export const comparisonTrip = result.trips[0]
