import { type Page } from '@playwright/test'
import { expect, open, test } from './fixtures'
import { PAGES } from './pages'

/**
 * Pages translated by the browser (seen in production): Chrome's Translate swaps each text node
 * for its own <font><font>…</font></font>. When React then inserts or removes an element beside a
 * text node it rendered, that node is no longer in the page and React throws "NotFoundError:
 * Failed to execute 'insertBefore' (or 'removeChild') on 'Node'", and the error page shows. Keep text
 * that sits beside changing elements in its own element (see LESSONS.md, "Accessibility and quality").
 * Add the interactions of new pages here: anything that swaps an icon, a status or a message.
 */
async function translate(page: Page) {
  // Like Chrome, translate after the page has loaded (before hydration it would only cause a
  // hydration mismatch), then again whenever React adds text.
  await page.evaluate(() => {
    const run = (root: Node) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      const nodes: Text[] = []
      while (walker.nextNode()) {
        const node = walker.currentNode as Text
        const parent = node.parentElement
        if (!node.nodeValue?.trim() || !parent || ['FONT', 'SCRIPT', 'STYLE', 'TITLE'].includes(parent.tagName)) continue
        nodes.push(node)
      }
      for (const node of nodes) {
        const outer = document.createElement('font')
        const inner = document.createElement('font')
        inner.textContent = node.nodeValue
        outer.appendChild(inner)
        node.parentNode?.replaceChild(outer, node)
      }
    }
    run(document.body)
    new MutationObserver(() => run(document.body)).observe(document.body, { subtree: true, childList: true, characterData: true })
  })
}

function watchErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && /NotFoundError|insertBefore|removeChild/.test(message.text())) errors.push(message.text())
  })
  return errors
}

test('a translated practice race keeps working', async ({ page }) => {
  const errors = watchErrors(page)
  await open(page, '/practice')
  // The prerendered page swaps in its random passage first (the input waits for it).
  await expect(page.getByLabel('Type the passage here')).toBeEnabled()
  await translate(page)

  // The lights, the typing box and the error message all swap elements beside text.
  await page.getByRole('button', { name: 'Start race' }).click()
  const input = page.getByLabel('Type the passage here')
  await expect(input).toBeFocused({ timeout: 5000 })
  // Typing counts only once the lights turn green.
  await expect(page.getByPlaceholder('Type here')).toBeVisible({ timeout: 5000 })
  const text = (await page.locator('.passage').textContent()) ?? ''
  await input.pressSequentially(text[0] === 'x' ? 'z' : 'x')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await input.press('Backspace')
  await input.pressSequentially(text.slice(0, 12), { delay: 30 })
  await expect(input).toHaveAttribute('aria-invalid', 'false')

  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('every page survives translation and moving between pages', async ({ page }) => {
  const errors = watchErrors(page)
  for (const path of PAGES) {
    await open(page, path)
    await translate(page)
    // A client-side move to another page re-renders the frame around translated text.
    const link = page.locator('a[href="/"]').first()
    if (path !== '/' && (await link.isVisible())) {
      await link.click()
      await expect(page).toHaveURL(/\/$/)
    }
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0)
  }
  expect(errors).toEqual([])
})
