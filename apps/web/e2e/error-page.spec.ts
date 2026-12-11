import { expect, open, test } from './fixtures'
import { SITE } from '@race/core/site'

/**
 * A page that fails to load shows its message inside the page frame (the router's
 * defaultErrorComponent, src/components/PageMessage.tsx): the header and footer stay mounted, and
 * "Try again" reloads the page once the problem has passed.
 */
test('a failed page keeps the header and footer, and "Try again" loads it', async ({ page }) => {
  await open(page, '/privacy')
  await page.evaluate(() => {
    document.querySelector('header')?.setAttribute('data-shell-mark', 'kept')
    document.querySelector('footer')?.setAttribute('data-shell-mark', 'kept')
  })

  // Opened from a link, the practice page's loader downloads its passage file: make it fail, as a lost connection would.
  await page.route('**/assets/texts/**', (route) => route.abort('failed'))
  await page.getByRole('banner').getByRole('link', { name: 'Practice' }).click()

  await expect(page.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeVisible()
  await expect(page.locator('header[data-shell-mark="kept"]')).toHaveCount(1)
  await expect(page.locator('footer[data-shell-mark="kept"]')).toHaveCount(1)
  await expect(page).toHaveTitle(`Something went wrong · ${SITE.name}`)
  await expect(page.getByRole('link', { name: 'Back home' })).toBeVisible()

  await page.unroute('**/assets/texts/**')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Practice race' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0)
  await expect(page.locator('header[data-shell-mark="kept"]')).toHaveCount(1)
})

test('a missing page has its own title, the frame and a way home, and is never indexed', async ({ page }) => {
  const response = await page.goto('/no-such-page-st1')
  expect(response?.status()).toBe(404)
  // The server-rendered HTML must carry it (crawlers skip JS); other attributes, like the CSP nonce, may follow.
  expect(await response?.text()).toMatch(/<meta name="robots" content="noindex, follow"[^>]*\/>/)
  await expect(page).toHaveTitle(`Page not found · ${SITE.name}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(page.getByRole('contentinfo')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back home' })).toBeVisible()
})

test('pages tell the browser their colours, and a picked look is kept with no flash', async ({ page }) => {
  await open(page, '/')
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)
  expect(await scheme()).toBe('light')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#fff9e9')

  await page.getByRole('button', { name: 'Change the look' }).click()
  await page.getByRole('button', { name: 'Night track' }).click()
  await expect(page.getByRole('button', { name: 'Night track' })).toHaveAttribute('aria-pressed', 'true')
  expect(await scheme()).toBe('dark')

  // After a reload the server's HTML is the same for everyone (cached): the look is applied before paint.
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night')
  // Browsers use the first theme-color.
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', '#0b1020')
  expect(await scheme()).toBe('dark')

  // Back to the default: the extra colour goes, and the server's own meta is the only one left.
  await page.getByRole('button', { name: 'Change the look' }).click()
  await page.getByRole('button', { name: 'Paddock' }).click()
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#fff9e9')
  expect(await scheme()).toBe('light')
})
