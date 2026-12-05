import { audioBank } from './audio-bank'

// Background music: three layers that crossfade by what the player is doing.
//   idle   - walking around town
//   battle - racists have engaged you (holds a few seconds after the last one is down)
//   radio  - on the motorcycle; runs through a light AM-radio filter
//
// Files live directly in `audio/` (not in a domain folder) and are streamed through media elements, so the 80+ MB of mp3
// are never decoded into memory. Add or remove files freely: any `idle-bg-music_*`, `battle-bg-music_*` or
// `radio-music_*` mp3 in `audio/` joins its layer's shuffled playlist.

const trackUrls = import.meta.glob('../audio/{idle-bg-music,battle-bg-music,radio-music}_*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

export type MusicLayer = 'idle' | 'battle' | 'radio'

/** Quiet on purpose: the music sits under footsteps, gunfire and the engine. Tune here. */
const LAYER_LEVEL: Record<MusicLayer, number> = { idle: 0.16, battle: 0.22, radio: 0.24 }
/** Seconds to fade a layer fully in or out. */
const FADE_IN_SECONDS: Record<MusicLayer, number> = { idle: 3, battle: 1.4, radio: 1 }
const FADE_OUT_SECONDS: Record<MusicLayer, number> = { idle: 3, battle: 1.5, radio: 0.8 }
/** Battle music keeps going this long after the pursuit ends (the game already waits out the evade timer before that). */
const BATTLE_HOLD_SECONDS = 1
/** Music level while the game is paused or on the menu. */
const PAUSED_DUCK = 0.35

export type MusicState = {
  riding: boolean
  inCombat: boolean
  /** Seconds since the player was last in combat; Infinity if never. */
  secondsSinceCombat: number
}

/** The motorcycle radio wins; otherwise battle while fighting (and shortly after); otherwise idle. */
export function chooseMusicLayer(state: MusicState, holdSeconds = BATTLE_HOLD_SECONDS): MusicLayer {
  if (state.riding) return 'radio'
  if (state.inCombat || state.secondsSinceCombat < holdSeconds) return 'battle'
  return 'idle'
}

export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

function urlsFor(layer: MusicLayer): string[] {
  const prefix = layer === 'idle' ? 'idle-bg-music_' : layer === 'battle' ? 'battle-bg-music_' : 'radio-music_'
  return Object.entries(trackUrls)
    .filter(([path]) => path.split('/').pop()!.startsWith(prefix))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, url]) => url)
}

/** Soft saturation, like a small speaker driven a little hard. */
function saturationCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024
  const curve = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount)
  }
  return curve
}

type LayerPlayer = {
  setTarget(level: number): void
  update(dt: number): void
  dispose(): void
}

