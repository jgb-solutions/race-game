/**
 * Race's sounds, made on the fly with the Web Audio API: no audio files to download, nothing to add
 * to the Content-Security-Policy. The context is created on the first sound, which always follows a
 * click or a key press, so browsers allow it to play.
 *
 * Everything goes through one master gain and a compressor, so a fast typist's burst of ticks never
 * clips. The set: a crisp keystroke tick (a filtered noise click with a little pitch drift), a dull
 * thunk for a wrong letter, a soft gear-shift blip per word, countdown beeps with a fuller, deeper
 * "go", an engine that revs with your car's speed, and a horn and crowd cheer at the finish.
 */

const MUTED_KEY = 'race.muted'

let context: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
  return context
}

/** The bus every sound plays into: a master volume, then a compressor to the speakers. */
function out(ctx: AudioContext): AudioNode {
  if (!master) {
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -18
    compressor.ratio.value = 6
    master = ctx.createGain()
    master.gain.value = 0.9
    master.connect(compressor).connect(ctx.destination)
  }
  return master
}

/** One second of white noise, made once and reused for clicks, the cheer and the exhaust. */
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noise
}

/** Creates or wakes the audio inside a click or key press (iOS Safari only allows it there). */
export function unlockAudio() {
  audio()
}

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1'
  } catch {
    return false
  }
}

export function setMuted(muted: boolean) {
  try {
    if (muted) localStorage.setItem(MUTED_KEY, '1')
    else localStorage.removeItem(MUTED_KEY)
  } catch {
    // Private mode or storage off: the choice lasts for this page only.
  }
  if (muted) engine.stop()
}

type Note = {
  frequency: number
  /** Where the pitch slides to by the end, if it slides. */
  to?: number
  seconds: number
  type: OscillatorType
  volume: number
  delay?: number
  /** A low-pass filter's cutoff, to round off a harsh wave. */
  cutoff?: number
}

/** One note with a fast attack and an exponential fade. */
function tone({ frequency, to, seconds, type, volume, delay = 0, cutoff }: Note) {
  const ctx = audio()
  if (!ctx) return
  const start = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(frequency, start)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + seconds)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
  let chain: AudioNode = osc
  if (cutoff) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = cutoff
    chain = chain.connect(filter)
  }
  chain.connect(gain).connect(out(ctx))
  osc.start(start)
  osc.stop(start + seconds + 0.03)
}

/** A burst of band-passed noise: a click when short, a crowd when long and wobbling. */
function hiss({
  center,
  q,
  seconds,
  volume,
  delay = 0,
  wobble = 0,
}: {
  center: number
  q: number
  seconds: number
  volume: number
  delay?: number
  wobble?: number
}) {
  const ctx = audio()
  if (!ctx) return
  const start = ctx.currentTime + delay
  const source = ctx.createBufferSource()
  source.buffer = noiseBuffer(ctx)
  source.loop = seconds > 0.9
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = center
  filter.Q.value = q
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.004 + wobble * 0.15, seconds / 3))
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
  if (wobble) {
    // A slow tremble in the volume: many voices rising and falling.
    const lfo = ctx.createOscillator()
    const depth = ctx.createGain()
    lfo.frequency.value = 7
    depth.gain.value = volume * wobble
    lfo.connect(depth).connect(gain.gain)
    lfo.start(start)
    lfo.stop(start + seconds)
  }
  source.connect(filter).connect(gain).connect(out(ctx))
  source.start(start, Math.random() * 0.5)
  source.stop(start + seconds + 0.03)
}

/** Small random drift, so a run of the same sound never sounds like a machine. */
const drift = (value: number, spread: number) => value * (1 + (Math.random() * 2 - 1) * spread)

