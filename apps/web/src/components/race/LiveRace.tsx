import { checkName, generateName, isGeneratedName, NAME_MAX, type NameProblem } from '@race/core/race/names'
import {
  COUNT_STEP_MS,
  COUNTDOWN_MS,
  freeNames,
  MAX_RACERS,
  MIN_RACERS,
  parseServerMessage,
  type RacerView,
  type RoomView,
} from '@race/core/race/room'
import type { RaceText } from '@race/core/race/texts'
import { hasMistake, splitWords, startTyping, type TypingState, typeInput, wpm } from '@race/core/race/typing'
import { type FormEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { AdSlot } from '@/components/AdSlot'
import { Icon } from '@/components/Icon'
import { ShareButtons } from '@/components/ShareButtons'
import { useI18n } from '@/lib/i18n'
import { savedName, saveName } from '@/lib/race-name'
import { isMuted, setMuted, sounds, unlockAudio } from '@/lib/race-sound'
import { CreateRoomButton } from './CreateRoomButton'
import { RoomQr } from './RoomQr'
import { countdownStatus, StartLights } from './StartLights'
import { Word } from './PracticeRace'
import { type Lane, Track } from './Track'

/** Each car's paint, by its number in the room: everyone sees the same colours. */
const CAR_COLORS = [
  'var(--color-car-you)',
  'var(--color-car-rookie)',
  'var(--color-car-cruiser)',
  'var(--color-car-rocket)',
  'var(--color-car-ghost)',
] as const

/** How often the browser sends its progress while racing (the server keeps the latest). */
const SEND_MS = 120
/** Resends progress the room hasn't taken yet (a message that crossed the green light, say). */
const RESEND_MS = 1000
/** How long the cars keep gliding after the race ends. */
const RUN_ON_MS = 3000

type Live = { you: string; room: RoomView; text: RaceText }
type Problem = 'full' | 'gone' | 'lost'

/**
 * A live race in a friend room. The room (a Durable Object, src/server/race-room.ts) is the judge:
 * it sends the room on every change, and the cars about ten times a second while racing; this
 * page sends what you have typed. Your own car follows your typing at once; the others glide to
 * where the room last saw them. The cars move in a requestAnimationFrame loop that writes their
 * --p to the DOM, as in practice, so the frames never re-render the page.
 */
export function LiveRace({ code, url }: { code: string; url: string }) {
  const { t } = useI18n()
  const [live, setLive] = useState<Live | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [typing, setTyping] = useState<TypingState>(startTyping)
  const [clock, setClock] = useState(0)
  /** For someone watching: each racer's characters, as the room last sent them (racers don't need it). */
  const [seen, setSeen] = useState<Record<string, number>>({})
  const [mutedChoice, setMutedState] = useState<boolean | null>(null)
  const muted = mutedChoice ?? (typeof window !== 'undefined' && isMuted())

  const socket = useRef<WebSocket | null>(null)
  /** The room's clock minus ours, so the countdown matches everyone's. */
  const offset = useRef(0)
  /** Where the room last saw each car (0 to 1). */
  const targets = useRef(new Map<string, number>())
  const shown = useRef(new Map<string, number>())
  const cars = useRef(new Map<string, HTMLDivElement>())
  const frame = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const round = useRef(0)
  const sent = useRef({ chars: 0, at: 0 })
  const state = useRef({ live, typing, muted })
  useEffect(() => {
    state.current = { live, typing, muted }
  })

  const play = useCallback((sound: keyof typeof sounds) => {
    if (!state.current.muted) sounds[sound]()
  }, [])

  const send = useCallback((msg: object) => {
    const ws = socket.current
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
  }, [])

  // The connection: one per room code, again after "Join again".
  useEffect(() => {
    const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${scheme}//${window.location.host}/api/rooms/${code}/live`)
    socket.current = ws
    /** The name saved on this device goes to the room once per connection, with the first room message. */
    let named = false
    ws.addEventListener('message', (event) => {
      const msg = parseServerMessage(event.data)
      if (!msg) return
      if (msg.type === 'error') {
        setProblem(msg.code)
        return
      }
      offset.current = msg.now - Date.now()
      if (msg.type === 'cars') {
        if (msg.round !== round.current) return
        const total = state.current.live?.room.totalChars ?? 1
        for (const [id, chars] of msg.cars) targets.current.set(id, chars / total)
        const current = state.current.live
        if (current && !current.room.racers.some((r) => r.id === current.you))
          setSeen(Object.fromEntries(msg.cars.map(([id, chars]) => [id, chars])))
        return
      }
      // A new round (the countdown of a first race or a rematch): fresh typing and cars at the start.
      if (msg.room.round !== round.current) {
        round.current = msg.room.round
        sent.current = { chars: 0, at: 0 }
        setTyping(startTyping())
        targets.current.clear()
        shown.current.clear()
      }
      if (!named) {
        named = true
        const saved = savedName()
        const mine = msg.room.racers.find((r) => r.id === msg.you)
        // A racer in the lobby, or someone watching (the name is theirs when they get a lane).
        const canRename = mine ? msg.room.phase === 'lobby' && mine.name !== saved : true
        if (saved && canRename && (freeNames(msg.room.kind) || isGeneratedName(saved)))
          ws.send(JSON.stringify({ type: 'name', name: saved }))
      }
      for (const racer of msg.room.racers) targets.current.set(racer.id, racer.chars / msg.room.totalChars)
      setLive({ you: msg.you, room: msg.room, text: msg.text })
      setProblem(null)
    })
    ws.addEventListener('close', () => {
      if (socket.current === ws) setProblem((current) => current ?? 'lost')
    })
    return () => {
      socket.current = null
      ws.close()
    }
  }, [code, attempt])

  const room = live?.room
  const phase = room?.phase
  /** The room's clock, as of the last tick (state, so renders never read the offset ref). */
  const serverNow = clock
  // The room turns green at startAt; typing opens on this clock so no one waits for the message.
  const green = room?.startAt != null && (phase === 'racing' || (phase === 'countdown' && serverNow >= room.startAt))
  const racing = green
  const remaining = room?.startAt != null ? room.startAt - serverNow : COUNTDOWN_MS
  // "3", "2", "1" with a red light each, the last three seconds of the countdown, then "Go!" for a
  // second at green: all on the room's clock, so everyone sees the same number at once.
  const lights = green
    ? -remaining < COUNT_STEP_MS
      ? 4
      : 0
    : phase !== 'countdown'
      ? 0
      : remaining <= COUNT_STEP_MS
        ? 3
        : remaining <= COUNT_STEP_MS * 2
          ? 2
          : remaining <= COUNT_STEP_MS * 3
            ? 1
            : 0

  // A clock for the countdown and the live speed: ticks only while a race is on.
  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'racing') return
    const tick = () => setClock(Date.now() + offset.current)
    const first = window.setTimeout(tick, 0)
    const id = window.setInterval(tick, 100)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [phase])

  // The lights' sounds, and the typing box ready at green.
  const lastLight = useRef(0)
  useEffect(() => {
    if (lights === lastLight.current) return
    lastLight.current = lights
    if (lights >= 1 && lights <= 3) play('light')
    if (lights === 4) {
      play('go')
      inputRef.current?.focus()
    }
  }, [lights, play])

  // Your progress to the room: when it changes, and again until the room has taken it.
  useEffect(() => {
    if (!racing) return
    const id = window.setInterval(() => {
      const { typing: now, live: current } = state.current
      if (!current) return
      const mine = current.room.racers.find((r) => r.id === current.you)
      const seen = Math.round((targets.current.get(current.you) ?? 0) * current.room.totalChars)
      const stale = now.correctChars > seen && Date.now() - sent.current.at > RESEND_MS
      if (mine?.finishMs != null || (now.correctChars === sent.current.chars && !stale)) return
      send({ type: 'progress', round: round.current, chars: now.correctChars, hits: now.hits, misses: now.misses })
      sent.current = { chars: now.correctChars, at: Date.now() }
    }, SEND_MS)
    return () => window.clearInterval(id)
  }, [racing, send])

  const carRef = useCallback(
    (id: string) => (el: HTMLDivElement | null) => {
      if (el) cars.current.set(id, el)
      else cars.current.delete(id)
    },
    [],
  )

  // The cars: each frame, every car glides toward where it should be.
  useEffect(() => {
    if (phase !== 'countdown' && phase !== 'racing' && phase !== 'done') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const until = phase === 'done' ? performance.now() + RUN_ON_MS : Infinity
    const tick = () => {
      const current = state.current
      for (const [id, el] of cars.current) {
        const target =
          current.live && id === current.live.you && phase !== 'done'
            ? current.typing.correctChars / current.live.room.totalChars
            : (targets.current.get(id) ?? 0)
        const last = shown.current.get(id) ?? 0
        const next = reduced ? target : last + (target - last) * 0.2
        const p = Math.abs(target - next) < 0.0005 ? target : next
        shown.current.set(id, p)
        el.style.setProperty('--p', p.toFixed(4))
        el.style.setProperty('--v', Math.min(1, Math.max(0, (p - last) * 700)).toFixed(3))
      }
      if (performance.now() < until) frame.current = requestAnimationFrame(tick)
      else {
        // The run-on is over (or the tab was hidden through it): every car parks where it finished.
        for (const [id, el] of cars.current) {
          const target = targets.current.get(id) ?? 0
          shown.current.set(id, target)
          el.style.setProperty('--p', target.toFixed(4))
          el.style.setProperty('--v', '0')
        }
      }
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [phase])

  const passage = live?.text.text ?? ''
  const words = useMemo(() => splitWords(passage), [passage])

  const onInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!racing || typing.finished) return
    const next = typeInput(words, typing, event.target.value)
    if (next.misses > typing.misses) play('miss')
    else if (next.wordIndex > typing.wordIndex && !next.finished) play('word')
    else if (next.hits > typing.hits) play('key')
    setTyping(next)
    if (next.finished) {
      // At once, not at the next tick: the room times the finish when this arrives.
      send({ type: 'progress', round: round.current, chars: next.correctChars, hits: next.hits, misses: next.misses })
      sent.current = { chars: next.correctChars, at: Date.now() }
      play('finish')
    }
  }

  const toggleMute = () => {
    setMuted(!muted)
    setMutedState(!muted)
  }

  const isHost = live !== null && live.room.hostId === live.you
  /** Watching, not racing: arrived mid-race, or the room was full. */
  const watching = live !== null && !live.room.racers.some((r) => r.id === live.you)
  const startRace = () => {
    if (!muted) unlockAudio()
    inputRef.current?.focus()
    send({ type: 'start' })
  }
  const rename = (next: string) => {
    saveName(next)
    send({ type: 'name', name: next })
  }
  const rematch = () => {
    if (!muted) unlockAudio()
    send({ type: 'rematch' })
  }

  if (problem && problem !== 'lost') return <RoomProblem problem={problem} />
  if (!live || !room) {
    return (
      <div className="card p-6 sm:p-8 space-y-4" role="status">
        {problem === 'lost' ? <Lost onRetry={() => setAttempt((n) => n + 1)} /> : <p className="text-muted">{t('room.connecting')}</p>}
      </div>
    )
  }

  // Names are text from other people: React renders them as text, never as HTML.
  const name = (r: RacerView) => r.name || t('room.racer', { n: r.car + 1 })
  const lanes: Lane[] = [...room.racers]
    .sort((a, b) => a.car - b.car)
    .map((r) => ({
      id: r.id,
      // Your own lane says "You", as in practice: quicker to spot mid-race than your name.
      label: r.id === live.you ? t('practice.you') : name(r),
      color: CAR_COLORS[r.car] ?? CAR_COLORS[0],
      you: r.id === live.you,
      place: r.place ? t(`results.place${r.place as 1 | 2 | 3 | 4 | 5}`) : undefined,
    }))
  const me = room.racers.find((r) => r.id === live.you)
  const mistake = racing && hasMistake(words, typing)
  const elapsed = room.startAt === null ? 0 : Math.max(0, serverNow - room.startAt)
  const speed = me?.finishMs != null && me.wpm !== null ? me.wpm : wpm(typing.correctChars, elapsed)

  return (
    <div className="space-y-5">
      {problem === 'lost' && (
        <div className="card p-5">
          <Lost onRetry={() => setAttempt((n) => n + 1)} />
        </div>
      )}

      {watching && (
        <div className="card spectator-banner p-4 sm:p-5 flex items-center gap-3" role="status">
          <Icon name="flag" className="text-brand-text shrink-0 size-6" />
          <p>
            <strong className="display block text-xl leading-tight">
              {room.racers.length >= MAX_RACERS ? t('room.spectatingFullTitle') : t('room.spectatingTitle')}
            </strong>
            <span className="text-muted">{room.racers.length >= MAX_RACERS ? t('room.spectatingFull') : t('room.spectating')}</span>
          </p>
        </div>
      )}

      {phase === 'lobby' && (
        <Lobby code={code} url={url} room={room} you={live.you} name={name} isHost={isHost} onStart={startRace} onRename={rename} />
      )}

      {phase !== 'lobby' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {watching ? (
            <p className="text-sm text-muted">{room.spectators > 0 && t('room.watching', { count: room.spectators })}</p>
          ) : (
            <div className="flex items-center gap-4 text-sm text-muted tabular-nums">
              <span className="display text-2xl text-brand-text">
                {t('practice.liveWpm', { wpm: green || phase === 'done' ? speed : 0 })}
              </span>
              <span>{t('practice.progress', { percent: Math.round((typing.correctChars / room.totalChars) * 100) })}</span>
              {room.spectators > 0 && <span>{t('room.watching', { count: room.spectators })}</span>}
            </div>
          )}
          <MuteButton muted={muted} onToggle={toggleMute} />
        </div>
      )}

      <p className="sr-only" role="status">
        {phase === 'countdown' || lights >= 4 ? countdownStatus(lights, t) : phase === 'done' && me?.place ? summary(t, me, room) : ''}
      </p>

      <Track lanes={lanes} carRef={carRef} label={t('room.trackLabel')}>
        {(phase === 'countdown' || phase === 'racing') && <StartLights step={lights} />}
      </Track>

      {watching && phase === 'racing' && <LiveSpeeds room={room} name={name} elapsed={elapsed} seen={seen} />}

      {phase === 'done' && <Standings room={room} you={live.you} name={name} watching={watching} onRematch={rematch} />}
      {/* Results only, never while anyone types: an ad under the standings, after real content. */}
      {phase === 'done' && <AdSlot className="mt-8" />}

      {/* Countdown and race only: once the race is over the standings take its place. */}
      {(phase === 'countdown' || phase === 'racing') && !watching && (
        <section className="card p-5 sm:p-6 space-y-4" aria-label={t('practice.passageLabel')}>
          <p className="passage" lang={live.text.locale}>
            {words.map((word, i) => (
              <Word
                key={i}
                word={word}
                state={i < typing.wordIndex ? 'done' : i === typing.wordIndex ? 'current' : 'todo'}
                input={typing.input}
              />
            ))}
          </p>
          <p className="text-xs text-muted">
            {live.text.source
              ? t('practice.source', { title: live.text.source.title, author: live.text.source.author, year: live.text.source.year })
              : t('practice.ownText')}
          </p>
          <label htmlFor="race-input" className="sr-only">
            {t('practice.inputLabel')}
          </label>
          <input
            id="race-input"
            ref={inputRef}
            className="input type-input w-full"
            value={racing ? typing.input : ''}
            onChange={onInput}
            readOnly={!racing || typing.finished}
            aria-invalid={mistake}
            aria-describedby={mistake ? 'race-hint' : undefined}
            placeholder={phase === 'countdown' && !green ? t('practice.inputPlaceholderCountdown') : t('practice.inputPlaceholder')}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            name="race-input"
            enterKeyHint="next"
            lang={live.text.locale}
          />
          <p id="race-hint" className="text-sm min-h-5" aria-live="polite">
            {mistake && <span className="text-danger">{t('practice.fixTypo')}</span>}
          </p>
        </section>
      )}
    </div>
  )
}

