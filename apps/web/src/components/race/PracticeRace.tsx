import {
  type Bot,
  botChars,
  botFinishMs,
  botsFor,
  type GhostRun,
  ghostFinishMs,
  MAX_GHOST_WPM,
  ghostProgress,
  placeOf,
  SAMPLE_MS,
} from '@race/core/race/ghosts'
import { pickFrom } from '@race/core/race/pick'
import type { RaceText } from '@race/core/race/texts'
import { accuracy, hasMistake, splitWords, startTyping, type TypingState, typeInput, wpm } from '@race/core/race/typing'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AdSlot } from '@/components/AdSlot'
import { Icon } from '@/components/Icon'
import { loadBestRun, saveBestRun } from '@/lib/best-run'
import { useI18n } from '@/lib/i18n'
import { engine, isMuted, setMuted, sounds, unlockAudio } from '@/lib/race-sound'
import { countdownStatus, StartLights } from './StartLights'
import { type Lane, Track } from './Track'

type Phase = 'idle' | 'countdown' | 'racing' | 'done'

/** useSyncExternalStore's subscribe for a value that never changes once the page has hydrated. */
const noSubscribe = () => () => {}

type Result = { wpm: number; accuracy: number; ms: number; place: number; total: number; newBest: boolean; bestWpm: number }

/** The start lights: "3", "2", "1" with a red light each second, then green, as in rooms. */
const LIGHT_MS = 1000 // COUNT_STEP_MS in room.ts, not imported: practice never loads the room code.
/** How long the other cars keep driving after you finish, so you see them cross the line. */
const RUN_ON_MS = 6000

const BOT_COLORS: Record<Bot['name'], string> = {
  rookie: 'var(--color-car-rookie)',
  cruiser: 'var(--color-car-cruiser)',
  rocket: 'var(--color-car-rocket)',
}

/**
 * A practice race: you, the ghost of your best run (when there is one) and three bots. The text is
 * the loader's (or, on the prerendered page, one `pickAfterLoad` swaps in); "Race again" asks
 * `nextText` for another. Typing state lives in React (the passage
 * and the input show it); the cars move in a requestAnimationFrame loop that writes their --p
 * straight to the DOM, so the 60 frames a second never re-render the page.
 */
