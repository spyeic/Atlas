import { expect, test } from '@playwright/test'

const newest = ['Sedona and Monument Valley', 'Cascades and California', 'San Diego and La Jolla', 'Oregon Coast Loop', 'California Coast to Davis', 'Florida Keys Loop']
const longest = ['Cascades and California', 'Oregon Coast Loop', 'Sedona and Monument Valley', 'California Coast to Davis', 'Florida Keys Loop', 'San Diego and La Jolla']
const titles = (page) => page.locator('.journeys .journey__title').allInnerTexts()

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('atlas.language')) localStorage.setItem('atlas.language', 'en')
    // Count the view transitions a new order starts, and whether the cards were named for them.
    globalThis.__reorders = []
    const start = document.startViewTransition?.bind(document)
    if (start) document.startViewTransition = (update) => {
      globalThis.__reorders.push(Boolean(document.querySelector('.index[data-reordering]')))
      return start(update)
    }
  })
})

test('the index lists the newest journey first, can be reordered, and remembers the order', async ({ page }) => {
  await page.goto('./')
  const order = page.getByRole('group', { name: 'Order of journeys' })
  const button = (name) => order.getByRole('button', { name, exact: true })
  await expect(button('Newest')).toHaveAttribute('aria-pressed', 'true')
  expect(await titles(page)).toEqual(newest)

  await button('Oldest').click()
  await expect(button('Oldest')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('Newest')).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => titles(page)).toEqual([...newest].reverse())

  // From the keyboard. Journeys of the same length stay newest first; the cards glide where view transitions run.
  await button('Longest').focus()
  await page.keyboard.press('Enter')
  await expect(button('Longest')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => titles(page)).toEqual(longest)
  const reorders = await page.evaluate(() => globalThis.__reorders)
  if (await page.evaluate(() => 'startViewTransition' in document)) expect(reorders).toEqual([true, true])
  await expect(page.locator('.index[data-reordering]')).toHaveCount(0)

  // Plates and the previous and next links stay chronological whatever the order.
  await page.locator('.journeys [data-trip-link="cascade-california-loop"]').click()
  await expect(page.getByRole('heading', { name: 'Cascades and California', exact: true })).toBeVisible()
  await expect(page.locator('.trip__plate-no')).toHaveText('5 of 6')
  await expect(page.locator('.pager [rel="next"]')).toContainText('Sedona and Monument Valley')

  // The choice survives the way back and a reload.
  await page.goBack()
  await expect(button('Longest')).toHaveAttribute('aria-pressed', 'true')
  expect(await titles(page)).toEqual(longest)
  await page.reload()
  await expect(button('Longest')).toHaveAttribute('aria-pressed', 'true')
  expect(await titles(page)).toEqual(longest)

  // Chinese labels; titles keep their authored spelling.
  await page.getByRole('group', { name: 'Language' }).getByRole('button', { name: '中文', exact: true }).click()
  const chinese = page.getByRole('group', { name: '旅行排序' })
  await expect(chinese.getByRole('button')).toHaveText(['最新', '最早', '最长'])
  await expect(chinese.getByRole('button', { name: '最长', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('with reduced motion a new order simply takes its place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./')
  const order = page.getByRole('group', { name: 'Order of journeys' })
  expect(await order.evaluate((el) => getComputedStyle(el, '::before').transitionDuration)).toBe('0s')
  await order.getByRole('button', { name: 'Oldest', exact: true }).click()
  await expect.poll(() => titles(page)).toEqual([...newest].reverse())
  expect(await page.evaluate(() => globalThis.__reorders)).toEqual([])
})

test('the order switch fits beside or below the heading at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  for (const language of ['en', 'zh-CN']) {
    await page.goto('./')
    await page.evaluate((value) => localStorage.setItem('atlas.language', value), language)
    await page.reload()
    const order = page.locator('.order-switch')
    await order.scrollIntoViewIfNeeded()
    const box = await order.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
    for (const control of await order.getByRole('button').all()) expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(24)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
})
