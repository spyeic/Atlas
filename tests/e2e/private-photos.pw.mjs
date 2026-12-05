import AxeBuilder from '@axe-core/playwright'
import { expect, test as base } from '@playwright/test'
import { webcrypto } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// Seal two public photographs with a throwaway password and serve the resulting v1 collection via Playwright.
const tripId = 'sedona-monument-valley-loop'
const password = 'paper lantern (test only)'
const fixturePhotos = [
  { file: 'd1/bell-rock.webp', alt: 'Test stand-in: Bell Rock under a clear sky.', caption: 'Bell Rock (test)', width: 1920, height: 1440 },
  // Sealed like scripts/encrypt-private-photos.mjs does it: no alt text and no caption.
  { file: 'd2/monument-valley.webp', width: 1440, height: 1920 },
]
const fixtureUrl = '/__fixtures__/private-photos.sealed'

// Override collection discovery for this suite using a dedicated loopback Vite server.
const test = base.extend({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires destructured fixture dependencies.
  fixtureServer: [async ({}, use) => {
    const server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)),
      server: { host: '127.0.0.1', port: 0, hmr: false },
      plugins: [{
        name: 'private-photo-test-fixture',
        enforce: 'pre',
        resolveId(id) {
          if (id === './private-photo-collections') return '\0private-photo-test-fixture'
        },
        load(id) {
          if (id === '\0private-photo-test-fixture') {
            return `export const collections = new Map(${JSON.stringify([[tripId, fixtureUrl]])})`
          }
        },
      }],
    })
    try {
      await server.listen()
      await use(server.resolvedUrls.local[0])
    } finally {
      await server.close()
    }
  }, { scope: 'worker' }],
  baseURL: async ({ fixtureServer }, use) => use(fixtureServer),
})

let sealed

async function seal() {
  const { subtle } = webcrypto
  const photos = await Promise.all(fixturePhotos.map(async ({ file, ...photo }) => ({
    ...photo, mime: 'image/webp',
    base64: (await readFile(new URL(`../../content/photos/${tripId}/${file}`, import.meta.url))).toString('base64'),
  })))
  const salt = webcrypto.getRandomValues(new Uint8Array(16))
  const iv = webcrypto.getRandomValues(new Uint8Array(12))
  const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  const key = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(tripId) }, key, new TextEncoder().encode(JSON.stringify(photos)))
  return Buffer.concat([Buffer.of(1), salt, iv, Buffer.from(ciphertext)])
}

const trip = `./trip/${tripId}`
const pageErrors = new WeakMap()
const section = (page) => page.getByRole('region', { name: /Private photographs|私密照片/ })
const unlocking = { timeout: 20_000 }
// The private section stays hidden until Ctrl or ⌘ + K (brand.privateKey in src/brand.ts) is pressed on the journey
// page. ControlOrMeta is ⌘ on macOS and Ctrl elsewhere, as a reader would press it.
const privateShortcut = 'ControlOrMeta+k'
async function showPrivate(page) {
  await expect(page.locator('#trip-heading')).toBeVisible()
  await page.keyboard.press(privateShortcut)
  await expect(section(page)).toBeVisible()
}

test.beforeAll(async () => { sealed ??= await seal() })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('atlas.language')) localStorage.setItem('atlas.language', 'en') })
  const errors = []
  pageErrors.set(page, errors)
  const cancelledTile = /(elevation-tiles-prod|tiles\.openfreemap\.org).*access control checks/
  page.on('pageerror', (error) => { if (!cancelledTile.test(error.message)) errors.push(error.message) })
  await page.route('https://tile.openstreetmap.org/**', (route) => route.abort())
  await page.route(`**${fixtureUrl}`, (route) => route.fulfill({ body: sealed, contentType: 'application/octet-stream' }))
})

test.afterEach(async ({ page }, info) => {
  const errors = pageErrors.get(page)
  await info.attach('page-errors.json', { body: JSON.stringify(errors), contentType: 'application/json' })
  expect(errors).toEqual([])
})

