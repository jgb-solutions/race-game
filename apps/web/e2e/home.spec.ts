import { expect, open, test } from './fixtures'

/** The home page: the modes, the questions (with their FAQPage data), three ad boxes, and a race that can be paused. */
test('the home page shows the modes, the questions and three ads', async ({ page }) => {
  await open(page, '/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
  await expect(page.getByRole('link', { name: 'Start racing' })).toBeVisible()
  for (const mode of ['Practice vs ghosts', 'Race a friend', 'Public races']) {
    await expect(page.getByRole('heading', { level: 3, name: mode })).toBeVisible()
  }
  await expect(page.locator('[data-ad-slot-box]')).toHaveCount(3)

  // Each question opens in place, and the same questions are in the FAQPage data.
  await page.getByText('Is Race free?').click()
  await expect(page.getByText('Yes. Race is free to play')).toBeVisible()
  const data = await page.locator('script[type="application/ld+json"]').allTextContents()
  const faq = data.map((text) => JSON.parse(text) as unknown).find((d) => JSON.stringify(d).includes('"FAQPage"'))
  expect(JSON.stringify(faq)).toContain('Is Race free?')

  const pause = page.getByRole('button', { name: 'Pause the cars' })
  await pause.click()
  await expect(page.getByRole('button', { name: 'Play the cars' })).toHaveAttribute('aria-pressed', 'true')
})

/** The footer's JGB mark follows the theme's text colour: on the light default theme it must not be white. */
test('the JGB Solutions mark shows on the light theme', async ({ page }) => {
  await open(page, '/')
  const fill = await page
    .getByRole('img', { name: 'JGB Solutions' })
    .locator('path')
    .first()
    .evaluate((path) => getComputedStyle(path).fill)
  expect(fill).not.toBe('rgb(255, 255, 255)')
})