type T = ReturnType<typeof useI18n>['t']

function summary(t: T, me: RacerView, room: RoomView) {
  const place = t(`results.place${me.place as 1 | 2 | 3 | 4 | 5}`)
  const time = me.finishMs === null ? t('room.dnf') : t('results.seconds', { value: (me.finishMs / 1000).toFixed(2) })
  return t('results.summary', { place, total: room.racers.length, wpm: me.wpm ?? 0, accuracy: me.accuracy ?? 0, time })
}

function MuteButton({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  const { t } = useI18n()
  const label = muted ? t('practice.unmute') : t('practice.mute')
  return (
    <button type="button" className="icon-btn" onClick={onToggle} aria-pressed={muted} aria-label={label} title={label}>
      <Icon name={muted ? 'volume-off' : 'volume'} />
    </button>
  )
}

function Lost({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n()
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="flex items-center gap-2 font-semibold">
        <Icon name="alert" className="text-danger" />
        {t('room.lost')}
      </p>
      <button type="button" className="btn" onClick={onRetry}>
        <Icon name="refresh" />
        {t('room.reconnect')}
      </button>
    </div>
  )
}

/** The room can't be joined: full, already racing, or closed. */
function RoomProblem({ problem }: { problem: Exclude<Problem, 'lost'> }) {
  const { t } = useI18n()
  return (
    <div className="card p-6 sm:p-8 space-y-5">
      <p className="flex items-start gap-3 text-lg font-semibold">
        <Icon name="alert" className="text-danger shrink-0 mt-1" />
        {t(`room.${problem}`)}
      </p>
      <CreateRoomButton />
    </div>
  )
}

function Lobby({
  code,
  url,
  room,
  you,
  name,
  isHost,
  onStart,
  onRename,
}: {
  code: string
  url: string
  room: RoomView
  you: string
  name: (r: RacerView) => string
  isHost: boolean
  onStart: () => void
  onRename: (name: string) => void
}) {
  const mine = room.racers.find((r) => r.id === you)
  const { t } = useI18n()
  // A friend race needs a friend: Start waits for a second racer (the room checks it too).
  const ready = room.kind !== 'friend' || room.racers.filter((r) => !r.bot).length >= MIN_RACERS
  const [copied, setCopied] = useState<'link' | 'code' | null>(null)
  const copy = async (what: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(what === 'link' ? url : code)
      setCopied(what)
      window.setTimeout(() => setCopied(null), 2000)
    } catch {
      // No clipboard (an old browser or a denied permission): the link and code stay selectable.
    }
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <section className="card p-5 sm:p-6 space-y-4" aria-labelledby="room-link-heading">
        <h2 id="room-link-heading" className="text-sm font-bold uppercase tracking-wide text-muted">
          {t('room.codeHeading')}
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          <p className="display font-mono text-4xl tracking-[0.2em] select-all sm:text-5xl">{code}</p>
          <button type="button" className="btn btn-secondary" onClick={() => copy('code')}>
            <Icon name={copied === 'code' ? 'check' : 'copy'} size={18} />
            {t('room.copyCode')}
          </button>
        </div>
        <p className="text-muted">{t('room.lead')}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="room-link" className="sr-only">
            {t('room.linkLabel')}
          </label>
          {/* From sm up only: on a phone the box cut the link's start off. There the big code, Copy link,
              the QR code and the share buttons carry it. */}
          <input
            id="room-link"
            name="room-link"
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            className="input flex-1 font-mono text-sm max-sm:hidden"
            value={url}
            readOnly
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="btn btn-secondary" onClick={() => copy('link')}>
            <Icon name={copied === 'link' ? 'check' : 'link'} size={18} />
            {t('room.copy')}
          </button>
          <span role="status" className="sr-only">
            {copied === 'link' ? t('room.copied') : copied === 'code' ? t('room.codeCopied') : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <RoomQr url={url} label={t('room.qrAlt')} />
          <p className="max-w-56 text-sm text-muted">{t('room.qr')}</p>
        </div>
        {!ready && (
          <div id="waiting-friend" className="waiting-friend flex items-center gap-3" role="status">
            <span className="waiting-dot" aria-hidden="true" />
            <p>
              <strong className="block">{t('room.waitingFriend')}</strong>
              <span className="text-muted">{t('room.waitingFriendHint')}</span>
            </p>
          </div>
        )}
        <ShareButtons url={url} title={t('room.title')} label="" />
      </section>

      <section className="card p-5 sm:p-6 space-y-4" aria-labelledby="room-racers-heading">
        <h2 id="room-racers-heading" className="font-bold">
          {t('room.racers', { count: room.racers.length, max: MAX_RACERS })}
        </h2>
        {mine && (
          // Keyed on the room's answer, so the field shows what the room settled on (" 2" when taken).
          <NameField key={mine.name} current={mine.name} free={freeNames(room.kind)} onRename={onRename} />
        )}
        <ul className="space-y-2">
          {[...room.racers]
            .sort((a, b) => a.car - b.car)
            .map((r) => (
              <li key={r.id} className="flex items-center gap-3">
                <span aria-hidden="true" className="size-4 rounded-full border-2 border-edge" style={{ background: CAR_COLORS[r.car] }} />
                <span className={`min-w-0 break-words${r.id === you ? ' font-bold' : ''}`}>
                  {name(r)}
                  {r.id === you && <span className="font-normal text-muted"> {t('room.youTag')}</span>}
                </span>
                {r.id === room.hostId && (
                  <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-muted">{t('room.host')}</span>
                )}
              </li>
            ))}
        </ul>
        {isHost ? (
          <div className="space-y-2">
            <button
              type="button"
              className="btn btn-lg w-full"
              onClick={onStart}
              disabled={!ready}
              aria-describedby={ready ? undefined : 'waiting-friend'}
            >
              <Icon name="flag" />
              {t('room.start')}
            </button>
          </div>
        ) : (
          <p className="text-muted" role="status">
            {t('room.waitingHost')}
          </p>
        )}
      </section>
    </div>
  )
}

const NAME_ERRORS = {
  short: 'room.nameShort',
  long: 'room.nameLong',
  characters: 'room.nameCharacters',
  blocked: 'room.nameBlocked',
} as const satisfies Record<NameProblem, string>

/**
 * Your racing name, in the lobby. Friend rooms take any name that passes the checks (names.ts, run
 * again by the room); public rooms only a generated one, from the dice. Saved on this device.
 */
function NameField({ current, free, onRename }: { current: string; free: boolean; onRename: (name: string) => void }) {
  const { t, locale } = useI18n()
  const id = useId()
  const [draft, setDraft] = useState(current)
  const [touched, setTouched] = useState(false)
  const checked = checkName(draft)
  const problem = touched && !checked.ok ? checked.problem : null
  const changed = checked.ok && checked.name !== current
  // Sent on Enter or when the field loses focus: no Save button to find on a phone.
  const commit = () => {
    setTouched(true)
    if (checked.ok && changed) onRename(checked.name)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    commit()
  }
  const reroll = () => {
    let next = generateName(locale)
    for (let i = 0; i < 4 && next === current; i++) next = generateName(locale)
    setDraft(next)
    onRename(next)
  }
  return (
    <form className="name-field space-y-2" onSubmit={submit}>
      <label htmlFor={`${id}-name`} className="block font-bold">
        {t('room.nameLabel')}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={`${id}-name`}
          name="racer-name"
          className="input min-w-0 flex-1 basis-40"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setTouched(true)
          }}
          onBlur={commit}
          readOnly={!free}
          maxLength={NAME_MAX * 2}
          autoComplete="nickname"
          spellCheck={false}
          enterKeyHint="done"
          aria-invalid={problem !== null}
          aria-describedby={`${id}-hint`}
        />
        <button type="button" className="btn btn-secondary" onClick={reroll} aria-label={t('room.rerollLabel')}>
          <Icon name="dice" size={18} />
          {t('room.reroll')}
        </button>
      </div>
      <p id={`${id}-hint`} className="text-sm" aria-live="polite">
        {problem ? (
          <span className="text-danger">{t(NAME_ERRORS[problem])}</span>
        ) : (
          <span className="text-muted">{free ? t('room.nameHint') : t('room.nameHintPublic')}</span>
        )}
      </p>
    </form>
  )
}

