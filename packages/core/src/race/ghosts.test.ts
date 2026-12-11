import { describe, expect, it } from 'bun:test'
import { botChars, botFinishMs, botsFor, ghostFinishMs, ghostProgress, parseGhostRun, placeOf, SAMPLE_MS } from './ghosts'

describe('ghosts', () => {
  it('makes three bots, around the best run when there is one', () => {
    expect(botsFor(null).map((bot) => bot.wpm)).toEqual([28, 45, 68])
    expect(botsFor(100).map((bot) => bot.wpm)).toEqual([80, 98, 115])
  })

  it('moves bots forward only, at about their speed', () => {
    for (const bot of botsFor(null)) {
      let last = 0
      for (let ms = 0; ms <= 120_000; ms += 50) {
        const chars = botChars(bot, ms)
        expect(chars).toBeGreaterThanOrEqual(last)
        last = chars
      }
      const perMinute = botChars(bot, 60_000) / 5
      expect(Math.abs(perMinute - bot.wpm)).toBeLessThan(bot.wpm * 0.1)
    }
  })

  it('finds when a bot finishes', () => {
    const [bot] = botsFor(null)
    if (!bot) throw new Error('no bot')
    const ms = botFinishMs(bot, 200)
    expect(botChars(bot, ms)).toBeGreaterThanOrEqual(200)
    expect(botChars(bot, ms - 5)).toBeLessThan(200)
  })

  it('replays a run between its samples', () => {
    const run = { wpm: 40, samples: [0, 0.5, 1] }
    expect(ghostProgress(run, 0)).toBe(0)
    expect(ghostProgress(run, SAMPLE_MS / 2)).toBeCloseTo(0.25)
    expect(ghostProgress(run, SAMPLE_MS * 5)).toBe(1)
    expect(ghostFinishMs(run)).toBe(SAMPLE_MS * 2)
  })

  it('rejects stored runs that are not runs', () => {
    expect(parseGhostRun({ wpm: 50, samples: [0, 0.5, 1] })).toEqual({ wpm: 50, samples: [0, 0.5, 1] })
    expect(parseGhostRun(null)).toBeNull()
    expect(parseGhostRun({ wpm: '50', samples: [0, 1] })).toBeNull()
    expect(parseGhostRun({ wpm: 50, samples: [0, 2] })).toBeNull()
    expect(parseGhostRun({ wpm: 9999, samples: [0, 1] })).toBeNull()
  })

  it('places the player among the cars that finished first', () => {
    expect(placeOf(30_000, [20_000, null, 40_000])).toBe(2)
    expect(placeOf(10_000, [null, null])).toBe(1)
  })
})
