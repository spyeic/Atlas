import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const coast = 'trip/oregon-coast-loop'
const homeLink = (page) => page.getByRole('link', { name: /Oregon Coast Loop/ }).first()
const heading = (page, name) => page.getByRole('heading', { name, exact: true })
const mapBadge = (page, name) => page.getByRole('button', { name: new RegExp(name + '$') })
const mapIdle = (page) => expect(page.locator('.mm-map[data-idle]')).toBeAttached({ timeout: 20_000 })
const pageErrors = new WeakMap()

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('milemark.language')) localStorage.setItem('milemark.language', 'en') })
  const errors = []
  pageErrors.set(page, errors)
  // WebKit reports a third-party map tile fetch that the map cancels mid-flight (a fast camera change or
  // navigation) as a failed access-control check, which MapLibre leaves unhandled. Those are not app errors.
  const cancelledTile = /(elevation-tiles-prod|tiles\.openfreemap\.org).*access control checks/
  page.on('pageerror', (error) => { if (!cancelledTile.test(error.message)) errors.push(error.message) })
  // Isolate the deployed app from third-party street tiles during deterministic tests.
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
})

test.afterEach(async ({ page }, info) => {
  const errors = pageErrors.get(page)
  await info.attach('page-errors.json', { body: JSON.stringify(errors), contentType: 'application/json' })
  expect(errors).toEqual([])
})

test('navigation works without the View Transition API', async ({ page }) => {
  await page.addInitScript(() => {
    delete Document.prototype.startViewTransition
  })
  await page.goto('./')
  expect(await page.evaluate(() => 'startViewTransition' in document)).toBe(false)
  await homeLink(page).click()
  await expect(heading(page, 'Oregon Coast Loop')).toBeFocused()
})

test('index, day and stop selection, history and deep links', async ({ page }) => {
  await page.goto('./')
  await expect(homeLink(page)).toBeVisible()
  await homeLink(page).click()
  await expect(heading(page, 'Oregon Coast Loop')).toBeVisible()
  await expect(page).toHaveURL(new RegExp('/' + coast + '$'))
  await page.getByRole('navigation', { name: 'Days of this journey' }).getByRole('link', { name: 'Day 2' }).click()
  await expect(page).toHaveURL(/day\/2$/)
  const stop = page.getByRole('link', { name: 'Otter Rock', exact: true })
  await stop.click()
  await expect(page).toHaveURL(/stop\/otter-rock$/)
  await expect(stop).toHaveAttribute('aria-expanded', 'true')
  await page.reload()
  await expect(stop).toHaveAttribute('aria-expanded', 'true')
  await page.goBack()
  await expect(page).toHaveURL(/day\/2$/)
  await expect(stop).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(new RegExp('/' + coast + '$'))
})

test('map hover, zoom, reset and marker selection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const badge = mapBadge(page, 'Oregon Coast Loop')
  await expect(badge).toBeVisible()
  await mapIdle(page)
  await homeLink(page).hover()
  await expect(mapBadge(page, 'Cascades and California')).toHaveAttribute('data-dim', 'true')
  await expect(badge).toHaveAttribute('data-hover', 'true')
  const scale = page.locator('.maplibregl-ctrl-scale').first()
  const readScale = () => scale.evaluate((element) => [element.textContent, element.offsetWidth])
  const initial = await readScale()
  await page.locator('.maplibregl-canvas').hover({position: {x: 75, y: 110}})
  await page.mouse.wheel(0, -180)
  await expect.poll(readScale).not.toEqual(initial)
  await page.getByRole('button', {name: 'Reset map view'}).click()
  await expect.poll(readScale).toEqual(initial)
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  await expect.poll(readScale).not.toEqual(initial)
  await page.getByRole('button', { name: 'Reset map view' }).click()
  await expect.poll(readScale).toEqual(initial)
  await badge.click()
  await expect(heading(page, 'Oregon Coast Loop')).toBeVisible()
  await page.getByRole('button', { name: 'Otter Rock', exact: true }).click()
  await expect(page).toHaveURL(/stop\/otter-rock$/)
  await expect(page.getByRole('link', { name: 'Otter Rock', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('button', { name: 'Otter Rock', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('stop cards and map pills highlight each other', async ({ page }) => {
  await page.goto('./' + coast)
  await expect(heading(page, 'Oregon Coast Loop')).toBeVisible()
  await mapIdle(page)
  const pill = page.getByRole('button', { name: 'Yachats', exact: true })
  const card = page.locator('.stop').filter({ has: page.getByRole('link', { name: 'Yachats', exact: true }) })
  await card.hover()
  await expect(pill).toHaveAttribute('data-hover', 'true')
  await page.mouse.move(0, 0)
  await expect(pill).toHaveAttribute('data-hover', 'false')
  await pill.hover()
  await expect(card).toHaveAttribute('data-hover', 'true')
  await page.getByRole('link', { name: 'Yachats', exact: true }).focus()
  await expect(pill).toHaveAttribute('data-hover', 'true')
})

test('keyboard can pan the map and leave the map controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const canvas = page.locator('.maplibregl-canvas')
  await mapIdle(page)
  const pin = page.locator('.mm-pin-anchor').first()
  await canvas.focus()
  await expect(canvas).toBeFocused()
  const initial = await pin.evaluate((element) => element.style.transform)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => pin.evaluate((element) => element.style.transform)).not.toBe(initial)
  await page.keyboard.press('Shift+Tab')
  await expect(canvas).not.toBeFocused()
})

test('keyboard activation of an itinerary with reduced motion', async ({ page, browserName }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    globalThis.__milemarkTransitions = 0
    const original = document.startViewTransition
    if (original) document.startViewTransition = (...args) => {
      globalThis.__milemarkTransitions++
      return original.apply(document, args)
    }
  })
  await page.goto('./')
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(page.getByRole('button', { name: /skip to/i }).first()).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: /Index of journeys/ })).toBeFocused()
  await homeLink(page).focus()
  await page.keyboard.press('Enter')
  await expect(heading(page, 'Oregon Coast Loop')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Itinerary' })).toBeVisible()
  expect(await page.evaluate(() => globalThis.__milemarkTransitions)).toBe(0)
})