// A shared link carries the password as ?pwd=…, encoded as URLSearchParams writes it, which is also how the atlas
// carries it on. Only the throwaway test password above is ever used.
const query = new URLSearchParams({ pwd: password }).toString()
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The address of an atlas path (relative to the atlas root) with the password still in it and nothing else. */
const carried = (path, search = query) => new RegExp(`^[a-z]+://[^/]+/${escape(path)}\\?${escape(search)}$`)
const days = (page) => page.getByRole('navigation', { name: 'Days of this journey' })
const sealedRequests = (page) => {
  const seen = { count: 0 }
  page.on('request', (request) => { if (request.url().endsWith(fixtureUrl)) seen.count++ })
  return seen
}
/** Every link the atlas draws to its own pages, as [href, password it carries]; links elsewhere carry no password. */
async function atlasLinks(page) {
  const { links, base } = await page.evaluate(() => ({
    links: [...document.querySelectorAll('a[href]')].map((a) => a.href),
    base: document.baseURI,
  }))
  const root = new URL(base)
  const own = links.map((link) => new URL(link)).filter((url) => url.origin === root.origin &&
    (url.pathname === root.pathname || url.pathname.startsWith(root.pathname + 'trip/')))
  for (const link of links) {
    if (new URL(link).origin !== root.origin) expect(link, 'external link').not.toMatch(/pwd|lantern/i)
  }
  expect(own.length).toBeGreaterThan(0)
  return own.map((url) => [url.href, url.searchParams.get('pwd'), [...url.searchParams.keys()].length, url.hash])
}
async function expectLinksCarry(page, value) {
  for (const [link, carriedPassword, keys, hash] of await atlasLinks(page)) {
    expect([link, carriedPassword, keys, hash]).toEqual([link, value, value === null ? 0 : 1, ''])
  }
}

test('a password link keeps its password through atlas navigation and opens the album without typing', async ({ page, context, baseURL }) => {
  test.setTimeout(120_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Requests to other sites (map tiles, fonts) never see the password, in the address or the referrer.
  const external = []
  page.on('request', (request) => { if (new URL(request.url()).origin !== new URL(baseURL).origin) external.push(request) })

  // From the index, every atlas link carries the password, and the index itself opens nothing.
  await page.goto(`./?${query}`)
  await expect(page.getByRole('heading', { name: 'Index of journeys' })).toBeVisible()
  await expect(page).toHaveURL(carried(''))
  await expectLinksCarry(page, password)

  // A map selection opens the journey with the password still in the address, and the album opens by itself
  // without taking focus from the journey title. Where the journey's map pill collides with a neighbour it is a dot,
  // so it is found by its text.
  await page.locator('.journey-map button', { hasText: 'Sedona and Monument Valley' }).click()
  await expect(page).toHaveURL(carried(trip.slice(2)))
  const region = section(page)
  await expect(region.locator('.photos__grid img')).toHaveCount(2, unlocking)
  await expect(page.locator('#trip-heading')).toBeFocused()
  await expect(region.getByRole('status')).toHaveText('2 private photographs are now shown.')
  await expectLinksCarry(page, password)

  // Map pills, day and stop links and Escape keep the password; the album stays open throughout.
  await page.getByRole('button', { name: 'Monument Valley', exact: true }).click()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/2/stop/monument-valley`))
  await page.locator('#trip-heading').focus()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/2`))
  await days(page).getByRole('link', { name: 'Day 1' }).click()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1`))
  await page.getByRole('link', { name: 'Bell Rock', exact: true }).click()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1/stop/bell-rock`))
  await expectLinksCarry(page, password)
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1`))
  await expect(region.locator('.photos__grid img')).toHaveCount(2)

  // A link opened in a new tab carries it too, and the new page opens the album by itself.
  await context.route(`**${fixtureUrl}`, (route) => route.fulfill({ body: sealed, contentType: 'application/octet-stream' }))
  const [tab] = await Promise.all([
    context.waitForEvent('page'),
    days(page).getByRole('link', { name: 'Day 2' }).click({ modifiers: ['ControlOrMeta'] }),
  ])
  await expect(tab).toHaveURL(carried(`${trip.slice(2)}/day/2`))
  await expect(section(tab).locator('.photos__grid img')).toHaveCount(2, unlocking)
  await tab.close()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1`))

  // Paging to the previous plate, back to the index and into the journey again from its card keeps it.
  await page.getByRole('link', { name: /Previous plate/ }).click()
  await expect(page).toHaveURL(carried('trip/cascade-california-loop'))
  await expectLinksCarry(page, password)
  await page.locator('.trip__crumbs .back-link').click()
  await expect(page).toHaveURL(carried(''))
  await page.locator('a.journey__link', { hasText: 'Sedona and Monument Valley' }).click()
  await expect(page).toHaveURL(carried(trip.slice(2)))
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2)

  // History keeps it in every entry.
  await page.goBack()
  await expect(page).toHaveURL(carried(''))
  await page.goBack()
  await expect(page).toHaveURL(carried('trip/cascade-california-loop'))
  await page.goBack()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1`))
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2)
  await page.goForward()
  await expect(page).toHaveURL(carried('trip/cascade-california-loop'))
  await page.goBack()

  // A reload is a new page: the address still has the password, so the album opens again without typing.
  await page.reload()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1`))
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2, unlocking)
  await expect(page.locator('[data-day-selected]')).toHaveCount(1)

  expect(external.length).toBeGreaterThan(0)
  const leaks = []
  for (const request of external) {
    const referrer = await request.headerValue('referer').catch(() => null)
    if (/pwd|lantern/i.test(request.url() + ' ' + (referrer ?? ''))) leaks.push([request.url(), referrer])
  }
  expect(leaks).toEqual([])
})

