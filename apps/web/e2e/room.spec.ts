import { expect, open, test } from './fixtures'
import { BASE_URL } from './env'

test('two friends race in a room: link, host starts, both type, standings, rematch', async ({ page, browser }) => {
  test.setTimeout(180_000)
  await open(page, '/')
  await page.getByRole('button', { name: 'Race friends' }).click()
  await expect(page).toHaveURL(/\/room\/[A-HJKMNP-Z2-9]{6}$/)
  const link = await page.getByLabel('Room link').inputValue()
  expect(link).toMatch(/\/room\/[A-HJKMNP-Z2-9]{6}$/)
  await expect(page.getByRole('heading', { name: /Racers 1 of 5/ })).toBeVisible()
  // Alone, the host can't start: the lobby waits for a friend.
  await expect(page.getByRole('button', { name: 'Start the race' })).toBeDisabled()
  await expect(page.getByText('Waiting for a friend to join')).toBeVisible()

  const friend = await (await browser.newContext()).newPage()
  await friend.goto(new URL(new URL(link).pathname, BASE_URL).toString())
  await expect(friend.getByText('Waiting for the host to start')).toBeVisible()
  await expect(page.getByRole('heading', { name: /Racers 2 of 5/ })).toBeVisible()
  await expect(page.getByText('Waiting for a friend to join')).toHaveCount(0)

  await page.getByRole('button', { name: 'Start the race' }).click()
  // "3", "2", "1" a second apart, then "Go!", on both screens.
  for (const count of ['3', '2', '1', 'Go!']) {
    for (const racer of [page, friend]) await expect(racer.locator('.start-lights .count')).toHaveText(count, { timeout: 3000 })
  }
  for (const racer of [page, friend]) await expect(racer.getByPlaceholder('Type here')).toBeVisible({ timeout: 8000 })
  const text = (await page.locator('.passage').textContent()) ?? ''
  expect(await friend.locator('.passage').textContent()).toBe(text)

  // A human pace, under the room's 25 characters a second. The host finishes before the friend starts
  // the last word, so the order is certain even on a slow runner (two parallel typists swapped places
  // on a shared runner).
  const last = text.lastIndexOf(' ') + 1
  await Promise.all([
    page.getByLabel('Type the passage here').pressSequentially(text, { delay: 60 }),
    friend.getByLabel('Type the passage here').pressSequentially(text.slice(0, last), { delay: 60 }),
  ])
  // The box locks as the finish is sent to the room.
  await expect(page.getByLabel('Type the passage here')).toHaveAttribute('readonly', '')
  await friend.getByLabel('Type the passage here').pressSequentially(text.slice(last), { delay: 60 })
  for (const racer of [page, friend]) await expect(racer.getByRole('heading', { name: 'Standings' })).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('tr[aria-current="true"]')).toContainText('1st')
  await expect(friend.locator('tr[aria-current="true"]')).toContainText('2nd')
  // The results replace the passage and the empty typing box, with an ad under the standings.
  await expect(page.locator('.passage')).toHaveCount(0)
  await expect(page.getByLabel('Type the passage here')).toHaveCount(0)
  await expect(page.locator('[data-ad-slot-box]')).toBeVisible()
  // Focus moved to the results from code: no ring on the heading.
  await expect(page.getByRole('heading', { name: 'Standings' })).toBeFocused()
  expect(await page.getByRole('heading', { name: 'Standings' }).evaluate((h) => getComputedStyle(h).outlineStyle)).toBe('none')

  // The host's Rematch starts the next round's countdown for both, on a new passage.
  await expect(friend.getByRole('button', { name: 'Rematch' })).toBeVisible()
  await page.getByRole('button', { name: 'Rematch' }).click()
  for (const racer of [page, friend]) await expect(racer.locator('.start-lights .count')).toBeVisible({ timeout: 5000 })
  for (const racer of [page, friend]) await expect(racer.getByPlaceholder('Type here')).toBeVisible({ timeout: 8000 })
})