test('unknown routes and failed basemap remain navigable', async ({ page }) => {
  // No vector tiles and no bundled relief: the overview map takes over and reports what is missing.
  await page.route('https://tiles.openfreemap.org/**', (route) => route.abort())
  await page.route('**/cartography/*.webp', (route) => route.abort())
  await page.goto('./trip/missing-journey')
  await expect(page.getByRole('status').filter({ hasText: 'missing-journey' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: /detailed map could not load/i })).toBeVisible()
  await homeLink(page).click()
  await expect(heading(page, 'Oregon Coast Loop')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: /basemap detail could not load/i })).toBeVisible()
  await expect(page.locator('.trip__cover')).toHaveCount(0)
})

test('without WebGL the overview map keeps routes and markers usable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return /webgl/.test(type) ? null : original.call(this, type, ...rest)
    }
  })
  await page.goto('./')
  const scale = page.locator('.leaflet-control-scale-line').first()
  await expect(scale).toBeVisible()
  const measure = () => scale.evaluate(el => [el.textContent, el.offsetWidth])
  const before = await measure()
  await page.locator('.atlas-leaflet').hover({position: {x: 75, y: 110}})
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -8)
  await expect.poll(measure).not.toEqual(before)

  await expect(page.getByRole('status').filter({ hasText: /cannot draw the detailed map/i })).toBeVisible()
  await expect(page.locator('.atlas-leaflet')).toBeAttached()
  await mapBadge(page, 'Oregon Coast Loop').click()
  await expect(heading(page, 'Oregon Coast Loop')).toBeVisible()
})

test('style comparison page still opens all three options', async ({ page }) => {
  await page.goto('./map-options.html')
  await expect(page.locator('.mo-panel')).toHaveCount(3)
  await expect(page.locator('.mo-panel .maplibregl-canvas')).toHaveCount(3)
})

test.describe('mobile with touch input', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('layout fits the viewport and trip links remain operable', async ({ page }) => {
    await page.goto('./')
    await expect(homeLink(page)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await page.getByRole('link', { name: /Cascades and California/ }).first().tap()
    await expect(heading(page, 'Cascades and California')).toBeVisible()
    await heading(page, 'Itinerary').scrollIntoViewIfNeeded()
    await expect(heading(page, 'Itinerary')).toBeVisible()
    await expect(page.getByRole('heading', { name: /Photographs/ })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

for (const [name, path, ready] of [
  ['index', '', (page) => homeLink(page)],
  ['trip detail', coast, (page) => heading(page, 'Oregon Coast Loop')],
]) {
  test(`axe WCAG 2.2 A/AA on ${name}`, async ({ page }, info) => {
    await page.goto('./' + path)
    await expect(ready(page)).toBeVisible()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const scan = await new AxeBuilder({ page }).withTags([
      'wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa',
    ]).analyze()
    await info.attach('axe.json', { body: JSON.stringify(scan.violations, null, 2), contentType: 'application/json' })
    expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }))).toEqual([])
  })
}