/** For someone watching a race: each racer's speed so far, fastest first. */
function LiveSpeeds({
  room,
  name,
  elapsed,
  seen,
}: {
  room: RoomView
  name: (r: RacerView) => string
  elapsed: number
  seen: Record<string, number>
}) {
  const { t } = useI18n()
  const rows = room.racers
    .map((r) => ({ r, speed: r.finishMs !== null && r.wpm !== null ? r.wpm : wpm(seen[r.id] ?? r.chars, elapsed) }))
    .sort((a, b) => b.speed - a.speed)
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="live-speeds-heading">
      <h2 id="live-speeds-heading" className="font-bold mb-3">
        {t('room.watchLabel')}
      </h2>
      <ul className="grid max-w-md gap-2">
        {rows.map(({ r, speed }) => (
          <li key={r.id} className="flex items-center gap-3 tabular-nums">
            <span
              aria-hidden="true"
              className="size-4 shrink-0 rounded-full border-2 border-edge"
              style={{ background: CAR_COLORS[r.car] }}
            />
            <span className="min-w-0 flex-1 truncate" title={name(r)}>
              {name(r)}
            </span>
            <span className="display text-xl text-brand-text">{t('practice.liveWpm', { wpm: speed })}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Standings({
  room,
  you,
  name,
  watching,
  onRematch,
}: {
  room: RoomView
  you: string
  name: (r: RacerView) => string
  watching: boolean
  onRematch: () => void
}) {
  const { t, locale } = useI18n()
  // Hundredths, so two racers with the same rounded speed still show who crossed the line first.
  const seconds = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, minimumFractionDigits: 2 })
  const rows = [...room.racers].sort((a, b) => (a.place ?? 99) - (b.place ?? 99))
  const voted = room.votes.includes(you)
  const total = room.racers.filter((r) => !r.bot).length
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Focus moves here from code so screen readers hear the results. Nobody can Tab to it (tabIndex -1),
  // and after typing the browser counts this as keyboard focus, so the heading drops the ring.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="standings-heading">
      <h2 id="standings-heading" ref={headingRef} tabIndex={-1} className="outline-none display text-4xl sm:text-5xl text-brand-text mb-5">
        {t('room.standings')}
      </h2>
      <div className="overflow-x-auto mb-6">
        <table className="w-full text-left tabular-nums">
          <thead className="text-xs uppercase tracking-wide text-muted">
            <tr>
              <th scope="col" className="py-2 pr-3">
                {t('results.placeLabel')}
              </th>
              <th scope="col" className="py-2 pr-3">
                {t('room.racerColumn')}
              </th>
              <th scope="col" className="py-2 pr-3">
                <abbr title={t('results.wpm')} className="no-underline sm:hidden">
                  {t('results.wpmShort')}
                </abbr>
                <span className="max-sm:hidden">{t('results.wpm')}</span>
              </th>
              <th scope="col" className="py-2 pr-3">
                {t('results.accuracy')}
              </th>
              <th scope="col" className="py-2">
                {t('results.time')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.id === you ? 'font-bold' : undefined} aria-current={r.id === you ? 'true' : undefined}>
                <td className="py-2 pr-3">{r.place ? t(`results.place${r.place as 1 | 2 | 3 | 4 | 5}`) : '–'}</td>
                <th scope="row" className="py-2 pr-3 font-[inherit]">
                  <span className="inline-flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-3 rounded-full border-2 border-edge"
                      style={{ background: CAR_COLORS[r.car] }}
                    />
                    <span className="max-w-[16ch] truncate" title={name(r)}>
                      {name(r)}
                    </span>
                    {r.id === you && <span className="font-normal text-muted">{t('room.youTag')}</span>}
                  </span>
                </th>
                <td className="py-2 pr-3 text-brand-text">{r.wpm ?? '–'}</td>
                <td className="py-2 pr-3">{r.accuracy === null ? '–' : `${r.accuracy}%`}</td>
                <td className="py-2 whitespace-nowrap">
                  {r.finishMs === null ? t('room.dnf') : t('results.seconds', { value: seconds.format(r.finishMs / 1000) })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-sm text-muted">{t('room.tieRule')}</p>
      </div>
      {watching ? (
        room.racers.length < MAX_RACERS && (
          <p className="font-semibold" role="status">
            {t('room.rematchNext')}
          </p>
        )
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          {/* Every racer can ask: the host's press starts it, or everyone's. */}
          <button type="button" className="btn btn-lg" onClick={onRematch} disabled={voted} aria-pressed={voted}>
            <Icon name={voted ? 'check' : 'refresh'} />
            {t('room.rematch')}
          </button>
          <p className="text-sm text-muted" role="status">
            {voted
              ? `${t('room.rematchVoted')} ${t('room.rematchVotes', { count: room.votes.length, total })}`
              : room.votes.length > 0
                ? t('room.rematchVotes', { count: room.votes.length, total })
                : ''}
          </p>
        </div>
      )}
    </section>
  )
}
