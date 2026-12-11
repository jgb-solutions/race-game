import { expect, open, test } from './fixtures'

/**
 * Sideways lists have ‹ › arrows instead of a scrollbar (src/components/ScrollRow.tsx), and a card
 * that links to a page is one link, image included (src/components/LinkCard.tsx). The home page's
 * "More from JGB Solutions" row is the example.
 */
const ROW = 'More from JGB Solutions'

test('a sideways row has no scrollbar and moves with its arrows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '/')
  const list = page.getByRole('list', { name: ROW })
  const left = page.getByRole('button', { name: `Scroll ${ROW} left` })
  const right = page.getByRole('button', { name: `Scroll ${ROW} right` })

  expect(await list.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe('none')
  const listId = await list.getAttribute('id')
  await expect(right).toHaveAttribute('aria-controls', listId ?? '')
  // 44 px targets.
  expect((await right.boundingBox())?.width).toBeGreaterThanOrEqual(44)

  await expect(left).toBeDisabled()
  await expect(right).toBeEnabled()
  // The side with more to see fades out.
  await expect(list).toHaveAttribute('data-fade', 'end')
  await right.click()
  await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  await expect(left).toBeEnabled()
  await expect(list).toHaveAttribute('data-fade', 'both')

  // All the way to the end: the right arrow turns off and the right side no longer fades.
  await list.evaluate((el) => el.scrollTo({ left: el.scrollWidth }))
  await expect(right).toBeDisabled()
  await expect(list).toHaveAttribute('data-fade', 'start')
})

test('a focused card has room for its whole focus ring inside the row', async ({ page }) => {
  await open(page, '/')
  const list = page.getByRole('list', { name: ROW })
  // The ring is 2 px wide, 2 px out: the scrolling box needs 4 px of padding on every side, or it
  // clips the ring of the first and last visible cards.
  const padding = await list.evaluate((el) => {
    const style = getComputedStyle(el)
    return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map(parseFloat)
  })
  for (const side of padding) expect(side).toBeGreaterThanOrEqual(4)
})

test('clicking the middle of a card image opens the card link @webkit', async ({ page, context }) => {
  // The cards link to other sites: answer them locally, so the test needs no network.
  await context.route(/^https:\/\/(?!127\.0\.0\.1)/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<title>ok</title>' }),
  )
  await open(page, '/')
  const card = page.getByRole('list', { name: ROW }).getByRole('listitem').first()
  const href = await card.getByRole('link').getAttribute('href')
  const image = card.locator('img, span[aria-hidden="true"]').first()
  await image.scrollIntoViewIfNeeded()
  const box = await image.boundingBox()
  if (!box) throw new Error('card image not visible')

  const popup = page.waitForEvent('popup')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect((await popup).waitForURL(href ?? '')).resolves.toBeUndefined()
  // One link per card: never nested links.
  await expect(card.getByRole('link')).toHaveCount(1)
})

test("a card's own button works without opening the card @webkit", async ({ page, context }) => {
  await context.route(/^https:\/\/(?!127\.0\.0\.1)/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<title>ok</title>' }),
  )
  await open(page, '/')
  const card = page.getByRole('list', { name: ROW }).getByRole('listitem').first()
  const button = card.getByRole('button', { name: /^Copy the link to / })
  await button.scrollIntoViewIfNeeded()
  const box = await button.boundingBox()
  // 44 px target, inside the card.
  expect(box?.width).toBeGreaterThanOrEqual(44)
  expect(box?.height).toBeGreaterThanOrEqual(44)

  let opened = false
  page.on('popup', () => {
    opened = true
  })
  await button.click()
  await page.waitForTimeout(500)
  expect(opened).toBe(false)
  expect(page.url()).toMatch(/\/$/)

  // Anywhere else on the card still opens its link.
  const popup = page.waitForEvent('popup')
  await card.getByRole('heading').click()
  await (await popup).waitForLoadState()
})
