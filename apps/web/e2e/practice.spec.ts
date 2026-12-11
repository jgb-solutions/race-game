import { expect, open, test } from './fixtures'

/**
 * The passage on screen, as plain text: each word keeps its trailing space (typing.ts, splitWords).
 * Read once the input is enabled, after the prerendered page has swapped in its random passage.
 */
async function passageOf(page: import('@playwright/test').Page) {
  await expect(page.getByLabel('Type the passage here')).toBeEnabled()
  return (await page.locator('.passage').textContent()) ?? ''
}

async function startRace(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Start race' }).click()
  // "3", "2", "1" with a red light each second, then "Go!" at green: the box then asks for typing.
  for (const count of ['3', '2', '1', 'Go!']) await expect(page.locator('.start-lights .count')).toHaveText(count, { timeout: 3000 })
  await expect(page.getByPlaceholder('Type here')).toBeVisible({ timeout: 5000 })
}

test('a practice race: lights, type the passage, results, then a ghost of the best run', async ({ page }) => {
  test.setTimeout(150_000)
  await open(page, '/practice')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Practice race')
  const text = await passageOf(page)
  expect(text.length).toBeGreaterThan(100)

  await startRace(page)
  const input = page.getByLabel('Type the passage here')
  await expect(input).toBeFocused()
  // About 200 WPM: a human pace (runs over MAX_GHOST_WPM are not kept as a best run).
  await input.pressSequentially(text, { delay: 55 })

  await expect(page.getByRole('heading', { name: 'Finished!' })).toBeVisible()
  await expect(page.getByText('New best run!')).toBeVisible()
  await expect(page.getByText('Accuracy', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Race again' })).toBeFocused()

  // The best run is kept on this device, and races as a ghost car next time.
  const stored = await page.evaluate(() => localStorage.getItem('race.bestRun.v1'))
  expect(JSON.parse(stored ?? '{}').wpm).toBeGreaterThan(0)
  await open(page, '/practice')
  await expect(page.getByRole('group', { name: 'Race track' }).getByText('Best run')).toBeVisible()
})

test('a wrong letter turns the box red until it is fixed', async ({ page }) => {
  await open(page, '/practice')
  const text = await passageOf(page)
  await startRace(page)
  const input = page.getByLabel('Type the passage here')
  const wrong = text[0] === 'x' ? 'z' : 'x'
  await input.pressSequentially(wrong)
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Fix the red letters to keep going')).toBeVisible()
  await input.press('Backspace')
  await input.pressSequentially(text.slice(0, 1))
  await expect(input).toHaveAttribute('aria-invalid', 'false')
})

test('Enter starts the race, and sounds can be muted', async ({ page }) => {
  await open(page, '/practice')
  await page.getByRole('button', { name: 'Mute sounds' }).click()
  await expect(page.getByRole('button', { name: 'Turn sounds on' })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => localStorage.getItem('race.muted'))).toBe('1')
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Enter')
  await expect(page.getByPlaceholder('Type here')).toBeVisible({ timeout: 5000 })
})

test('the home page "Start" button starts the race with no second click', async ({ page }) => {
  await open(page, '/')
  await page.getByRole('link', { name: 'Start racing' }).click()
  await expect(page).toHaveURL(/\/practice$/)
  const input = page.getByLabel('Type the passage here')
  // The lights run at once, with the box focused (on phones the keyboard is up by green).
  await expect(input).toBeFocused()
  await expect(page.getByRole('button', { name: 'Start race' })).toHaveCount(0)
  await expect(page.getByPlaceholder('Type here')).toBeVisible({ timeout: 5000 })
  const text = await passageOf(page)
  await input.pressSequentially(text.slice(0, 5))
  await expect(input).toHaveAttribute('aria-invalid', 'false')

  // A reload waits for the player again.
  await page.reload()
  await expect(page.getByRole('button', { name: 'Start race' })).toBeVisible()
})

/**
 * The highlight used to hide the next word. While typing, the next two words stay uncovered
 * (the point at each one's centre hits that word, not the mark), and no word moves when one becomes current.
 */
for (const theme of ['paddock', 'night', 'arcade', 'sunny', 'purple', 'plum']) {
  for (const tag of ['', ' @mobile']) {
    test(`the next words stay readable and still while typing (${theme})${tag}`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('race.theme', t), theme)
      await open(page, '/practice')
      const text = await passageOf(page)
      const words = page.locator('.passage > span')
      // Measured from the passage's corner: starting the race scrolls the page, which moves every word on screen.
      const boxes = async () =>
        words.evaluateAll((els) => {
          const origin = els[0]!.parentElement!.getBoundingClientRect()
          return els.slice(0, 12).map((el) => {
            const r = el.getBoundingClientRect()
            return { x: r.x - origin.x, y: r.y - origin.y }
          })
        })
      const before = await boxes()
      await startRace(page)
      const input = page.getByLabel('Type the passage here')
      const firstWords = text.split(' ').slice(0, 3)
      for (let w = 0; w < 3; w++) {
        // Half of the word typed: the mark is on, the next words must still read.
        await input.pressSequentially(firstWords[w]!.slice(0, Math.ceil(firstWords[w]!.length / 2)))
        await expect(page.locator('.passage .current')).toContainText(firstWords[w]!)
        const uncovered = await page.locator('.passage').evaluate((passage) => {
          const marked = passage.querySelector('.current')!
          const after: Element[] = []
          for (let el = marked.nextElementSibling; el && after.length < 2; el = el.nextElementSibling) after.push(el)
          return after.map((el) => {
            // On a phone a long passage's first line can sit above the screen, where elementFromPoint finds nothing.
            el.scrollIntoView({ block: 'center' })
            const r = el.getBoundingClientRect()
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            const m = marked.getBoundingClientRect()
            const overlap = r.left < m.right && m.left < r.right && r.top < m.bottom && m.top < r.bottom
            return { word: el.textContent, hitsItself: hit === el, overlap, visible: getComputedStyle(el).opacity === '1' }
          })
        })
        for (const next of uncovered)
          expect(next, `next word "${next.word}"`).toEqual({ ...next, hitsItself: true, overlap: false, visible: true })
        await input.pressSequentially(firstWords[w]!.slice(Math.ceil(firstWords[w]!.length / 2)) + ' ')
      }
      // Nothing reflowed: every word sits where it sat before the race.
      const after = await boxes()
      // Within a pixel: a word at x.5 can round either way between two layouts of the same line.
      after.forEach((b, i) => {
        expect(Math.abs(b.x - before[i]!.x), `word ${i} x`).toBeLessThan(1)
        expect(Math.abs(b.y - before[i]!.y), `word ${i} y`).toBeLessThan(1)
      })
    })
  }
}