test('a late visitor watches the race live, then races the next round', async ({ page, browser }) => {
  test.setTimeout(180_000)
  await open(page, '/')
  await page.getByRole('button', { name: 'Race friends' }).click()
  await expect(page).toHaveURL(/\/room\/[A-HJKMNP-Z2-9]{6}$/)
  const path = new URL(await page.getByLabel('Room link').inputValue()).pathname
  const friend = await (await browser.newContext()).newPage()
  await friend.goto(new URL(path, BASE_URL).toString())
  await expect(page.getByRole('heading', { name: /Racers 2 of 5/ })).toBeVisible()
  await page.getByRole('button', { name: 'Start the race' }).click()
  await expect(page.getByPlaceholder('Type here')).toBeVisible({ timeout: 8000 })

  // Arriving mid-race: no refusal, a banner, the cars and their speeds, and nothing to type.
  const late = await (await browser.newContext()).newPage()
  await late.goto(new URL(path, BASE_URL).toString())
  await expect(late.getByText('Race in progress')).toBeVisible()
  await expect(late.getByText('You’re in the next race.')).toBeVisible()
  await expect(late.getByRole('heading', { name: 'Live speeds' })).toBeVisible()
  await expect(late.locator('.passage')).toHaveCount(0)
  await expect(late.getByLabel('Type the passage here')).toHaveCount(0)
  await expect(page.getByText('1 watching')).toBeVisible()

  // Both racers finish; the watcher sees the standings and is promised the next round.
  const text = (await page.locator('.passage').textContent()) ?? ''
  await page.getByLabel('Type the passage here').pressSequentially(text, { delay: 40 })
  await friend.getByLabel('Type the passage here').pressSequentially(text, { delay: 40 })
  await expect(late.getByRole('heading', { name: 'Standings' })).toBeVisible({ timeout: 10_000 })
  await expect(late.getByText('You’re in the next round.')).toBeVisible()
  await expect(late.getByRole('button', { name: 'Rematch' })).toHaveCount(0)

  // The friend asks first (not enough on its own), then the host: all three race.
  await friend.getByRole('button', { name: 'Rematch' }).click()
  await expect(page.getByText(/1 of 2 want a rematch/)).toBeVisible()
  await page.getByRole('button', { name: 'Rematch' }).click()
  await expect(late.getByPlaceholder('Type here')).toBeVisible({ timeout: 8000 })
  await expect(late.getByText('Race in progress')).toHaveCount(0)
})

test('friends pick racing names in the lobby: checked, unique, kept on the device', async ({ page, browser }) => {
  test.setTimeout(120_000)
  await open(page, '/')
  await page.getByRole('button', { name: 'Race friends' }).click()
  await expect(page).toHaveURL(/\/room\/[A-HJKMNP-Z2-9]{6}$/)
  const link = await page.getByLabel('Room link').inputValue()
  const field = page.getByLabel('Your racing name')
  await expect(field).not.toHaveValue('')

  // Too short, then markup: refused in the browser with a reason, and nothing is sent.
  await field.fill('A')
  await expect(page.getByText('Use at least 2 characters.')).toBeVisible()
  await field.fill('<b>Ana</b>')
  await expect(page.getByText('Use letters, numbers, spaces')).toBeVisible()
  await field.press('Enter')
  await expect(page.getByRole('listitem').filter({ hasText: '<b>' })).toHaveCount(0)

  await field.fill('  Ana  ')
  await field.press('Enter')
  await expect(page.getByRole('listitem').filter({ hasText: 'Ana' })).toContainText('(you)')
  await expect(field).toHaveValue('Ana')

  // The friend asks for the same name: the room makes it "Ana 2", and both see it.
  const friend = await (await browser.newContext()).newPage()
  await friend.goto(new URL(new URL(link).pathname, BASE_URL).toString())
  const friendField = friend.getByLabel('Your racing name')
  await friendField.fill('Ana')
  await friendField.press('Enter')
  await expect(friendField).toHaveValue('Ana 2')
  await expect(page.getByRole('listitem').filter({ hasText: 'Ana 2' })).toBeVisible()

  // Kept on this device: a new visit to the room brings the name back.
  await page.reload()
  await expect(page.getByLabel('Your racing name')).toHaveValue('Ana')
})

test('a code that cannot exist is a 404', async ({ page }) => {
  const response = await page.goto(`${BASE_URL}/room/not-a-room`)
  expect(response?.status()).toBe(404)
})
