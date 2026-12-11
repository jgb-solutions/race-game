import { defineConfig, devices } from '@playwright/test'
import { BASE_URL, E2E_PORT } from './e2e/env'

/**
 * End-to-end tests: a real browser against a production build running in workerd (`vite preview`),
 * on a fresh local D1 database in .wrangler/e2e (your dev data in .wrangler/state isn't touched).
 *   bun run test:e2e          # headless
 *   bun run test:e2e --ui     # interactive
 */
export default defineConfig({
  testDir: './e2e',
  // Deletes the test build afterwards, so it can never be deployed by mistake (e2e/teardown.ts).
  globalTeardown: './e2e/teardown.ts',
  fullyParallel: true,
  // Three workers in CI, not one per core (fast pipelines): one workerd server answers
  // every browser, and on a shared runner six workers left pages unanswered for 30 s, failing a different test on each run:
  // three workers and a 60 s test timeout give the slow runs room without hiding real hangs.
  workers: process.env.CI ? 3 : undefined,
  timeout: process.env.CI ? 60_000 : 30_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: BASE_URL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, grepInvert: /@mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
    // Safari's engine, for the tests tagged @webkit (cards with a button inside, which WebKit lays out
    // differently). They run in Chromium too.
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@webkit/ },
  ],
  webServer: {
    command: `rm -rf .wrangler/e2e && bun --bun wrangler d1 migrations apply DB --local --persist-to .wrangler/e2e && bun --bun vite build && bun --bun vite preview --port ${E2E_PORT} --strictPort --host 127.0.0.1`,
    url: `${BASE_URL}/robots.txt`,
    env: { E2E: '1', CI: '1' },
    reuseExistingServer: false,
    stdout: 'ignore',
    timeout: 180_000,
  },
})
