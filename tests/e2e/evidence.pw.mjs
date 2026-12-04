import { mkdir, writeFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

const evidence = new URL('./artifacts/evidence/', import.meta.url)
const viewports = [[1920, 1080], [1440, 900], [1280, 800], [1024, 768], [768, 1024], [390, 844], [360, 800], [320, 568]]

test('captures viewports and measures cold navigation', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Reference screenshots and paint timings use Chromium.')
  test.setTimeout(90_000)
  await mkdir(evidence, { recursive: true })
  await page.addInitScript(() => localStorage.setItem('atlas.language', 'en'))
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  const measurements = []
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await expect(page.getByRole('link', { name: /Oregon Coast Loop/ }).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await expect(page.locator('.vector-map[data-idle]')).toBeAttached({ timeout: 20_000 })
    await page.screenshot({ path: new URL(`index-${width}x${height}.png`, evidence).pathname, animations: 'disabled' })
  }
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await page.goto('./trip/oregon-coast-loop?view=detail')
    await expect(page.getByRole('heading', { name: 'Oregon Coast Loop', exact: true })).toBeVisible()
    await expect(page.locator('.trip__cover img')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await expect(page.locator('.vector-map[data-idle]')).toBeAttached({ timeout: 20_000 })
    await page.screenshot({ path: new URL(`detail-${width}x${height}.png`, evidence).pathname, animations: 'disabled' })
    await page.goto('./trip/oregon-coast-loop/day/2/stop/otter-rock')
    await expect(page.getByRole('heading', { name: 'Oregon Coast Loop', exact: true })).toBeVisible()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    await expect(page.locator('.vector-map[data-idle]')).toBeAttached({ timeout: 20_000 })
    await page.screenshot({ path: new URL(`selected-stop-${width}x${height}.png`, evidence).pathname, animations: 'disabled' })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./trip/oregon-coast-loop/day/2?view=day')
  await expect(page.locator('[data-day-selected]')).toBeVisible()
  await expect(page.locator('.vector-map[data-idle]')).toBeAttached({ timeout: 20_000 })
  await page.screenshot({ path: new URL('selected-day-1440x900.png', evidence).pathname, animations: 'disabled' })
  const origin = new URL(page.url()).origin
  await page.route('**/*', (route) => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort())
  await page.addInitScript(() => {
    globalThis.__atlasPaint = { lcp: null, cls: 0 }
    new PerformanceObserver((list) => {
      globalThis.__atlasPaint.lcp = list.getEntries().at(-1)?.startTime ?? null
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) globalThis.__atlasPaint.cls += entry.value
    }).observe({ type: 'layout-shift', buffered: true })
  })
  for (const [state, path] of [['index', ''], ['detail', 'trip/oregon-coast-loop']]) {
    for (let run = 1; run <= 3; run++) {
      await page.goto(`./${path}?perf=${state}-${run}`, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      measurements.push({ state, run, ...await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0]
        const fcp = performance.getEntriesByName('first-contentful-paint')[0]
        const resources = performance.getEntriesByType('resource')
        return {
          ...globalThis.__atlasPaint,
          fcp: fcp?.startTime ?? null,
          domContentLoaded: nav.domContentLoadedEventEnd,
          transferBytes: nav.transferSize + resources.reduce((total, resource) => total + resource.transferSize, 0),
          requests: 1 + resources.length,
        }
      }) })
    }
  }
  await writeFile(new URL('metrics.json', evidence), JSON.stringify({ errors, measurements }, null, 2))
  expect(errors).toEqual([])
})
