import { expect, test } from '@playwright/test'

test('index map covers load locally and preserve journey selection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => localStorage.setItem('milemark.language', 'en'))
  await page.route(/^https:\/\//, route => route.abort())
  await page.goto('./')
  const cards = page.locator('.journey__card')
  const covers = cards.locator('.journey__photo.journey__map-cover')
  const links = cards.locator('[data-trip-link]')
  await expect(covers).toHaveCount(await links.count())
  await expect(covers.locator('svg')).toHaveCount(await links.count())
  await expect(covers.locator('svg path + path')).toHaveCount(await links.count())
  const backgrounds = await covers.locator('svg image').evaluateAll(images =>
    Promise.all(images.map(async image => {
      const url = new URL(image.getAttribute('href'), document.baseURI)
      const raster = new Image()
      raster.src = url.href
      await raster.decode()
      return url.pathname.split('/').at(-1)
    })),
  )
  expect(backgrounds).toContain('west.webp')
  expect(backgrounds).toContain('south-florida.webp')
  expect(backgrounds).toContain('southern-california.webp')

  const coast = cards.filter({ has: page.getByRole('link', { name: 'Oregon Coast Loop', exact: true }) })
  const coastLink = coast.getByRole('link')
  await coastLink.focus()
  await expect(coast.locator('..')).toHaveAttribute('data-active', 'true')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Oregon Coast Loop', exact: true })).toBeFocused()

  await page.goBack()
  const california = cards.filter({ has: page.locator('[data-trip-link="california-coast-to-davis"]') })
  const cover = california.locator('.journey__map-cover')
  await cover.scrollIntoViewIfNeeded()
  const bounds = await cover.boundingBox()
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await expect(page).toHaveURL(/\/trip\/california-coast-to-davis$/)
  await expect(page.getByRole('heading', { name: 'California Coast to Davis', exact: true })).toBeFocused()
  await expect(covers).toHaveCount(0)
})