test('other query parameters and the fragment stay on load but are left behind by navigation, unlike the password', async ({ page }) => {
  await page.goto(`${trip}/day/1?tag=shared&${query}#photos`)
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2, unlocking)
  await expect(page).toHaveURL(new RegExp(`/day/1\\?tag=shared&${escape(query)}#photos$`))
  await expectLinksCarry(page, password)
  await days(page).getByRole('link', { name: 'Day 2' }).click()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/2`))
})

test('locking by hand keeps the password in the address but holds it back until the shortcut shows the album again', async ({ page }) => {
  test.setTimeout(90_000)
  const sealedFetches = sealedRequests(page)
  await page.goto(`${trip}?${query}`)
  const region = section(page)
  await expect(region.locator('.photos__grid img')).toHaveCount(2, unlocking)
  expect(sealedFetches.count).toBe(1)

  // Lock again: the photographs lock, the address keeps the password, and the field holds it for Unlock.
  await region.getByRole('button', { name: 'Lock again' }).click()
  await expect(region.locator('img')).toHaveCount(0)
  await expect(page).toHaveURL(carried(trip.slice(2)))
  const input = region.getByLabel('Password', { exact: true })
  await expect(input).toHaveValue(password)

  // Changing day or journey and coming back neither reopens the album nor asks the server for it again.
  await days(page).getByRole('link', { name: 'Day 1' }).click()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1`))
  await page.getByRole('link', { name: /Previous plate/ }).click()
  await expect(page).toHaveURL(carried('trip/cascade-california-loop'))
  await page.goBack()
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1`))
  await expect(section(page)).toBeVisible()
  await expect(section(page).locator('img')).toHaveCount(0)
  expect(sealedFetches.count).toBe(1)

  // Unlock opens it with the waiting password, without typing.
  await section(page).getByRole('button', { name: 'Unlock photographs' }).click()
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2, unlocking)

  // The shortcut puts it away and locks it; it stays away on other journeys and on coming back.
  await page.keyboard.press(privateShortcut)
  await expect(section(page)).toHaveCount(0)
  await page.getByRole('link', { name: /Previous plate/ }).click()
  await expect(page).toHaveURL(carried('trip/cascade-california-loop'))
  await page.goBack()
  await expect(page.locator('#trip-heading')).toBeVisible()
  await expect(section(page)).toHaveCount(0)
  const fetchesWhileAway = sealedFetches.count

  // Shown again, the album opens with the address's password, and focus moves from the field to the section.
  await page.keyboard.press(privateShortcut)
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2, unlocking)
  await expect(page.locator('#private-heading')).toBeFocused()
  expect(sealedFetches.count).toBe(fetchesWhileAway + 1)
  await expect(page).toHaveURL(carried(`${trip.slice(2)}/day/1`))

  // Locking lasts for this page only: a reload of the same address opens the album again.
  await section(page).getByRole('button', { name: 'Lock again' }).click()
  await page.reload()
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2, unlocking)
})

test('a wrong password link keeps its password, is not retried on its own, and allows a manual retry', async ({ page }) => {
  const sealedFetches = sealedRequests(page)
  await page.goto(`${trip}?pwd=wrong`)
  const input = section(page).getByLabel('Password', { exact: true })
  await expect(input).toHaveAccessibleDescription('Incorrect password.', unlocking)
  await expect(input).toHaveValue('')
  await expect(input).not.toBeFocused()
  await expect(section(page).locator('img')).toHaveCount(0)
  await expect(page).toHaveURL(carried(trip.slice(2), 'pwd=wrong'))
  await expectLinksCarry(page, 'wrong')

  // Another journey and back: still marked wrong, and not tried again.
  await page.getByRole('link', { name: /Previous plate/ }).click()
  await expect(page).toHaveURL(carried('trip/cascade-california-loop', 'pwd=wrong'))
  await page.goBack()
  await expect(section(page).getByLabel('Password', { exact: true })).toHaveAccessibleDescription('Incorrect password.')
  expect(sealedFetches.count).toBe(1)

  await input.fill(password)
  await input.press('Enter')
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2, unlocking)
  await expect(page).toHaveURL(carried(trip.slice(2), 'pwd=wrong'))
})

test('without a password in the address, links carry no query and the album stays hidden', async ({ page }) => {
  const sealedFetches = sealedRequests(page)
  await page.goto('./')
  await expectLinksCarry(page, null)
  await page.locator('a.journey__link', { hasText: 'Sedona and Monument Valley' }).click()
  await expect(page).toHaveURL(new RegExp(`/${escape(trip.slice(2))}$`))
  await expectLinksCarry(page, null)
  await days(page).getByRole('link', { name: 'Day 2' }).click()
  await expect(page).toHaveURL(/\/day\/2$/)
  await expect(section(page)).toHaveCount(0)
  expect(sealedFetches.count).toBe(0)
})

test('journeys without a private collection show no password field', async ({ page }) => {
  await page.goto('./trip/oregon-coast-loop')
  await expect(page.getByRole('heading', { name: 'Oregon Coast Loop', exact: true })).toBeVisible()
  await expect(page.locator('#private-password')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Private photographs' })).toHaveCount(0)
})

test('Ctrl or ⌘ + K shows the section, and pressed again, even from the lightbox, puts it away and locks it', async ({ page }) => {
  await page.goto(trip)
  await expect(page.locator('#trip-heading')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Private photographs' })).toHaveCount(0)
  await expect(page.locator('#private-password')).toHaveCount(0)

  // The letter alone, another letter, or the chord with Shift or Alt/Option (AltGr is Ctrl+Alt) does nothing.
  for (const keys of ['k', 'Shift+k', 'ControlOrMeta+j', 'ControlOrMeta+Shift+k', 'ControlOrMeta+Alt+k']) await page.keyboard.press(keys)
  await expect(section(page)).toHaveCount(0)

  // The shortcut shows the section and leaves the cursor in the empty password field, in view.
  await page.keyboard.press(privateShortcut)
  const region = section(page)
  await expect(region).toBeVisible()
  const input = region.getByLabel('Password', { exact: true })
  await expect(input).toBeFocused()
  await expect(input).toBeInViewport()
  await expect(input).toHaveValue('')
  // Without the modifier, the letter is only text in the field.
  await page.keyboard.type('k')
  await expect(input).toHaveValue('k')

  await input.fill(password)
  await input.press('Enter')
  await expect(region.locator('.photos__grid img')).toHaveCount(2, unlocking)
  const sources = await region.locator('.photos__grid img').evaluateAll((images) => images.map((image) => image.src))

  // Either modifier works on any system. From a private photograph in the lightbox, the shortcut closes the lightbox,
  // puts the section away, locks the photographs, and leaves focus on the journey title.
  const opener = region.getByRole('button', { name: 'Enlarge photograph: Private photograph 2 of 2', exact: true })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.locator('dialog.lightbox')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(dialog).toBeHidden()
  await expect(section(page)).toHaveCount(0)
  await expect(page.locator('#trip-heading')).toBeFocused()
  const stillReadable = await page.evaluate((list) => Promise.all(list.map((src) => fetch(src).then(() => true, () => false))), sources)
  expect(stillReadable).toEqual([false, false])

  // Shown again, it asks for the password; from inside the field the shortcut puts it away again.
  await page.keyboard.press('Meta+k')
  await expect(section(page).getByLabel('Password', { exact: true })).toBeFocused()
  await expect(section(page).locator('img')).toHaveCount(0)
  await page.keyboard.press(privateShortcut)
  await expect(section(page)).toHaveCount(0)
  await expect(page.locator('#trip-heading')).toBeFocused()
})

test('a collection request failure shows a load error and the same password can be retried', async ({ page }) => {
  await page.route(`**${fixtureUrl}`, route => route.abort(), { times: 1 })
  await page.goto(trip)
  await showPrivate(page)
  const region = section(page)
  const input = region.getByLabel('Password', { exact: true })
  await input.fill(password)
  await input.press('Enter')
  await expect(input).toHaveAccessibleDescription('Could not load the photographs. Try again.', unlocking)
  await expect(region.locator('img')).toHaveCount(0)
  await expect(input).toHaveValue(password)
  await input.press('Enter')
  await expect(region.locator('.photos__grid img')).toHaveCount(2, unlocking)
})

test('a wrong password is refused, the right one shows the photographs, and they lock again', async ({ page }) => {
  await page.goto(trip)
  const url = page.url()
  await showPrivate(page)
  const region = section(page)
  await expect(region.getByRole('heading', { name: 'Private photographs' })).toBeVisible()
  // The public wall shows all five authored photographs.
  await expect(page.locator('.photos:not(.private) .photos__grid > li')).toHaveCount(5)
  const input = page.getByLabel('Password', { exact: true })
  await expect(input).toHaveAttribute('type', 'password')
  await expect(input).toHaveAttribute('autocomplete', 'current-password')
  await expect(input).toHaveAttribute('aria-invalid', 'false')
  const submit = region.getByRole('button', { name: 'Unlock photographs' })

  // Nothing typed: the field is flagged, focused, and described by the message.
  await submit.click()
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toHaveAccessibleDescription('Enter the password.')

  // A wrong password: refused with words, the field keeps focus with its text selected.
  await input.fill('not the password')
  await expect(input).toHaveAttribute('aria-invalid', 'false')
  await input.press('Enter')
  const error = region.locator('.private__error')
  await expect(error).toBeVisible(unlocking)
  await expect(error).toContainText('Incorrect password.')
  await expect(input).toHaveAccessibleDescription('Incorrect password.')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(input).toBeFocused()
  expect(await input.evaluate((el) => [el.selectionStart, el.selectionEnd])).toEqual([0, 'not the password'.length])
  await expect(region.getByRole('status')).toHaveText('Incorrect password.')
  await expect(region.locator('.photos__grid')).toHaveCount(0)

  // Show password is a toggle button, not a changing label.
  const reveal = region.getByRole('button', { name: 'Show password' })
  await reveal.click()
  await expect(reveal).toHaveAttribute('aria-pressed', 'true')
  await expect(input).toHaveAttribute('type', 'text')
  await reveal.click()
  await expect(input).toHaveAttribute('type', 'password')

  // Typing clears the error; the right password shows the photographs and moves focus to the section heading.
  await input.fill(password)
  await expect(input).toHaveAttribute('aria-invalid', 'false')
  await submit.click()
  const heading = region.getByRole('heading', { name: /Private photographs/ })
  await expect(heading).toBeFocused(unlocking)
  await expect(region.getByRole('status')).toHaveText('2 private photographs are now shown.')
  await expect(page.locator('#private-password')).toHaveCount(0)
  const wall = region.locator('.photos__grid')
  await expect(wall.locator('img')).toHaveCount(2)
  await expect(wall).toHaveAttribute('data-masonry', '')
  await expect(wall.getByRole('img', { name: /Bell Rock under a clear sky/ })).toBeVisible()
  expect(await wall.locator('img').first().getAttribute('src')).toMatch(/^blob:/)
  await expect(page).toHaveURL(url)

  // In the lightbox the private photographs follow the public ones and are marked as private.
  // Opened from the keyboard, so every engine has a focused opener to return to (WebKit does not focus clicked buttons).
  // A photograph sealed without alt text is named by its place in the private set, and shows no caption text.
  const opener = wall.getByRole('button', { name: 'Enlarge photograph: Private photograph 2 of 2', exact: true })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.locator('dialog.lightbox')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.lightbox__caption')).toContainText('7 / 7')
  await expect(dialog.locator('.stamp')).toHaveText('Private')
  await expect(dialog.getByRole('img', { name: 'Private photograph 2 of 2', exact: true })).toBeVisible()
  await expect(dialog.locator('.lightbox__text')).toHaveText('')
  await page.keyboard.press('ArrowLeft')
  await expect(dialog.locator('.lightbox__caption')).toContainText('6 / 7')
  await page.keyboard.press('ArrowLeft')
  await expect(dialog.locator('.lightbox__caption')).toContainText('5 / 7')
  await expect(dialog.locator('.stamp')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
  await expect(page).toHaveURL(url)

  // Choosing a stop changes the URL and the map, not the unlocked photographs.
  await page.getByRole('link', { name: 'Bell Rock', exact: true }).click()
  await expect(page).toHaveURL(/\/stop\/bell-rock$/)
  await expect(wall.locator('img')).toHaveCount(2)

  // Lock again: the photographs leave, focus stays in the section, and the field comes back empty.
  const sources = await wall.locator('img').evaluateAll((images) => images.map((image) => image.src))
  await region.getByRole('button', { name: 'Lock again' }).click()
  await expect(heading).toBeFocused()
  await expect(region.getByRole('status')).toHaveText('Private photographs locked again.')
  await expect(region.locator('img')).toHaveCount(0)
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  // The blob URLs were revoked, so the photographs cannot be reopened from the page.
  const stillReadable = await page.evaluate((list) => Promise.all(list.map((src) => fetch(src).then(() => true, () => false))), sources)
  expect(stillReadable).toEqual([false, false])
  await expect(page).toHaveURL(/\/stop\/bell-rock$/)
})

test('Chinese labels, and a language change keeps the form and its error', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('atlas.language', 'zh-CN'))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(trip)
  const url = page.url()
  await showPrivate(page)
  const region = section(page)
  await expect(region.getByRole('heading', { name: '私密照片' })).toBeVisible()
  const input = page.getByLabel('密码', { exact: true })
  await input.fill('错误的密码')
  await region.getByRole('button', { name: '解锁照片' }).click()
  await expect(region.locator('.private__error')).toContainText('密码不正确。', unlocking)
  await expect(input).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  await page.getByRole('group', { name: '语言' }).getByRole('button', { name: 'EN', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Private photographs' })).toBeVisible()
  const english = page.getByLabel('Password', { exact: true })
  await expect(english).toHaveValue('错误的密码')
  await expect(english).toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('.private__error')).toContainText('Incorrect password.')
  await expect(page).toHaveURL(url)

  await english.fill(password)
  await english.press('Enter')
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2, unlocking)
  // The focused heading is not hidden under the sticky map and journey bar.
  await expect(page.locator('#private-heading')).toBeFocused()
  expect(await page.evaluate(() => {
    const bar = document.querySelector('.tripbar').getBoundingClientRect()
    const heading = document.getElementById('private-heading').getBoundingClientRect()
    return heading.top >= bar.bottom - 1 && heading.bottom <= innerHeight
  })).toBe(true)
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: '中文', exact: true }).click()
  await expect(section(page).getByRole('button', { name: '重新上锁' })).toBeVisible()
  await expect(section(page).locator('.photos__grid img')).toHaveCount(2)
  // The name given to a photograph without alt text follows the language.
  await expect(section(page).getByRole('img', { name: '私密照片，第 2 张，共 2 张', exact: true })).toBeVisible()
  await expect(page).toHaveURL(url)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

// How far the paper leaf's left edge is from the pressed button's, in CSS pixels. The leaf is a pseudo-element, so
// its computed translate (which keeps its percentage) is resolved on a probe of the same width.
const leafGap = (group) => group.evaluate((el) => {
  const style = getComputedStyle(el, '::before')
  const probe = document.createElement('div')
  probe.style.cssText = `position:absolute;visibility:hidden;inline-size:${style.width};transform:translate(${style.translate === 'none' ? '0px' : style.translate})`
  document.body.append(probe)
  const offset = new DOMMatrix(getComputedStyle(probe).transform).e
  probe.remove()
  const pressed = el.querySelector('[aria-pressed="true"]').getBoundingClientRect()
  return Math.abs(el.getBoundingClientRect().left + el.clientLeft + parseFloat(style.left) + offset - pressed.left)
})
const leafSlides = (group) => group.evaluate((el) => el.getAnimations({ subtree: true })
  .some((animation) => animation.effect?.pseudoElement === '::before' && animation.transitionProperty === 'translate'))

test('the language leaf slides to the chosen language, and is simply there with reduced motion', async ({ page }) => {
  await page.goto('./')
  const group = () => page.getByRole('group', { name: /^(Language|语言)$/ })
  await expect(group().getByRole('button', { name: 'EN', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect(await leafGap(group())).toBeLessThan(1)
  expect(await group().evaluate((el) => getComputedStyle(el, '::before').transitionDuration)).toBe('0.32s')

  await group().getByRole('button', { name: '中文', exact: true }).click()
  await expect(group().getByRole('button', { name: '中文', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => leafSlides(group()), { timeout: 2_000, intervals: [16] }).toBe(true)
  await expect.poll(() => leafGap(group())).toBeLessThan(1)
  await expect.poll(() => leafSlides(group())).toBe(false)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await group().evaluate((el) => getComputedStyle(el, '::before').transitionDuration)).toBe('0s')
  await group().getByRole('button', { name: 'EN', exact: true }).click()
  await expect(group().getByRole('button', { name: 'EN', exact: true })).toHaveAttribute('aria-pressed', 'true')
  // No transition runs: the leaf is already under EN, and the label colours alone ease.
  expect(await leafSlides(group())).toBe(false)
  expect(await leafGap(group())).toBeLessThan(1)
  expect(await group().getByRole('button', { name: 'EN', exact: true }).evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0.2s, 0.2s')
})

test('the private section reveals without motion when motion is reduced', async ({ page }) => {
  // Record the animations the private shortcut runs on the section: its rise when shown and its fade when put away.
  await page.addInitScript(() => {
    const animate = Element.prototype.animate
    globalThis.__privateMotion = []
    Element.prototype.animate = function (keyframes, options) {
      if (this.classList.contains('private')) globalThis.__privateMotion.push(options?.duration)
      return animate.call(this, keyframes, options)
    }
  })
  const motion = () => page.evaluate(() => globalThis.__privateMotion)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(trip)
  await showPrivate(page)
  expect(await motion()).toEqual([])
  const input = page.getByLabel('Password', { exact: true })
  await input.fill('wrong')
  await input.press('Enter')
  const error = page.locator('.private__error')
  await expect(error).toBeVisible(unlocking)
  expect(await error.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  await input.fill(password)
  await input.press('Enter')
  const open = page.locator('.private__open')
  await expect(open).toBeVisible(unlocking)
  expect(await open.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  expect(await open.evaluate((el) => getComputedStyle(el).animationName)).toBe('unfold')

  // When motion is welcome, the section fades as it is put away and rises when it comes back.
  await page.keyboard.press(privateShortcut)
  await expect(section(page)).toHaveCount(0)
  await page.keyboard.press(privateShortcut)
  await expect(section(page)).toBeVisible()
  expect(await motion()).toEqual([200, 320])
})

for (const state of ['locked', 'unlocked']) {
  test(`axe WCAG 2.2 A/AA with the private photographs ${state}`, async ({ page }, info) => {
    await page.goto(trip)
    await showPrivate(page)
    if (state === 'unlocked') {
      await page.getByLabel('Password', { exact: true }).fill(password)
      await page.getByRole('button', { name: 'Unlock photographs' }).click()
      await expect(section(page).locator('.photos__grid img')).toHaveCount(2, unlocking)
    }
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const scan = await new AxeBuilder({ page }).include('.sheet').include('.masthead')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    await info.attach('axe.json', { body: JSON.stringify(scan.violations, null, 2), contentType: 'application/json' })
    expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }))).toEqual([])
  })
}