export const sounds = {
  /** A crisp keystroke tick: a short noise click with a faint pitched body, never twice the same. */
  key() {
    hiss({ center: drift(3800, 0.12), q: 1.4, seconds: 0.028, volume: 0.22 })
    tone({ frequency: drift(1750, 0.08), seconds: 0.022, type: 'triangle', volume: 0.04 })
  },
  /** A wrong letter: a dull, falling thunk you notice without being told off. */
  miss() {
    tone({ frequency: 190, to: 85, seconds: 0.16, type: 'square', volume: 0.09, cutoff: 900 })
    hiss({ center: 300, q: 0.8, seconds: 0.08, volume: 0.12 })
  },
  /** A word done: a soft two-step blip, like a gear going in. */
  word() {
    tone({ frequency: 620, seconds: 0.05, type: 'triangle', volume: 0.05 })
    tone({ frequency: 930, seconds: 0.07, type: 'triangle', volume: 0.05, delay: 0.035 })
  },
  /** A red light: a short beep. */
  light() {
    tone({ frequency: 440, seconds: 0.2, type: 'square', volume: 0.07, cutoff: 2400 })
  },
  /** Green: a fuller, deeper and longer blast than the reds. */
  go() {
    tone({ frequency: 660, seconds: 0.55, type: 'square', volume: 0.08, cutoff: 3000 })
    tone({ frequency: 330, seconds: 0.6, type: 'sawtooth', volume: 0.07, cutoff: 1400 })
    tone({ frequency: 165, seconds: 0.6, type: 'sine', volume: 0.12 })
  },
  /** The finish: a two-tone horn, a crowd's cheer and a bright arpeggio over it. */
  finish() {
    const horn = [
      [311, 0],
      [392, 0],
      [311, 0.32],
      [392, 0.32],
    ] as const
    for (const [frequency, delay] of horn) {
      tone({ frequency, seconds: 0.26, type: 'sawtooth', volume: 0.06, delay, cutoff: 1800 })
    }
    hiss({ center: 1300, q: 0.6, seconds: 1.6, volume: 0.09, delay: 0.1, wobble: 0.6 })
    ;[523, 659, 784, 1047].forEach((frequency, i) =>
      tone({ frequency, seconds: 0.25, type: 'triangle', volume: 0.07, delay: 0.62 + i * 0.08 }),
    )
  },
}

/** The engine: a low growl whose pitch and brightness follow your car's speed. */
type Running = { saw: OscillatorNode; sub: OscillatorNode; filter: BiquadFilterNode; gain: GainNode }
let running: Running | null = null

export const engine = {
  /** Idles the engine (on "go"). */
  start() {
    const ctx = audio()
    if (!ctx || running) return
    const saw = ctx.createOscillator()
    const sub = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()
    saw.type = 'sawtooth'
    sub.type = 'square'
    saw.frequency.value = 55
    sub.frequency.value = 27.5
    filter.type = 'lowpass'
    filter.frequency.value = 380
    filter.Q.value = 4
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.035, ctx.currentTime + 0.3)
    saw.connect(filter)
    sub.connect(filter)
    filter.connect(gain).connect(out(ctx))
    saw.start()
    sub.start()
    running = { saw, sub, filter, gain }
  },
  /** Revs to a speed from 0 (idle) to 1 (flat out); called each frame, so changes glide. */
  set(speed: number) {
    if (!running || !context) return
    const now = context.currentTime
    const s = Math.min(1, Math.max(0, speed))
    running.saw.frequency.setTargetAtTime(55 + s * 125, now, 0.08)
    running.sub.frequency.setTargetAtTime(27.5 + s * 62, now, 0.08)
    running.filter.frequency.setTargetAtTime(380 + s * 1700, now, 0.08)
    running.gain.gain.setTargetAtTime(0.035 + s * 0.035, now, 0.1)
  },
  /** Winds the engine down and switches it off. */
  stop() {
    if (!running || !context) return
    const { saw, sub, gain } = running
    const now = context.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0.0001, now, 0.12)
    saw.stop(now + 0.6)
    sub.stop(now + 0.6)
    running = null
  },
}
