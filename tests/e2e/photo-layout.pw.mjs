import AxeBuilder from '@axe-core/playwright'
import { expect, test as base } from '@playwright/test'
import { webcrypto } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// Layout regressions for the photo dialog and the private-photo form, measured with real bounding boxes.
//
// Sedona's five public photographs are followed in the dialog by a stand-in private collection, sealed here with a
// throwaway password and served from a loopback Vite server whose collection list names only this fixture. The
// stand-ins are deliberately awkward: a panorama, a tall strip, a photograph smaller than any screen, one with no
// measured size, and captions from one word to several lines.
const tripId = 'sedona-monument-valley-loop'
const password = 'layout fixture (test only)'
const fixtureUrl = '/__fixtures__/photo-layout.sealed'
const svg = (width, height, fill) => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
  `<rect width="${width}" height="${height}" fill="${fill}"/><path d="M0 0L${width} ${height}M${width} 0L0 ${height}" stroke="#fff6" stroke-width="${Math.max(width, height) / 200}"/></svg>`,
).toString('base64')
const longCaption = 'Late light on the long road north toward Mexican Hat, where the mesas drop away and the highway runs straight for miles beside the San Juan River (test caption)'
const fixturePhotos = async () => [
  { mime: 'image/webp', base64: (await readFile(new URL(`../../content/photos/${tripId}/d1/bell-rock.webp`, import.meta.url))).toString('base64'),
    alt: 'Test stand-in: Bell Rock under a clear sky.', caption: longCaption, width: 1920, height: 1440 },
  { mime: 'image/svg+xml', base64: svg(2400, 600, '#7a5c3e'), alt: 'Test stand-in: a 4:1 panorama.', caption: 'Panorama', width: 2400, height: 600 },
  { mime: 'image/svg+xml', base64: svg(600, 1600, '#3e5c7a'), alt: 'Test stand-in: a tall 3:8 strip.', caption: 'Tall strip', width: 600, height: 1600 },
  { mime: 'image/svg+xml', base64: svg(320, 200, '#5c7a3e'), alt: 'Test stand-in: a 320 by 200 photograph, smaller than the screen.', caption: 'Small', width: 320, height: 200 },
  // No caption: the dialog falls back to the description. No measured size: the photograph is only held inside the stage.
  { mime: 'image/svg+xml', base64: svg(1200, 900, '#7a3e5c'), alt: 'Test stand-in without a caption or a measured size, so this whole description is shown under it instead.' },
]

async function seal() {
  const { subtle } = webcrypto
  const salt = webcrypto.getRandomValues(new Uint8Array(16))
  const iv = webcrypto.getRandomValues(new Uint8Array(12))
  const base = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  const key = await subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const plaintext = new TextEncoder().encode(JSON.stringify(await fixturePhotos()))
  const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(tripId) }, key, plaintext)
  return Buffer.concat([Buffer.of(1), salt, iv, Buffer.from(ciphertext)])
}

