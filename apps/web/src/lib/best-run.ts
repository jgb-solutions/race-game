import { type GhostRun, parseGhostRun } from '@race/core/race/ghosts'

/** The player's best practice run, kept on their device (listed in the privacy policy). */
const KEY = 'race.bestRun.v1'

export function loadBestRun(): GhostRun | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? parseGhostRun(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function saveBestRun(run: GhostRun) {
  try {
    localStorage.setItem(KEY, JSON.stringify(run))
  } catch {
    // Storage full or off: the ghost just won't be there next time.
  }
}
