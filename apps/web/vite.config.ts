import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import viteReact from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [
    // Runs the app in workerd (the Workers runtime) in dev and preview, with local bindings
    // (D1, R2, Queues…) from wrangler.jsonc. E2E runs keep their data apart.
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      persistState: process.env.E2E ? { path: '.wrangler/e2e' } : true,
      // A test build can never replace the real Worker: if someone runs `wrangler deploy` with it
      // still in dist/, it becomes a separate Worker with no domains, no workers.dev address and no
      // cron jobs. Put test-only vars (fixture-server URLs, stand-in keys) here too. A function,
      // because the object form merges lists (routes, crons) instead of replacing them.
      config: process.env.E2E
        ? (config) => {
            config.name = `${config.name}-e2e-build`
            config.routes = []
            config.workers_dev = false
            config.preview_urls = false
            config.triggers = { crons: [] }
          }
        : undefined,
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],

  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },

  // Dev only: pre-bundle every dependency the app uses at startup, so Vite doesn't re-optimize
  // mid-session (a cause of flaky end-to-end tests).
  optimizeDeps: {
    entries: ['src/routes/**/*.tsx', 'src/components/**/*.tsx'],
  },

  // Don't reload the dev server for files the app or the tests write.
  server: {
    watch: {
      ignored: ['**/.wrangler/**', '**/.pglite/**', '**/test-results/**', '**/playwright-report/**', '**/dist/**'],
    },
  },
})
