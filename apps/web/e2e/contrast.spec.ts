import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { THEMES } from '../src/lib/themes'
import { FAKE_PASSAGE, fakeRoom } from './fake-room'
import { expect, open, test } from './fixtures'

/**
 * Text and everything else on a background stays readable in every theme.
 * axe's color-contrast rule runs on each page and each state a racer sees (idle, mid-race with a
 * wrong letter, results; the room lobby, a live room race and its standings), in all six themes.
 * Any violation fails. Non-text contrast (borders, focus rings, cars: 3:1) is checked as token pairs
 * in src/lib/themes.test.ts.
 */
async function contrastIssues(page: Page, state: string): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
  return results.violations.flatMap((v) =>
    v.nodes.map((n) => `${state}: ${n.target.join(' ')} → ${(n.any[0]?.message ?? v.help).replace(/\s+/g, ' ')}`),
  )
}

/**
 * axe skips disabled controls, but a disabled button's label must still be read ("Start the race"
 * while waiting for a friend): its text against its own fill, at 4.5:1.
 */
async function disabledButtonIssues(page: Page, state: string): Promise<string[]> {
  const found = await page.locator('button.btn:disabled').evaluateAll((buttons) => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
    const lum = (c: string) => {
      const [r = 0, g = 0, b = 0] = rgb(c).map((v) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    return buttons.map((el) => {
      const cs = getComputedStyle(el)
      const [a, b] = [lum(cs.color), lum(cs.backgroundColor)].sort((x, y) => y - x)
      return { label: el.textContent?.trim() ?? '', ratio: (a! + 0.05) / (b! + 0.05) }
    })
  })
  return found.filter((f) => f.ratio < 4.5).map((f) => `${state}: disabled "${f.label}" → ${f.ratio.toFixed(2)}:1`)
}

/**
 * Types a word at a time with one input event each (insertText: the same onChange a phone keyboard
 * sends), so a busy runner isn't slowed by a key event per letter.
 */
async function typeWords(page: Page, text: string): Promise<void> {
  await page.getByLabel('Type the passage here').focus()
  for (const word of text.match(/\S+\s*|\s+/g) ?? []) await page.keyboard.insertText(word)
}

for (const theme of THEMES) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      // Animations are paused so axe reads the settled colours, not a frame of a fade.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.addInitScript((t) => localStorage.setItem('race.theme', t), theme)
    })

    // One test per page, so each stays short on a busy runner and a retry repeats only that page.
    for (const path of ['/', '/privacy', '/does-not-exist']) {
      test(`${path} has readable contrast`, async ({ page }) => {
        await open(page, path)
        if (theme !== 'paddock') await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
        expect(await contrastIssues(page, path)).toEqual([])
      })
    }

    // Practice on one page: idle, mid-race with a wrong letter showing, then the results.
    test('practice has readable contrast', async ({ page }) => {
      const issues: string[] = []
      await open(page, '/practice')
      issues.push(...(await contrastIssues(page, 'practice idle')))
      const text = (await page.locator('.passage').textContent()) ?? ''
      await page.getByRole('button', { name: 'Start race' }).click()
      // The start lights run their fixed few seconds; "Type here" shows when the box takes typing.
      await expect(page.getByPlaceholder('Type here')).toBeVisible({ timeout: 15_000 })
      const input = page.getByLabel('Type the passage here')
      const words = text.slice(0, text.indexOf(' ', 20) + 1)
      await typeWords(page, words)
      await page.keyboard.insertText(text[words.length] === 'x' ? 'z' : 'x')
      await expect(input).toHaveAttribute('aria-invalid', 'true')
      issues.push(...(await contrastIssues(page, 'practice mid-race')))
      await input.press('Backspace')
      await typeWords(page, text.slice(words.length))
      await expect(page.getByRole('heading', { name: 'Finished!' })).toBeVisible()
      issues.push(...(await contrastIssues(page, 'practice results')))

      expect(issues).toEqual([])
    })

    // The room's screens, from a fake room in the test (e2e/fake-room.ts: the real room rules on a
    // short passage, no server), so they don't hang on the server's pace or limits; room.spec.ts
    // races the real one.
    test('a friend room has readable contrast', async ({ page }) => {
      const room = await fakeRoom(page)
      const issues: string[] = []
      await open(page, '/room/ABCDEF')
      await expect(page.getByText('Waiting for a friend to join')).toBeVisible()
      issues.push(...(await contrastIssues(page, 'room lobby (alone)')))
      await expect(page.locator('button.btn:disabled')).toHaveCount(1)
      issues.push(...(await disabledButtonIssues(page, 'room lobby (alone)')))
      room.addFriend()
      await expect(page.getByRole('heading', { name: /Racers 2 of 5/ })).toBeVisible()
      issues.push(...(await contrastIssues(page, 'room lobby (two racers)')))
      await page.getByRole('button', { name: 'Start the race' }).click()
      const input = page.getByLabel('Type the passage here')
      await expect(input).toBeEditable()
      await typeWords(page, FAKE_PASSAGE.slice(0, 15))
      issues.push(...(await contrastIssues(page, 'room mid-race')))
      room.friendFinishes()
      await typeWords(page, FAKE_PASSAGE.slice(15))
      await expect(page.getByRole('heading', { name: 'Standings' })).toBeVisible()
      issues.push(...(await contrastIssues(page, 'room results')))

      expect(issues).toEqual([])
    })
  })
}