function createLayerPlayer(layer: MusicLayer, ctx: AudioContext, out: AudioNode): LayerPlayer {
  const urls = shuffled(urlsFor(layer))
  const audio = new Audio()
  audio.preload = 'none'
  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.connect(out)

  // Everything on the radio layer runs through a narrow, slightly crunchy band, plus a very faint hiss.
  let tail: AudioNode = gain
  const extras: AudioNode[] = []
  let hissSource: AudioBufferSourceNode | null = null
  let hissGain: GainNode | null = null
  if (layer === 'radio') {
    const highpass = ctx.createBiquadFilter()
    highpass.type = 'highpass'
    highpass.frequency.value = 280
    highpass.Q.value = 0.7
    const lowpass = ctx.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 4600
    lowpass.Q.value = 0.9
    const presence = ctx.createBiquadFilter()
    presence.type = 'peaking'
    presence.frequency.value = 1800
    presence.gain.value = 3
    presence.Q.value = 0.9
    const crunch = ctx.createWaveShaper()
    crunch.curve = saturationCurve(2.2)
    crunch.oversample = '2x'
    highpass.connect(lowpass)
    lowpass.connect(presence)
    presence.connect(crunch)
    crunch.connect(gain)
    tail = highpass
    extras.push(highpass, lowpass, presence, crunch)

    const seconds = 2
    const noise = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    hissSource = ctx.createBufferSource()
    hissSource.buffer = noise
    hissSource.loop = true
    const hissBand = ctx.createBiquadFilter()
    hissBand.type = 'bandpass'
    hissBand.frequency.value = 2600
    hissBand.Q.value = 0.5
    hissGain = ctx.createGain()
    hissGain.gain.value = 0
    hissSource.connect(hissBand)
    hissBand.connect(hissGain)
    hissGain.connect(out)
    hissSource.start()
    extras.push(hissBand, hissGain)
  }

  const source = ctx.createMediaElementSource(audio)
  source.connect(tail)

  let index = -1
  let level = 0
  let target = 0
  let wantsPlay = false
  let retryAt = 0
  let clock = 0

  function loadNext() {
    if (!urls.length) return
    index = (index + 1) % urls.length
    audio.src = urls[index]
  }
  audio.addEventListener('ended', () => {
    loadNext()
    if (wantsPlay) void audio.play().catch(() => {})
  })

  return {
    setTarget(next) {
      if (next > 0 && target === 0) {
        // A fresh fight gets a fresh track; idle and radio pick up where they left off, like a real radio.
        if (layer === 'battle' || index < 0) loadNext()
      }
      target = next
    },
    update(dt) {
      clock += dt
      if (!urls.length) return
      if (level < target) level = Math.min(target, level + (LAYER_LEVEL[layer] / FADE_IN_SECONDS[layer]) * dt)
      else if (level > target) level = Math.max(target, level - (LAYER_LEVEL[layer] / FADE_OUT_SECONDS[layer]) * dt)
      gain.gain.value = level
      if (hissGain) hissGain.gain.value = (level / LAYER_LEVEL.radio) * 0.006

      wantsPlay = target > 0 || level > 0
      if (wantsPlay && audio.paused && clock >= retryAt) {
        // A blocked play() (no user gesture yet) is retried once a second.
        retryAt = clock + 1
        void audio.play().catch(() => {})
      } else if (!wantsPlay && !audio.paused) {
        audio.pause()
      }
    },
    dispose() {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      source.disconnect()
      gain.disconnect()
      for (const node of extras) node.disconnect()
      hissSource?.stop()
      hissSource?.disconnect()
    },
  }
}

export function createMusicDirector() {
  let players: Record<MusicLayer, LayerPlayer> | null = null
  let sinceCombat = Infinity
  let disposed = false

  function ensure(): Record<MusicLayer, LayerPlayer> | null {
    if (players || disposed) return players
    const ctx = audioBank.getContext()
    const bus = audioBank.getBusNode('ambient')
    if (!ctx || !bus) return null
    players = {
      idle: createLayerPlayer('idle', ctx, bus),
      battle: createLayerPlayer('battle', ctx, bus),
      radio: createLayerPlayer('radio', ctx, bus),
    }
    return players
  }

  return {
    /** Call from a user gesture (the game does, with the rest of its audio): creates the players and lets playback start. */
    unlock() {
      ensure()
    },

    update(dt: number, state: { riding: boolean; inCombat: boolean; active: boolean }) {
      const layers = ensure()
      if (!layers) return
      sinceCombat = state.inCombat ? 0 : sinceCombat + dt
      const scene = chooseMusicLayer({ riding: state.riding, inCombat: state.inCombat, secondsSinceCombat: sinceCombat })
      const duck = state.active ? 1 : PAUSED_DUCK
      for (const layer of ['idle', 'battle', 'radio'] as const) {
        layers[layer].setTarget(layer === scene ? LAYER_LEVEL[layer] * duck : 0)
        layers[layer].update(dt)
      }
    },

    dispose() {
      disposed = true
      if (!players) return
      for (const player of Object.values(players)) player.dispose()
      players = null
    },
  }
}