const test = base.extend({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires destructured fixture dependencies.
  fixtureServer: [async ({}, use) => {
    const server = await createServer({
      root: fileURLToPath(new URL('../..', import.meta.url)),
      logLevel: 'error',
      server: { host: '127.0.0.1', port: 0, hmr: false },
      plugins: [{
        name: 'photo-layout-fixture',
        enforce: 'pre',
        resolveId: (id) => id === './private-photo-collections' ? '\0photo-layout-fixture' : undefined,
        load: (id) => id === '\0photo-layout-fixture' ? `export const collections = new Map(${JSON.stringify([[tripId, fixtureUrl]])})` : undefined,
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
const pageErrors = new WeakMap()
/** Saves a screenshot beside the test's other output and attaches it to the report as evidence. */
async function evidence(target, info, name) {
  const path = info.outputPath(name)
  await target.screenshot({ path })
  await info.attach(name, { path, contentType: 'image/png' })
}
const unlocking = { timeout: 20_000 }
const section = (page) => page.getByRole('region', { name: /Private photographs|私密照片/ })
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

async function unlock(page) {
  await page.goto(`./trip/${tripId}`)
  await showPrivate(page)
  const input = section(page).getByLabel(/^(Password|密码)$/)
  await input.fill(password)
  await input.press('Enter')
  await expect(section(page).locator('.photos__grid img')).toHaveCount(5, unlocking)
}

/** Everything the dialog shows, as viewport rectangles, once the photograph has decoded. */
const measure = (dialog) => dialog.evaluate(async (node) => {
  const photo = node.querySelector('.lightbox__photo')
  await photo.decode().catch(() => undefined)
  const box = (el) => {
    if (!el) return null
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect()
    return { left, top, right, bottom, width, height }
  }
  return {
    viewport: { width: document.documentElement.clientWidth, height: innerHeight },
    dialog: box(node),
    overflow: { x: node.scrollWidth - node.clientWidth, y: node.scrollHeight - node.clientHeight },
    stage: box(node.querySelector('.lightbox__stage')),
    photo: box(photo),
    natural: { width: photo.naturalWidth, height: photo.naturalHeight },
    caption: box(node.querySelector('.lightbox__caption')),
    previous: box(node.querySelector('.lightbox__control--previous')),
    next: box(node.querySelector('.lightbox__control--next')),
    close: box(node.querySelector('.lightbox__control--close')),
    count: node.querySelector('.lightbox__count').textContent,
  }
})
const overlaps = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5
const inside = (inner, outer) => inner.left >= outer.left - 0.5 && inner.top >= outer.top - 0.5 &&
  inner.right <= outer.right + 0.5 && inner.bottom <= outer.bottom + 0.5
const same = (a, b) => ['left', 'top', 'width', 'height'].every((side) => Math.abs(a[side] - b[side]) <= 0.5)

const viewports = [
  { name: 'desktop', width: 1440, height: 900, rails: true },
  { name: 'laptop', width: 1024, height: 640, rails: true },
  { name: 'tablet portrait', width: 768, height: 1024, rails: true },
  { name: 'phone', width: 390, height: 844, rails: false },
  { name: 'narrow phone', width: 320, height: 568, rails: false },
  { name: 'phone landscape', width: 844, height: 390, rails: true },
  { name: 'narrow phone landscape', width: 568, height: 320, rails: true },
]

for (const viewport of viewports) {
  test(`dialog controls hold their places across every photograph: ${viewport.name} ${viewport.width}×${viewport.height}`, async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await unlock(page)
    // Open at the first photograph, from the keyboard, and walk the whole sequence: public, then private.
    const cover = page.getByRole('button', { name: /^Enlarge photograph/ }).first()
    await cover.focus()
    await page.keyboard.press('Enter')
    const dialog = page.locator('dialog.lightbox')
    await expect(dialog).toBeVisible()
    // Let the opening fade finish so the evidence shows the frame as it rests (it never moves a control).
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)))
    const total = 10
    const frames = []
    for (let i = 0; i < total; i++) {
      if (i) await page.keyboard.press('ArrowRight')
      await expect(dialog.locator('.lightbox__count')).toHaveText(`${i + 1} / ${total}`)
      frames.push(await measure(dialog))
      if (i === 0 || i === 5 || i === 6 || i === 7) {
        await evidence(page, info, `${viewport.name.replaceAll(' ', '-')}-${i + 1}.png`)
      }
    }

    const [first] = frames
    for (const [i, frame] of frames.entries()) {
      const where = `photograph ${i + 1} (${frame.count})`
      // The dialog is the viewport, whatever it shows, and nothing in it scrolls.
      expect(same(frame.dialog, { left: 0, top: 0, width: frame.viewport.width, height: frame.viewport.height }), where).toBe(true)
      expect(frame.overflow, where).toEqual({ x: 0, y: 0 })
      // Previous, next and close are exactly where they were for the first photograph.
      for (const control of ['previous', 'next', 'close']) {
        expect(same(frame[control], first[control]), `${control} on ${where}`).toBe(true)
        expect(inside(frame[control], frame.dialog), `${control} on ${where}`).toBe(true)
        expect(frame[control].width, `${control} target on ${where}`).toBeGreaterThanOrEqual(44)
        expect(frame[control].height, `${control} target on ${where}`).toBeGreaterThanOrEqual(44)
      }
      // The whole photograph is on screen, inside its stage, and under nothing.
      expect(inside(frame.photo, frame.stage), where).toBe(true)
      expect(inside(frame.photo, frame.dialog), where).toBe(true)
      for (const other of ['previous', 'next', 'close', 'caption']) expect(overlaps(frame.photo, frame[other]), `${other} over ${where}`).toBe(false)
      for (const control of ['previous', 'next', 'close']) expect(overlaps(frame.caption, frame[control]), `caption under ${control} on ${where}`).toBe(false)
      // It keeps its own shape, fills the stage in one direction unless it would grow past its own pixels.
      const ratio = frame.natural.width / frame.natural.height
      expect(Math.abs(frame.photo.width / frame.photo.height - ratio) / ratio, where).toBeLessThan(0.01)
      expect(frame.photo.width, where).toBeLessThanOrEqual(frame.natural.width + 0.5)
      const fills = Math.abs(frame.photo.width - frame.stage.width) <= 1 || Math.abs(frame.photo.height - frame.stage.height) <= 1
      expect(fills || Math.abs(frame.photo.width - frame.natural.width) <= 1, where).toBe(true)
    }

    // The stand-ins really do differ in shape and caption length, so the loop above proved something.
    const ratios = frames.map((frame) => frame.photo.width / frame.photo.height)
    expect(Math.max(...ratios) / Math.min(...ratios)).toBeGreaterThan(10)
    const captions = frames.map((frame) => frame.caption.height)
    expect(Math.max(...captions)).toBeGreaterThan(Math.min(...captions) + 10)

    // Where the controls sit: side rails at mid-height on wide and landscape screens, bottom corners on a portrait phone.
    const middle = (box) => box.top + box.height / 2
    if (viewport.rails) {
      expect(Math.abs(middle(first.previous) - first.viewport.height / 2)).toBeLessThanOrEqual(1)
      expect(Math.abs(middle(first.next) - first.viewport.height / 2)).toBeLessThanOrEqual(1)
      expect(first.previous.right).toBeLessThanOrEqual(first.stage.left)
      expect(first.next.left).toBeGreaterThanOrEqual(first.stage.right)
      expect(first.close.top).toBeLessThan(first.next.top)
    } else {
      expect(first.previous.bottom).toBeCloseTo(first.next.bottom, 1)
      expect(first.previous.top).toBeGreaterThanOrEqual(first.caption.bottom)
      expect(first.close.bottom).toBeLessThanOrEqual(first.stage.top)
    }
    expect(first.close.top).toBeLessThanOrEqual(24)
    expect(first.viewport.width - first.close.right).toBeLessThanOrEqual(24)
  })
}

test('the dialog keeps its controls when the screen turns, and the photograph stays whole', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await unlock(page)
  await section(page).getByRole('button', { name: /a 4:1 panorama/ }).click()
  const dialog = page.locator('dialog.lightbox')
  await expect(dialog.locator('.lightbox__count')).toHaveText('7 / 10')
  const portrait = await measure(dialog)
  await page.setViewportSize({ width: 844, height: 390 })
  const landscape = await measure(dialog)
  for (const frame of [portrait, landscape]) {
    expect(inside(frame.photo, frame.stage)).toBe(true)
    for (const control of ['previous', 'next', 'close']) expect(overlaps(frame.photo, frame[control])).toBe(false)
  }
  // Turned, the steps move from the bottom corners to the middle of the rails, and stay there while stepping.
  expect(landscape.previous.top).toBeLessThan(portrait.previous.top)
  await page.keyboard.press('ArrowRight')
  await expect(dialog.locator('.lightbox__count')).toHaveText('8 / 10')
  const next = await measure(dialog)
  for (const control of ['previous', 'next', 'close']) expect(same(next[control], landscape[control])).toBe(true)
})

test('keyboard, focus and the dark ground close the dialog as before', async ({ page }) => {
  await unlock(page)
  const opener = section(page).getByRole('button', { name: /a tall 3:8 strip/ })
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.locator('dialog.lightbox')
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAccessibleName('Sedona and Monument Valley photographs')
  const close = dialog.getByRole('button', { name: 'Close', exact: true })
  await expect(close).toBeFocused()
  await expect(dialog.locator('.lightbox__caption')).toContainText('8 / 10')
  await expect(dialog.locator('.stamp')).toHaveText('Private')

  // The step buttons stay under the pointer and keep focus while the photograph changes.
  const next = dialog.getByRole('button', { name: 'Next photograph' })
  const before = await next.boundingBox()
  await next.click()
  await expect(dialog.locator('.lightbox__caption')).toContainText('9 / 10')
  await next.click()
  await expect(dialog.locator('.lightbox__caption')).toContainText('10 / 10')
  expect(await next.boundingBox()).toEqual(before)
  await next.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(dialog.locator('.lightbox__caption')).toContainText('9 / 10')
  await expect(next).toBeFocused()
  // The caption line is a polite live region, so stepping is announced.
  await expect(dialog.locator('.lightbox__caption')).toHaveAttribute('aria-live', 'polite')

  // A click on the photograph or its caption keeps the dialog open; one on the dark ground beside it closes it.
  await dialog.locator('.lightbox__photo').click()
  await dialog.locator('.lightbox__text').click()
  await expect(dialog).toBeVisible()
  const stage = await dialog.locator('.lightbox__stage').boundingBox()
  const photo = await dialog.locator('.lightbox__photo').boundingBox()
  expect(photo.width).toBeLessThan(stage.width - 20)
  await page.mouse.click(stage.x + 8, stage.y + stage.height / 2)
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()

  await opener.focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

for (const language of ['en', 'zh-CN']) {
  test(`axe WCAG 2.2 A/AA in the open dialog: ${language}`, async ({ page }, info) => {
    await page.addInitScript((value) => localStorage.setItem('atlas.language', value), language)
    await unlock(page)
    await section(page).getByRole('button', { name: /a 4:1 panorama/ }).click()
    const dialog = page.locator('dialog.lightbox')
    await expect(dialog.locator('.stamp')).toBeVisible()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const scan = await new AxeBuilder({ page }).include('dialog.lightbox')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    await info.attach('axe.json', { body: JSON.stringify(scan.violations, null, 2), contentType: 'application/json' })
    expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }))).toEqual([])
  })
}

test('the dialog fades in only when motion is welcome', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`./trip/${tripId}`)
  await page.getByRole('button', { name: /^Enlarge photograph/ }).first().click()
  const dialog = page.locator('dialog.lightbox')
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  await page.keyboard.press('Escape')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: /^Enlarge photograph/ }).first().click()
  expect(await dialog.evaluate((el) => getComputedStyle(el).animationName)).toBe('fade-in')
})

