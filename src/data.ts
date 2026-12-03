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

const sizes = import.meta.glob<[width: number, height: number] | undefined>('../content/photos/**/*.{avif,gif,jpeg,jpg,png,webp}', {
  eager: true,
  import: 'default',
  query: '?size',
})

export const { trips, issues } = loadTrips(routes, (src) => {
  const key = `../content/photos/${src}`
  const [width, height] = sizes[key] ?? []
  return images[key] && { src: images[key], width, height }
})
