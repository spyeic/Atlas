import { expect, test } from '@playwright/test'

test('opens in Chinese and preserves a deep link across language changes and reload', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.goto('./#/trip/oregon-coast-loop/day/2/stop/otter-rock')
  await expect(page).toHaveURL(/^[^#]+\/trip\/oregon-coast-loop\/day\/2\/stop\/otter-rock$/)
  const url = page.url()
  // Geographic names keep their English spelling in Chinese; prose is translated around them.
  await expect(page.getByRole('heading', {name:'Oregon Coast Loop', exact:true})).toBeVisible()
  await expect(page.getByRole('button', {name:'放大', exact:true})).toBeVisible()
  const languages = page.getByRole('group', {name:'语言'})
  await expect(languages.getByRole('button', {name:'中文', exact:true})).toHaveAttribute('aria-pressed', 'true')
  await languages.getByRole('button', {name:'EN', exact:true}).click()
  await expect(page.getByRole('group', {name:'Language'}).getByRole('button', {name:'EN', exact:true})).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(url)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByRole('group', {name:'Language'}).getByRole('button', {name:'中文', exact:true}).click()
  await expect(page.getByRole('link', {name:'Otter Rock', exact:true})).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('button', {name:'Otter Rock', exact:true})).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
})

test('keeps an English choice saved under the former Milemark key', async ({page}) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('milemark.language', 'en'); sessionStorage.setItem('seeded', '1') } })
  await page.goto('./')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  const languages = page.getByRole('group', {name:'Language'})
  await expect(languages.getByRole('button', {name:'EN', exact:true})).toHaveAttribute('aria-pressed', 'true')
  await languages.getByRole('button', {name:'中文', exact:true}).click()
  // The switch may wait for a view transition, so check storage once the page has changed language.
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await expect.poll(() => page.evaluate(() => [localStorage.getItem('atlas.language'), localStorage.getItem('milemark.language')])).toEqual(['zh-CN', null])
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
})