/** The text a sighted reader sees in an element: rendered text nodes outside screen-reader-only and hidden parts. */
const visibleText = (locator) => locator.evaluate((root) => {
  const parts = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement
    if (!node.textContent.trim() || parent.closest('.sr-only, [hidden]') || getComputedStyle(parent).visibility === 'hidden') continue
    parts.push(node.textContent.trim())
  }
  return parts
})

for (const [language, words] of [['en', ['Private photographs', 'Password', 'Unlock']], ['zh-CN', ['私密照片', '密码', '解锁']]]) {
  test(`the locked section is a heading and one row: ${language}`, async ({ page }, info) => {
    await page.addInitScript((value) => localStorage.setItem('atlas.language', value), language)
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
      await page.setViewportSize(viewport)
      await page.goto(`./trip/${tripId}`)
      await showPrivate(page)
      const region = section(page)
      // At the bottom of the screen, so the sticky map and journey bar on phones do not cover it in the evidence.
      await region.evaluate((el) => el.scrollIntoView({ block: 'end' }))
      // Only what is needed is visible: the heading, the field's label and the button.
      expect(await visibleText(region)).toEqual(words)
      const input = region.locator('#private-password')
      const parts = await region.evaluate((node) => Object.fromEntries(Object.entries({
        field: '.private__field', label: '.private__label', input: '#private-password', reveal: '.private__reveal', submit: '.private__submit', form: '.private__form',
      }).map(([key, selector]) => [key, node.querySelector(selector).getBoundingClientRect().toJSON()])))
      // Label, field and button share one row, in that order. Only where the form is narrower than 320 pixels does
      // the label go above the field, so the field keeps room to type in; the field and button always share a row.
      const centre = (box) => box.top + box.height / 2
      const inline = parts.form.width >= 320
      expect(inline).toBe(viewport.width > 320)
      for (const part of ['input', 'reveal', 'submit']) expect(Math.abs(centre(parts[part]) - centre(parts.field))).toBeLessThanOrEqual(1)
      if (inline) {
        expect(Math.abs(centre(parts.label) - centre(parts.field))).toBeLessThanOrEqual(1)
        expect(parts.label.right).toBeLessThanOrEqual(parts.field.left)
      } else {
        expect(parts.label.bottom).toBeLessThanOrEqual(parts.field.top)
        expect(Math.abs(parts.label.left - parts.field.left)).toBeLessThanOrEqual(0.5)
      }
      expect(parts.input.right).toBeLessThanOrEqual(parts.reveal.left + 0.5)
      expect(parts.field.right).toBeLessThanOrEqual(parts.submit.left)
      expect(parts.input.width).toBeGreaterThanOrEqual(96)
      expect(parts.form.height).toBeLessThanOrEqual(inline ? 52 : 80)
      for (const part of ['reveal', 'submit']) expect(parts[part].height).toBeGreaterThanOrEqual(40)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
      await evidence(region, info, `locked-${language}-${viewport.width}.png`)

      // An error adds one line under the row; the row itself does not move, and the button keeps its width while it works.
      // The collection arrives late here, so the working state is long enough to measure.
      await page.route(`**${fixtureUrl}`, async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 600))
        await route.fulfill({ body: sealed, contentType: 'application/octet-stream' })
      })
      await input.fill('not the password')
      await input.press('Enter')
      const submit = region.locator('.private__submit')
      await expect(submit).toHaveAttribute('aria-disabled', 'true')
      const busy = await submit.boundingBox()
      const error = region.locator('.private__error')
      await expect(error).toBeVisible(unlocking)
      expect(await submit.boundingBox()).toEqual(busy)
      expect((await submit.boundingBox()).width).toBeCloseTo(parts.submit.width, 0)
      const fieldAfter = await region.locator('.private__field').boundingBox()
      const errorBox = await error.boundingBox()
      expect(errorBox.y).toBeGreaterThanOrEqual(fieldAfter.y + fieldAfter.height)
      expect(await error.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(44)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
      await evidence(region, info, `error-${language}-${viewport.width}.png`)
    }
  })
}