export function PracticeRace({
  text,
  nextText,
  autoStart = false,
  onAutoStarted,
  pickAfterLoad,
}: {
  text: RaceText
  nextText: (avoid: string) => Promise<RaceText>
  /**
   * The prerendered page's passages: once hydrated, a random one that fits the box replaces the
   * built-in one, and the input waits for it.
   */
  pickAfterLoad?: () => Promise<readonly RaceText[]>
  /** Start the countdown as soon as the page is ready (the player came from a "Start" link). */
  autoStart?: boolean
  onAutoStarted?: () => void
}) {
  const { t, locale } = useI18n()
  const [current, setCurrent] = useState(text)
  const sourceLine = (of: RaceText) =>
    of.source ? t('practice.source', { title: of.source.title, author: of.source.author, year: of.source.year }) : t('practice.ownText')
  const [picking, setPicking] = useState(pickAfterLoad !== undefined)
  const passageBox = useRef<HTMLDivElement>(null)
  const words = useMemo(() => splitWords(current.text), [current])
  const totalChars = useMemo(() => words.reduce((sum, word) => sum + word.length, 0), [words])

  const [phase, setPhase] = useState<Phase>('idle')
  const [lights, setLights] = useState(0)
  const [typing, setTyping] = useState<TypingState>(startTyping)
  const [result, setResult] = useState<Result | null>(null)
  // This device's saved settings exist only in the browser: read once hydrated, so the server HTML
  // and the first browser render match. A choice made on the page then overrides what was saved.
  const hydrated = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  )
  const savedBest = useMemo(() => (hydrated ? loadBestRun() : null), [hydrated])
  const [bestChoice, setBest] = useState<GhostRun | null | undefined>(undefined)
  const best = bestChoice === undefined ? savedBest : bestChoice
  const [mutedChoice, setMutedState] = useState<boolean | null>(null)
  const muted = mutedChoice ?? (hydrated && isMuted())
  // The bots' speeds follow your best run, so set when a race begins (raceAgain sets best first).
  const bots = useMemo(() => botsFor(best?.wpm ?? null), [best])
  const [places, setPlaces] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const againRef = useRef<HTMLButtonElement>(null)
  const wpmRef = useRef<HTMLSpanElement>(null)
  const cars = useRef(new Map<string, HTMLDivElement>())
  const timers = useRef<number[]>([])
  const frame = useRef(0)
  // What the animation loop reads: kept in refs so the loop never restarts on a render.
  const race = useRef({ start: 0, finishedAt: 0, progress: 0, shown: 0, samples: [] as number[], lastWpmAt: 0 })
  const live = useRef({ typing, totalChars, bots, best, muted })
  useEffect(() => {
    live.current = { typing, totalChars, bots, best, muted }
  })

  const play = useCallback((sound: keyof typeof sounds) => {
    if (!live.current.muted) sounds[sound]()
  }, [])

  const carRef = useCallback(
    (id: string) => (el: HTMLDivElement | null) => {
      if (el) cars.current.set(id, el)
      else cars.current.delete(id)
    },
    [],
  )

  /** Each car's last progress and smoothed speed, for its --v (tilt, speed lines, exhaust). */
  const motion = useRef(new Map<string, { p: number; v: number }>())

  const setCar = (id: string, p: number) => {
    const el = cars.current.get(id)
    if (!el) return
    el.style.setProperty('--p', p.toFixed(4))
    const last = motion.current.get(id) ?? { p, v: 0 }
    // A car crossing the whole track in ~25 s moves ~0.0007 a frame: that reads as about half speed.
    const target = Math.min(1, Math.max(0, (p - last.p) * 700))
    const v = last.v + (target - last.v) * 0.12
    motion.current.set(id, { p, v: v < 0.01 ? 0 : v })
    el.style.setProperty('--v', v < 0.01 ? '0' : v.toFixed(3))
  }

  const stopLoop = () => {
    engine.stop()
    cancelAnimationFrame(frame.current)
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
  }
  useEffect(() => stopLoop, [])

  /** The animation loop: each frame moves every car to where it should be at this moment. */
  const startLoop = useCallback(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tick = () => {
      const now = performance.now()
      const r = race.current
      const { totalChars: total, bots: racers, best: ghost } = live.current
      const elapsed = now - r.start

      // Your car eases toward your progress, so it glides between letters instead of jumping.
      const target = r.progress
      r.shown = reduced ? target : r.shown + (target - r.shown) * 0.25
      if (Math.abs(target - r.shown) < 0.0005) r.shown = target
      setCar('you', r.shown)
      engine.set(r.finishedAt ? 0 : (motion.current.get('you')?.v ?? 0))
      for (const bot of racers) setCar(bot.name, Math.min(1, botChars(bot, elapsed) / total))
      if (ghost) setCar('ghost', ghostProgress(ghost, elapsed))

      // While you race: a progress sample every SAMPLE_MS (your replay, if this run is your best), and the live WPM.
      if (!r.finishedAt) {
        while (r.samples.length * SAMPLE_MS <= elapsed) r.samples.push(r.progress)
        if (now - r.lastWpmAt > 400 && wpmRef.current) {
          r.lastWpmAt = now
          wpmRef.current.textContent = t('practice.liveWpm', { wpm: wpm(live.current.typing.correctChars, elapsed) })
        }
      }
      if (r.finishedAt && now - r.finishedAt > RUN_ON_MS) {
        // Parked: no tilt, no exhaust.
        for (const el of cars.current.values()) el.style.setProperty('--v', '0')
        engine.stop()
        return
      }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }, [t])

  const resetCars = () => {
    race.current = { start: 0, finishedAt: 0, progress: 0, shown: 0, samples: [], lastWpmAt: 0 }
    motion.current.clear()
    for (const id of cars.current.keys()) setCar(id, 0)
    if (wpmRef.current) wpmRef.current.textContent = t('practice.liveWpm', { wpm: 0 })
  }

  /** Lights, then go. Called from a click or a key press, so the phone keyboard may open on focus. */
  const begin = useCallback(() => {
    if (!live.current.muted) unlockAudio()
    stopLoop()
    resetCars()
    setTyping(startTyping())
    setResult(null)
    setPlaces({})
    setLights(0)
    setPhase('countdown')
    inputRef.current?.focus()
    for (let i = 1; i <= 3; i++) {
      timers.current.push(
        window.setTimeout(
          () => {
            setLights(i)
            play('light')
          },
          LIGHT_MS * (i - 1),
        ),
      )
    }
    timers.current.push(
      window.setTimeout(() => {
        setLights(4)
        // "Go!" stays up for a step, then clears the track.
        timers.current.push(window.setTimeout(() => setLights(0), LIGHT_MS))
        play('go')
        if (!live.current.muted) engine.start()
        setPhase('racing')
        race.current.start = performance.now()
        startLoop()
        inputRef.current?.focus()
      }, LIGHT_MS * 3),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, startLoop])

  const finish = (state: TypingState) => {
    const r = race.current
    const now = performance.now()
    const ms = Math.max(1, now - r.start)
    r.finishedAt = now
    r.progress = 1
    r.samples.push(1)
    const { bots: racers, best: ghost } = live.current
    const others: (number | null)[] = racers.map((bot) => botFinishMs(bot, totalChars))
    if (ghost) others.push(ghostFinishMs(ghost))
    const place = placeOf(ms, others)
    const speed = wpm(totalChars, ms)
    // The header's live speed ends on the same number the results show.
    if (wpmRef.current) wpmRef.current.textContent = t('practice.liveWpm', { wpm: speed })
    const newBest = speed <= MAX_GHOST_WPM && (!ghost || speed > ghost.wpm)
    if (newBest) saveBestRun({ wpm: speed, samples: r.samples })
    // Each car's place at the line, the same order placeOf counts.
    const order = [{ id: 'you', ms }, ...racers.map((bot, i) => ({ id: bot.name, ms: others[i] ?? Infinity }))]
    if (ghost) order.push({ id: 'ghost', ms: others[racers.length] ?? Infinity })
    order.sort((a, b) => a.ms - b.ms)
    setPlaces(Object.fromEntries(order.filter((car) => car.ms !== Infinity).map((car, i) => [car.id, i + 1])))
    setResult({
      wpm: speed,
      accuracy: accuracy(state.hits, state.misses),
      ms,
      place,
      total: order.length,
      newBest,
      bestWpm: newBest ? speed : (ghost?.wpm ?? speed),
    })
    setPhase('done')
    play('finish')
  }

  // Results: the "Race again" button takes the focus, so Enter starts the next race.
  useEffect(() => {
    if (phase === 'done') againRef.current?.focus()
  }, [phase])

  // Enter starts the first race, from anywhere on the page that isn't a control.
  useEffect(() => {
    if (phase !== 'idle') return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      if (target?.closest('a, button, input, textarea, select, [contenteditable]')) return
      event.preventDefault()
      begin()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, begin])

  // Arriving from a "Start" link: the lights begin at once, with the typing box focused. Runs once
  // per mount (deps are only the two flags); the cleanup lets a remount, like React's dev double
  // mount that clears the light timers, start it again.
  const autoStarted = useRef(false)
  useEffect(() => {
    if (!autoStart || !hydrated || picking || autoStarted.current) return
    autoStarted.current = true
    begin()
    onAutoStarted?.()
    return () => {
      autoStarted.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, hydrated, picking])

  // The prerendered page: swap the built-in passage for a random one with no layout shift. The box
  // keeps its height (min-height), and only passages that fit in it are picked (each measured in a
  // hidden copy of the box at its real width). Offline, the built-in passage stays.
  useEffect(() => {
    if (!pickAfterLoad) return
    let cancelled = false
    void (async () => {
      try {
        const texts = await pickAfterLoad()
        const box = passageBox.current
        if (cancelled || !box) return
        const height = box.offsetHeight
        box.style.minHeight = `${height}px`
        const fitting = texts.filter((candidate) => fits(box, [candidate.text, sourceLine(candidate)], height))
        if (fitting.length > 0) setCurrent(pickFrom(fitting, Math.random()))
      } catch {
        // The passage file didn't load: race the built-in passage.
      } finally {
        if (!cancelled) setPicking(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // Once per mount: the parent passes a new function on each render, and sourceLine only formats.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The reserved height is for the first swap only: a new passage or a resized window lets the box
  // follow its text again.
  useEffect(() => {
    const release = () => passageBox.current?.style.removeProperty('min-height')
    window.addEventListener('resize', release)
    return () => window.removeEventListener('resize', release)
  }, [])

  const onInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (phase !== 'racing') return
    const next = typeInput(words, typing, event.target.value)
    race.current.progress = next.correctChars / totalChars
    if (next.misses > typing.misses) play('miss')
    else if (next.wordIndex > typing.wordIndex && !next.finished) play('word')
    else if (next.hits > typing.hits) play('key')
    setTyping(next)
    if (next.finished) finish(next)
  }

  const raceAgain = async () => {
    if (loading) return
    // Focus and wake the sound first, inside the click: phones allow both only from a user's gesture.
    inputRef.current?.focus()
    if (!muted) unlockAudio()
    setLoading(true)
    try {
      passageBox.current?.style.removeProperty('min-height')
      setCurrent(await nextText(current.id))
    } catch {
      // Offline or the server didn't answer: race the same passage again.
    } finally {
      setLoading(false)
    }
    setBest(loadBestRun())
    begin()
  }

  const toggleMute = () => {
    setMuted(!muted)
    setMutedState(!muted)
  }

  const lanes: Lane[] = [
    { id: 'you', label: t('practice.you'), color: 'var(--color-car-you)', you: true },
    ...(best ? [{ id: 'ghost', label: t('practice.ghost'), color: 'var(--color-car-ghost)', ghost: true }] : []),
    ...bots.map((bot) => ({ id: bot.name, label: t(`practice.${bot.name}`), color: BOT_COLORS[bot.name] })),
  ].map((lane) => ({ ...lane, place: places[lane.id] ? t(`results.place${places[lane.id] as 1 | 2 | 3 | 4 | 5}`) : undefined }))

  const mistake = phase === 'racing' && hasMistake(words, typing)
  const percent = Math.round((typing.correctChars / totalChars) * 100)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-sm text-muted tabular-nums">
          <span ref={wpmRef} className="display text-2xl text-brand-text">
            {t('practice.liveWpm', { wpm: 0 })}
          </span>
          <span>{t('practice.progress', { percent })}</span>
        </div>
        <div className="flex items-center gap-2">
          {(phase === 'racing' || phase === 'countdown') && (
            <button type="button" className="btn btn-secondary" onClick={begin}>
              <Icon name="refresh" size={18} />
              {t('practice.restart')}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={toggleMute}
            aria-pressed={muted}
            aria-label={muted ? t('practice.unmute') : t('practice.mute')}
            title={muted ? t('practice.unmute') : t('practice.mute')}
          >
            <Icon name={muted ? 'volume-off' : 'volume'} />
          </button>
        </div>
      </div>

      {/* Always mounted: screen readers skip a live region that appears together with its text. */}
      <p className="sr-only" role="status">
        {phase === 'countdown' || (phase === 'racing' && lights >= 4)
          ? countdownStatus(lights, t)
          : phase === 'done' && result
            ? resultSummary(t, locale, result)
            : ''}
      </p>

      <Track lanes={lanes} carRef={carRef} label={t('practice.trackLabel')}>
        {(phase === 'countdown' || phase === 'racing') && <StartLights step={lights} />}
      </Track>

      {phase === 'done' && result && <Results result={result} onAgain={raceAgain} againRef={againRef} loading={loading} />}
      {/* Ads only once the race is over (never while typing or during a race). */}
      {phase === 'done' && result && <AdSlot />}

      {/* Always mounted, even on the results: "Race again" focuses the input inside its click. */}
      <section className="card p-5 sm:p-6 space-y-4" aria-label={t('practice.passageLabel')}>
        <div ref={passageBox} className="space-y-4">
          <p className="passage" lang={current.locale}>
            {words.map((word, i) => (
              <Word
                key={i}
                word={word}
                state={i < typing.wordIndex ? 'done' : i === typing.wordIndex ? 'current' : 'todo'}
                input={typing.input}
              />
            ))}
          </p>
          <p className="text-xs text-muted">{sourceLine(current)}</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label htmlFor="race-input" className="sr-only">
            {t('practice.inputLabel')}
          </label>
          <input
            id="race-input"
            ref={inputRef}
            className="input type-input flex-1"
            value={phase === 'racing' ? typing.input : ''}
            onChange={onInput}
            disabled={picking}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && phase === 'idle') {
                event.preventDefault()
                begin()
              }
            }}
            aria-invalid={mistake}
            aria-describedby={mistake || phase === 'idle' ? 'race-hint' : undefined}
            placeholder={
              phase === 'idle'
                ? t('practice.inputPlaceholderIdle')
                : phase === 'countdown'
                  ? t('practice.inputPlaceholderCountdown')
                  : t('practice.inputPlaceholder')
            }
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            name="race-input"
            enterKeyHint="next"
            lang={current.locale}
          />
          {phase === 'idle' && (
            <button type="button" className="btn btn-lg" onClick={begin} disabled={picking}>
              <Icon name="flag" />
              {t('practice.start')}
            </button>
          )}
        </div>
        <p id="race-hint" className="text-sm min-h-5" aria-live="polite">
          {mistake ? (
            <span className="text-danger">{t('practice.fixTypo')}</span>
          ) : phase === 'idle' ? (
            <span className="text-muted hidden sm:inline">{t('practice.startHint', { key: 'Enter' })}</span>
          ) : null}
        </p>
      </section>
    </div>
  )
}

/**
 * One word of the passage: done, the one being typed (right letters green, wrong ones red), or still to come.
 * The mark covers the current word's letters only: its trailing space sits outside it, so the next word is
 * never covered or pushed (globals.css, `.passage .current`).
 */
export function Word({ word, state, input }: { word: string; state: 'done' | 'current' | 'todo'; input: string }) {
  if (state === 'done') return <span className="done">{word}</span>
  if (state === 'todo') return <span>{word}</span>
  const space = word.endsWith(' ') ? ' ' : ''
  const letters = space ? word.slice(0, -1) : word
  let right = 0
  while (right < input.length && right < letters.length && sameChar(letters[right], input[right])) right++
  const wrongEnd = Math.min(letters.length, Math.max(right, input.length))
  const spaceWrong = space !== '' && input.length > letters.length && (right < letters.length || input[letters.length] !== ' ')
  return (
    <>
      <span className="current" aria-current="true">
        <span className="ok">{letters.slice(0, right)}</span>
        {wrongEnd > right && <span className="wrong">{letters.slice(right, wrongEnd)}</span>}
        {/* In their own elements: a translated page swaps bare text, and the red span is inserted beside it. */}
        <span className="next">{letters.slice(wrongEnd, wrongEnd + 1)}</span>
        <span>{letters.slice(wrongEnd + 1)}</span>
        {/* A wrong key where the space goes shows red on the space itself. */}
        {spaceWrong && <span className="wrong">{space}</span>}
      </span>
      {!spaceWrong && space}
    </>
  )
}

/** Letters match as the typing rules compare them (curly and straight quotes alike: typing.ts). */
function sameChar(a: string | undefined, b: string | undefined): boolean {
  if (a === b) return true
  const fold = (c: string | undefined) =>
    (c ?? '')
      .replace(/[‘’‚‛]/g, "'")
      .replace(/[“”„«»]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/\u00a0/g, ' ')
  return fold(a) === fold(b)
}

type T = ReturnType<typeof useI18n>['t']

function resultWords(t: T, locale: string, result: Result) {
  const time = t('results.seconds', {
    value: new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(result.ms / 1000),
  })
  return { time, place: t(`results.place${result.place as 1 | 2 | 3 | 4 | 5}`) }
}

/** The one-line result a screen reader hears when the race ends. */
function resultSummary(t: T, locale: string, result: Result) {
  const { place, time } = resultWords(t, locale, result)
  return t('results.summary', { place, total: result.total, wpm: result.wpm, accuracy: result.accuracy, time })
}

function Results({
  result,
  onAgain,
  againRef,
  loading,
}: {
  result: Result
  onAgain: () => void
  againRef: React.RefObject<HTMLButtonElement | null>
  loading: boolean
}) {
  const { t, locale } = useI18n()
  const { place, time } = resultWords(t, locale, result)
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="results-heading">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <h2 id="results-heading" className="display text-4xl sm:text-5xl text-brand-text">
          {t('results.heading')}
        </h2>
        {result.newBest ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-typed">
            <Icon name="trophy" size={18} />
            {t('results.newBest')}
          </p>
        ) : (
          <p className="text-sm text-muted">{t('results.best', { wpm: result.bestWpm })}</p>
        )}
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-5 mb-6">
        <div className="stat">
          <dt className="stat-label">{t('results.placeLabel')}</dt>
          <dd className="stat-value">
            {place} <span className="text-base text-muted font-sans font-normal">{t('results.placeOf', { total: result.total })}</span>
          </dd>
        </div>
        <div className="stat">
          <dt className="stat-label">{t('results.wpm')}</dt>
          <dd className="stat-value text-brand-text">{result.wpm}</dd>
        </div>
        <div className="stat">
          <dt className="stat-label">{t('results.accuracy')}</dt>
          <dd className="stat-value">{result.accuracy}%</dd>
        </div>
        <div className="stat">
          <dt className="stat-label">{t('results.time')}</dt>
          <dd className="stat-value">{time}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <button ref={againRef} type="button" className="btn btn-lg" onClick={onAgain} aria-busy={loading} aria-disabled={loading}>
          <Icon name="refresh" className={loading ? 'animate-spin motion-reduce:animate-none' : undefined} />
          {loading ? t('practice.loading') : t('practice.raceAgain')}
        </button>
        <span className="text-sm text-muted hidden sm:inline">{t('practice.raceAgainHint', { key: 'Enter' })}</span>
      </div>
    </section>
  )
}

/**
 * Whether these lines (the passage, then its source) fit in `box`'s height: measured in a hidden
 * copy of the box at its width, as plain text (the typing marks never change a line's length).
 */
function fits(box: HTMLElement, lines: readonly string[], height: number): boolean {
  const copy = box.cloneNode(true) as HTMLElement
  copy.style.cssText = `position:absolute;visibility:hidden;width:${box.offsetWidth}px;min-height:0`
  copy.setAttribute('aria-hidden', 'true')
  Array.from(copy.children).forEach((line, i) => {
    line.textContent = lines[i] ?? ''
  })
  box.parentElement?.appendChild(copy)
  const fitsIn = copy.offsetHeight <= height
  copy.remove()
  return fitsIn
}
