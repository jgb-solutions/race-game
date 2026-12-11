import { rmSync } from 'node:fs'

/**
 * After the tests, delete the test build so a later `wrangler deploy` has nothing to upload
 * instead of shipping it: deploys go through Workers Builds (merging to main), never from a laptop.
 * On another project a leftover test build was deployed by hand and replaced production's API URLs and keys. The next `bun run build` makes a real one.
 */
export default function teardown() {
  rmSync('dist', { recursive: true, force: true })
  rmSync('.wrangler/deploy', { recursive: true, force: true })
}
