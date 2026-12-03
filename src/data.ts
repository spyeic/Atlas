import { loadTrips } from './trip-data'

// Import as text so a malformed file can be reported without breaking the build.
const routes = import.meta.glob<string>('../content/trips/**/*.geojson', {
  eager: true,
  import: 'default',
  query: '?raw',
})
const images = import.meta.glob<string>('../content/photos/**/*.{avif,gif,jpeg,jpg,png,webp}', {
  eager: true,
  import: 'default',
  query: '?url',
})

export const { trips, issues } = loadTrips(routes, (src) => images[`../content/photos/${src}`])
