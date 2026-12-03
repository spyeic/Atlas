import { defineConfig } from 'vite'
import { brand } from './src/brand'
import react from '@vitejs/plugin-react'
import { globSync, readFileSync } from 'node:fs'
import { loadTrips } from './src/trip-data'
import { formatPath } from './src/ui/route'
import { resolve } from 'node:path'

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    allowedHosts: ['47.251.120.123', '.eurse.me', 'localhost', '127.0.0.1'],
  },
  build: {
    // Only the style comparison page loads the vector map engine (~1.1 MB, ~330 kB gzip).
    chunkSizeWarningLimit: 1250,
    rollupOptions: {
      // The style comparison is a separate page so the atlas bundle stays free of the vector map engine.
      input: { main: resolve(import.meta.dirname, 'index.html'), options: resolve(import.meta.dirname, 'map-options.html') },
    },
  },
  plugins: [
    react(),
    {
      name: 'static-trip-pages',
      enforce: 'post',
      generateBundle(_, bundle) {
        const index = bundle['index.html']
        if (index?.type !== 'asset') this.error('Missing atlas index.html')
        const content = resolve(import.meta.dirname, 'content')
        const files = Object.fromEntries(globSync('trips/**/*.geojson', { cwd: content })
          .map(path => [path, readFileSync(resolve(content, path), 'utf8')]))
        const photos = new Set(globSync('**/*.{avif,gif,jpeg,jpg,png,webp}', { cwd: resolve(content, 'photos') }))
        const { trips } = loadTrips(files, path => photos.has(path) ? path : undefined)
        for (const trip of trips) {
          const emitPage = (day: number | null, stopId: string | null) => {
            const path = formatPath({ tripId: trip.id, day, stopId }).slice(1)
            this.emitFile({ type: 'asset', fileName: path + '/index.html', source: index.source })
          }
          emitPage(null, null)
          for (const stop of trip.stops) emitPage(null, stop.id)
          trip.days.forEach((day, i) => {
            emitPage(i, null)
            for (const id of new Set(day.stopIds)) emitPage(i, id)
          })
        }
      },
    },
    {
      name: 'atlas-document-title',
      transformIndexHtml(html) {
        const title = brand.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        return html.replace('__ATLAS_TITLE__', () => title)
      },
    },
  ],
})
