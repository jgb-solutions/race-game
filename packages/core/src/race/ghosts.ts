/**
 * Ghost cars for practice: bots that type at a steady speed with a little human wobble, and a replay
 * of the player's own best run. Pure functions of time, so a car's position is the same on every
 * frame and every device. No Zod, no DOM.
 */

export type Bot = {
  /** Shown on the lane ("Rookie", "Cruiser"…): a key in the catalog under race.bots. */
  name: 'rookie' | 'cruiser' | 'rocket'
  wpm: number
  /** Phase and pace of the wobble, so the bots don't move in step. */
  phase: number
  wobble: number
}

/** Speeds without a best run to go by. */
const DEFAULT_SPEEDS = [28, 45, 68] as const

/**
 * The three bots. With a best run, they sit around it (a little slower, level, a little faster), so
 * every race is close; without one, a beginner, an average and a fast typist.
 */
export function botsFor(bestWpm: number | null): Bot[] {
  const speeds =
    bestWpm && bestWpm > 0
      ? [Math.max(12, Math.round(bestWpm * 0.8)), Math.max(15, Math.round(bestWpm * 0.98)), Math.max(20, Math.round(bestWpm * 1.15))]
      : DEFAULT_SPEEDS
  return [
    { name: 'rookie', wpm: speeds[0] ?? 28, phase: 0.4, wobble: 0.9 },
    { name: 'cruiser', wpm: speeds[1] ?? 45, phase: 2.1, wobble: 1.3 },
    { name: 'rocket', wpm: speeds[2] ?? 68, phase: 4.0, wobble: 0.7 },
  ]
}

/**
 * Characters a bot has typed after `ms`. Its speed wobbles by up to a quarter around its WPM, but
 * the car never goes backwards: chars = rate * (t + A·sin(ωt + φ)/ω) only grows while A < 1.
 */
export function botChars(bot: Bot, ms: number): number {
  if (ms <= 0) return 0
  const seconds = ms / 1000
  const rate = (bot.wpm * 5) / 60
  const amplitude = 0.25
  const omega = bot.wobble
  const chars = rate * (seconds + (amplitude * (Math.sin(omega * seconds + bot.phase) - Math.sin(bot.phase))) / omega)
  return Math.max(0, chars)
}

/** How often a run's progress is sampled for its replay. */
export const SAMPLE_MS = 250

/**
 * A recorded run: its WPM, and its progress (0 to 1 of the text) every SAMPLE_MS from the start.
 * Stored as a fraction so a best run on one passage can race on another.
 */
export type GhostRun = { wpm: number; samples: number[] }

/** A replay's progress (0 to 1) after `ms`, between two samples in a straight line; 1 after the last. */
export function ghostProgress(run: GhostRun, ms: number): number {
  if (ms <= 0 || run.samples.length === 0) return 0
  const at = ms / SAMPLE_MS
  const i = Math.floor(at)
  if (i >= run.samples.length - 1) return run.samples.length > 0 ? 1 : 0
  const a = run.samples[i] ?? 0
  const b = run.samples[i + 1] ?? a
  return Math.min(1, a + (b - a) * (at - i))
}

/** Checks a stored ghost (from localStorage, so anything could be there) without Zod. */
/** Faster than any human typist: a run above this is not kept (pasted or scripted). */
export const MAX_GHOST_WPM = 400

export function parseGhostRun(value: unknown): GhostRun | null {
  if (typeof value !== 'object' || value === null) return null
  const { wpm, samples } = value as { wpm?: unknown; samples?: unknown }
  if (typeof wpm !== 'number' || !Number.isFinite(wpm) || wpm <= 0 || wpm > MAX_GHOST_WPM) return null
  if (!Array.isArray(samples) || samples.length < 2 || samples.length > 4800) return null
  if (!samples.every((s): s is number => typeof s === 'number' && Number.isFinite(s) && s >= 0 && s <= 1)) return null
  return { wpm: Math.round(wpm), samples }
}

/**
 * The finishing order: the player's finish time against each other car's. Cars that never finished
 * come after. Returns the player's place, from 1.
 */
export function placeOf(playerMs: number, otherFinishMs: readonly (number | null)[]): number {
  return 1 + otherFinishMs.filter((ms) => ms !== null && ms < playerMs).length
}

/** When a bot reaches `totalChars`, found by bisection (botChars only grows). */
export function botFinishMs(bot: Bot, totalChars: number): number {
  let lo = 0
  let hi = 1000
  while (botChars(bot, hi) < totalChars) hi *= 2
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (botChars(bot, mid) < totalChars) lo = mid
    else hi = mid
  }
  return Math.round(hi)
}

/** When a replay first reaches the end, or null if it never did. */
export function ghostFinishMs(run: GhostRun): number | null {
  const i = run.samples.findIndex((s) => s >= 1)
  return i === -1 ? null : i * SAMPLE_MS
}