test('unlocked, the lock button sits on the heading line', async ({ page }, info) => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport)
    await unlock(page)
    const region = section(page)
    const heading = await region.locator('#private-heading').boundingBox()
    const lock = await region.getByRole('button', { name: 'Lock again' }).boundingBox()
    expect(Math.abs((lock.y + lock.height / 2) - (heading.y + heading.height / 2))).toBeLessThanOrEqual(4)
    expect(lock.x).toBeGreaterThan(heading.x)
    expect(await visibleText(region.locator('.private__head'))).toEqual(['Private photographs', '5', 'Lock again'])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
    await evidence(region.locator('.private__head'), info, `unlocked-${viewport.width}.png`)
  }
})

test.describe('on a touch phone', () => {
  test.skip(({ browserName }) => browserName === 'firefox', 'Firefox has no mobile emulation.')
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('taps unlock, step and close without moving a control', async ({ page }, info) => {
    await page.goto(`./trip/${tripId}`)
    // A phone with a paired keyboard; without one the private section stays hidden.
    await showPrivate(page)
    const region = section(page)
    await region.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    // Coarse pointers get the larger field and button, and the row still holds together.
    const field = await region.locator('.private__field').boundingBox()
    const submit = region.getByRole('button', { name: 'Unlock photographs' })
    expect(field.height).toBeGreaterThanOrEqual(48)
    expect(Math.abs((await submit.boundingBox()).y - field.y)).toBeLessThanOrEqual(1)
    await region.locator('#private-password').fill(password)
    await submit.tap()
    await expect(region.locator('.photos__grid img')).toHaveCount(5, unlocking)

    await region.getByRole('button', { name: /a 4:1 panorama/ }).tap()
    const dialog = page.locator('dialog.lightbox')
    await expect(dialog.locator('.lightbox__count')).toHaveText('7 / 10')
    const next = dialog.getByRole('button', { name: 'Next photograph' })
    const previous = dialog.getByRole('button', { name: 'Previous photograph' })
    const close = dialog.getByRole('button', { name: 'Close', exact: true })
    const places = async () => Promise.all([previous, next, close].map((control) => control.boundingBox()))
    const before = await places()
    await next.tap()
    await expect(dialog.locator('.lightbox__count')).toHaveText('8 / 10')
    await next.tap()
    await expect(dialog.locator('.lightbox__count')).toHaveText('9 / 10')
    await previous.tap()
    await previous.tap()
    await previous.tap()
    await expect(dialog.locator('.lightbox__count')).toHaveText('6 / 10')
    expect(await places()).toEqual(before)
    await evidence(page, info, 'touch-phone-6.png')
    await close.tap()
    await expect(dialog).toBeHidden()
  })
})
