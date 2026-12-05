import {
  AUDIO_MANIFEST,
  REVERB_PRESETS,
  type AudioBus,
  type AudioCueId,
  type CueConfig,
  type DistanceFalloffConfig,
  type ReverbPresetConfig,
  type ReverbPresetId,
  type ReverbSendConfig,
  type SpatialConfig,
  type Vec3Like,
} from './audio-manifest'

// Only scan organized domain folders so any scratch/raw recordings outside them are never bundled.
const rawAudioModules = import.meta.glob('../audio/{creatures,player,racist,reverb,vehicles,weapons}/**/*.{mp3,wav,ogg,flac}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

export type ResolvedClip = {
  /** Normalized path relative to `audio/` (e.g. `'weapons/reload/reload-0.mp3'`). */
  key: string
  /** Basename of the clip (e.g. `'reload-0.mp3'`). */
  filename: string
  /** Vite-resolved asset URL. */
  url: string
  /** Per-clip gain trim from `CueConfig.clipGain`. */
  clipGain: number
}

export type PlayCueOptions = {
  /** Override base cue volume (0..1). */
  volume?: number
  /** Multiplier applied on top of base/distance volume. */
  volumeScale?: number
  /** Explicit playbackRate (overrides `pitchRange`). */
  playbackRate?: number
  /** Override `pitchRange` from manifest for this trigger. */
  pitchRange?: readonly [number, number]
  /** Delay before starting playback in seconds. */
  delaySeconds?: number
  /** World-space 3D position for true HRTF spatial audio + air absorption. */
  position?: Vec3Like
  /** Override spatial config for this trigger. */
  spatial?: SpatialConfig
  /** Override reverb send config for this trigger. */
  reverb?: ReverbSendConfig
  /** Scalar distance fallback when `position` is not supplied. */
  distance?: number
  /** Prevent picking this clip index (e.g., per-entity anti-repeat). */
  excludeIndex?: number
}

export type PlayCueResult = {
  /** True if a decoded sample actually started playing. */
  played: boolean
  /** Chosen clip index in the resolved pool, or -1 if the cue has no clips. */
  clipIndex: number
}

export type ActiveVoiceHandle = {
  /** Smoothly fades out and stops this voice (while any shared reverb tail rings out naturally). */
  stop(fadeSeconds?: number): void
}

export type SpatialEmitter = {
  /** Connect source nodes into `input` to spatialize them at this emitter's live 3D position. */
  readonly input: GainNode
  /** Smoothly updates the emitter's 3D world position, edge attenuation, air absorption, and reverb send. */
  setPosition(position: Vec3Like, immediate?: boolean): void
  /** Sets the emitter's base gain (multiplied by smooth maxDistance fade). */
  setGain(gain: number, rampSeconds?: number): void
  /** Current distance from the listener in meters. */
  getDistance(): number
  /** Disconnects all internal Web Audio nodes. */
  dispose(): void
}

const AUDIO_PREFIX = '../audio/'

function normalizeRelativeKey(globPath: string): string {
  const normalized = globPath.replace(/\\/g, '/')
  return normalized.startsWith(AUDIO_PREFIX) ? normalized.slice(AUDIO_PREFIX.length) : normalized
}

function folderOf(relativeKey: string): string {
  const slash = relativeKey.lastIndexOf('/')
  return slash >= 0 ? relativeKey.slice(0, slash) : ''
}

function filenameOf(relativeKey: string): string {
  const slash = relativeKey.lastIndexOf('/')
  return slash >= 0 ? relativeKey.slice(slash + 1) : relativeKey
}

// Build lookup tables from the Vite glob output once at module load.
const filesByKey = new Map<string, string>()
const keysByFolder = new Map<string, string[]>()

for (const [globPath, url] of Object.entries(rawAudioModules)) {
  const key = normalizeRelativeKey(globPath)
  filesByKey.set(key, url)
  const dir = folderOf(key)
  let bucket = keysByFolder.get(dir)
  if (!bucket) {
    bucket = []
    keysByFolder.set(dir, bucket)
  }
  bucket.push(key)
}

for (const keys of keysByFolder.values()) {
  keys.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
}

function resolveDirectClips(config: CueConfig): ResolvedClip[] {
  const seen = new Set<string>()
  const clips: ResolvedClip[] = []

  const addKey = (rawKey: string) => {
    const key = rawKey.replace(/\\/g, '/').replace(/^\/+/, '')
    if (seen.has(key)) return
    const url = filesByKey.get(key)
    if (!url) {
      if (import.meta.env.DEV) {
        console.warn(`[audio] Manifest references missing audio file: audio/${key}`)
      }
      return
    }
    seen.add(key)
    const filename = filenameOf(key)
    clips.push({
      key,
      filename,
      url,
      clipGain: config.clipGain?.[filename] ?? 1,
    })
  }

  if (config.files) {
    for (const file of config.files) addKey(file)
  }

  if (config.folder) {
    const folders = typeof config.folder === 'string' ? [config.folder] : config.folder
    for (const folder of folders) {
      const normalized = folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
      const keys = keysByFolder.get(normalized)
      if (!keys) continue
      for (const key of keys) addKey(key)
    }
  }

  return clips
}

const directPools = new Map<AudioCueId, ResolvedClip[]>()
for (const [cueId, config] of Object.entries(AUDIO_MANIFEST) as [AudioCueId, CueConfig][]) {
  directPools.set(cueId, resolveDirectClips(config))
}

// Resolve optional custom Impulse Response URLs for each reverb preset folder.
const reverbIrUrlByPreset = new Map<ReverbPresetId, string>()
for (const [presetId, preset] of Object.entries(REVERB_PRESETS) as [ReverbPresetId, ReverbPresetConfig][]) {
  const normalized = preset.folder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '')
  const keys = keysByFolder.get(normalized)
  if (keys && keys.length > 0) {
    const url = filesByKey.get(keys[0])
    if (url) reverbIrUrlByPreset.set(presetId, url)
  }
}

function resolveCuePool(cueId: AudioCueId): { cueId: AudioCueId; config: CueConfig; clips: ResolvedClip[] } {
  const visited = new Set<AudioCueId>()
  let current: AudioCueId | undefined = cueId
  while (current && !visited.has(current)) {
    visited.add(current)
    const config: CueConfig = AUDIO_MANIFEST[current]
    const clips = directPools.get(current) ?? []
    if (clips.length > 0 || !config.fallbackCue) {
      return { cueId: current, config, clips }
    }
    current = config.fallbackCue
  }
  return { cueId, config: AUDIO_MANIFEST[cueId], clips: [] }
}

function evaluateDistanceGain(distance: number, curve: DistanceFalloffConfig): number {
  if (distance <= curve.minDistance) return curve.maxGain
  if (distance >= curve.maxDistance) return curve.minGain
  const span = Math.max(0.001, curve.maxDistance - curve.minDistance)
  const t = (distance - curve.minDistance) / span
  const power = curve.curve ?? 1
  return (curve.maxGain - curve.minGain) * Math.pow(1 - t, power) + curve.minGain
}

/** Smooth fade from 1 to 0 over the final 28% of `maxDistance` so inverse rolloff reaches true silence. */
function computeEdgeFade(distance: number, maxDistance: number): number {
  if (distance >= maxDistance) return 0
  const fadeStart = maxDistance * 0.72
  if (distance <= fadeStart) return 1
  const t = (distance - fadeStart) / Math.max(0.001, maxDistance - fadeStart)
  const smooth = t * t * (3 - 2 * t)
  return Math.max(0, 1 - smooth)
}

/** Logarithmic low-pass cutoff for natural high-frequency air absorption over distance. */
function computeAirCutoffHz(distance: number, spatial: SpatialConfig): number {
  const air = spatial.airAbsorption
  if (!air) return 20000
  const nearHz = air.nearHz ?? 18000
  if (distance <= air.nearDistance) return nearHz
  if (distance >= air.farDistance) return air.farHz
  const t = (distance - air.nearDistance) / Math.max(0.001, air.farDistance - air.nearDistance)
  return nearHz * Math.pow(air.farHz / nearHz, t)
}

function computeReverbSendGain(reverb: ReverbSendConfig, distance: number, spatial?: SpatialConfig): number {
  const boost = reverb.distanceWetBoost ?? 0
  if (boost <= 0 || !spatial) return reverb.wet
  const farRef = Math.max(spatial.refDistance + 1, spatial.maxDistance * 0.75)
  const t = Math.max(0, Math.min(1, (distance - spatial.refDistance) / (farRef - spatial.refDistance)))
  return reverb.wet + boost * t
}

/** Synthesizes a smooth, dark stereo impulse response so convolution reverb works even before custom IRs are added. */
function buildFallbackImpulseResponse(
  ctx: AudioContext,
  durationSeconds: number,
  decay: number,
  damping: number,
): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const length = Math.max(1, Math.floor(sampleRate * durationSeconds))
  const preDelayFrames = Math.floor(sampleRate * 0.012)
  const buffer = ctx.createBuffer(2, length, sampleRate)
  const dampAlpha = Math.max(0.05, Math.min(0.95, 1 - damping * 0.75))

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < length; i++) {
      if (i < preDelayFrames) {
        data[i] = 0
        continue
      }
      const t = (i - preDelayFrames) / Math.max(1, length - preDelayFrames)
      const env = Math.pow(1 - t, decay)
      const fadeIn = Math.min(1, (i - preDelayFrames) / (sampleRate * 0.018))
      const white = Math.random() * 2 - 1
      // Progressive one-pole lowpass so the tail naturally darkens over time.
      const alpha = dampAlpha * (1 - t * 0.65)
      lp += alpha * (white - lp)
      data[i] = lp * env * fadeIn
    }
  }
  return buffer
}

function setPannerPosition(panner: PannerNode, position: Vec3Like, now: number, immediate: boolean) {
  if ('positionX' in panner && panner.positionX) {
    if (immediate) {
      panner.positionX.setValueAtTime(position.x, now)
      panner.positionY.setValueAtTime(position.y, now)
      panner.positionZ.setValueAtTime(position.z, now)
    } else {
      panner.positionX.setTargetAtTime(position.x, now, 0.025)
      panner.positionY.setTargetAtTime(position.y, now, 0.025)
      panner.positionZ.setTargetAtTime(position.z, now, 0.025)
    }
  } else {
    panner.setPosition(position.x, position.y, position.z)
  }
}

function createConfiguredPanner(ctx: AudioContext, spatial: SpatialConfig, position: Vec3Like): PannerNode {
  const panner = ctx.createPanner()
  panner.panningModel = 'HRTF'
  panner.distanceModel = spatial.distanceModel ?? 'inverse'
  panner.refDistance = spatial.refDistance
  panner.maxDistance = spatial.maxDistance
  panner.rolloffFactor = spatial.rolloffFactor
  panner.coneInnerAngle = 360
  panner.coneOuterAngle = 360
  panner.coneOuterGain = 0
  setPannerPosition(panner, position, ctx.currentTime, true)
  return panner
}

function pickClipIndex(length: number, excludeIndex?: number): number {
  if (length <= 0) return -1
  if (length === 1) return 0
  let idx = Math.floor(Math.random() * length)
  if (excludeIndex !== undefined && idx === excludeIndex) {
    idx = (idx + 1 + Math.floor(Math.random() * (length - 1))) % length
  }
  return idx
}

const ALL_BUSES: readonly AudioBus[] = ['sfx', 'voice', 'vehicle', 'player', 'ambient']

export function createAudioBank() {
  let ctx: AudioContext | null = null
  let masterGain: GainNode | null = null
  const busGains = new Map<AudioBus, GainNode>()
  const reverbNodes = new Map<ReverbPresetId, { input: GainNode; convolver: ConvolverNode; customLoaded: boolean }>()
  const busVolumes: Record<AudioBus, number> = {
    sfx: 1,
    voice: 1,
    vehicle: 1,
    player: 1,
    ambient: 1,
  }
  let masterVolume = 1

  // Live listener pose in world space (synced every frame from the active camera).
  const listenerPos: Vec3Like = { x: 0, y: 0, z: 0 }
  const listenerFwd: Vec3Like = { x: 0, y: 0, z: -1 }
  const listenerUp: Vec3Like = { x: 0, y: 1, z: 0 }
  let listenerInitialized = false

  const rawByUrl = new Map<string, ArrayBuffer>()
  const rawPromises = new Map<string, Promise<ArrayBuffer | null>>()
  const decodedByUrl = new Map<string, AudioBuffer>()
  const decodePromises = new Map<string, Promise<AudioBuffer | null>>()
  const lastIndexByCue = new Map<AudioCueId, number>()
  let bulkDecoded = false

  // Unique URLs referenced by the manifest + only reverb IRs actively assigned to a cue (unused A/B presets stay lazy).
  const referencedUrls = new Set<string>()
  const activeReverbPresets = new Set<ReverbPresetId>()
  for (const [cueId, clips] of directPools.entries()) {
    for (const clip of clips) referencedUrls.add(clip.url)
    const reverbPreset = AUDIO_MANIFEST[cueId].reverb?.preset
    if (reverbPreset) activeReverbPresets.add(reverbPreset)
  }
  for (const presetId of activeReverbPresets) {
    const irUrl = reverbIrUrlByPreset.get(presetId)
    if (irUrl) referencedUrls.add(irUrl)
  }

  function applyListenerPose(c: AudioContext, immediate: boolean) {
    const listener = c.listener
    const now = c.currentTime
    if ('positionX' in listener && listener.positionX) {
      if (immediate) {
        listener.positionX.setValueAtTime(listenerPos.x, now)
        listener.positionY.setValueAtTime(listenerPos.y, now)
        listener.positionZ.setValueAtTime(listenerPos.z, now)
        listener.forwardX.setValueAtTime(listenerFwd.x, now)
        listener.forwardY.setValueAtTime(listenerFwd.y, now)
        listener.forwardZ.setValueAtTime(listenerFwd.z, now)
        listener.upX.setValueAtTime(listenerUp.x, now)
        listener.upY.setValueAtTime(listenerUp.y, now)
        listener.upZ.setValueAtTime(listenerUp.z, now)
      } else {
        const tau = 0.012
        listener.positionX.setTargetAtTime(listenerPos.x, now, tau)
        listener.positionY.setTargetAtTime(listenerPos.y, now, tau)
        listener.positionZ.setTargetAtTime(listenerPos.z, now, tau)
        listener.forwardX.setTargetAtTime(listenerFwd.x, now, tau)
        listener.forwardY.setTargetAtTime(listenerFwd.y, now, tau)
        listener.forwardZ.setTargetAtTime(listenerFwd.z, now, tau)
        listener.upX.setTargetAtTime(listenerUp.x, now, tau)
        listener.upY.setTargetAtTime(listenerUp.y, now, tau)
        listener.upZ.setTargetAtTime(listenerUp.z, now, tau)
      }
    } else {
      listener.setPosition(listenerPos.x, listenerPos.y, listenerPos.z)
      listener.setOrientation(
        listenerFwd.x, listenerFwd.y, listenerFwd.z,
        listenerUp.x, listenerUp.y, listenerUp.z,
      )
    }
  }

  function ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!ctx) {
      const AudioCtor = window.AudioContext
        || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return null
      try {
        ctx = new AudioCtor()
        masterGain = ctx.createGain()
        masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime)
        masterGain.connect(ctx.destination)
        for (const bus of ALL_BUSES) {
          const gain = ctx.createGain()
          gain.gain.setValueAtTime(busVolumes[bus], ctx.currentTime)
          gain.connect(masterGain)
          busGains.set(bus, gain)
        }
        if (listenerInitialized) {
          applyListenerPose(ctx, true)
        }
      } catch {
        ctx = null
        masterGain = null
        busGains.clear()
        reverbNodes.clear()
        return null
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {})
    }
    return ctx
  }

  /** Lazily constructs a shared ConvolverNode reverb bus, upgrading to a custom IR file if present in `audio/reverb/<preset>/`. */
  function ensureReverbInput(presetId: ReverbPresetId): GainNode | null {
    const c = ensureContext()
    if (!c || !masterGain) return null
    const existing = reverbNodes.get(presetId)
    if (existing) return existing.input

    const cfg = REVERB_PRESETS[presetId]
    const input = c.createGain()
    const convolver = c.createConvolver()
    convolver.normalize = true
    convolver.buffer = buildFallbackImpulseResponse(
      c,
      cfg.fallback.durationSeconds,
      cfg.fallback.decay,
      cfg.fallback.damping,
    )

    const returnGain = c.createGain()
    returnGain.gain.setValueAtTime(cfg.returnGain, c.currentTime)

    input.connect(convolver)
    if (cfg.tailLowpassHz) {
      const filter = c.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(cfg.tailLowpassHz, c.currentTime)
      filter.Q.value = 0.5
      convolver.connect(filter)
      filter.connect(returnGain)
    } else {
      convolver.connect(returnGain)
    }
    returnGain.connect(masterGain)

    const entry = { input, convolver, customLoaded: false }
    reverbNodes.set(presetId, entry)

    const customUrl = reverbIrUrlByPreset.get(presetId)
    if (customUrl) {
      void decodeUrl(customUrl).then((irBuffer) => {
        if (irBuffer && !entry.customLoaded) {
          entry.convolver.buffer = irBuffer
          entry.customLoaded = true
        }
      })
    }

    return input
  }

  function distanceToListener(position: Vec3Like): number {
    return Math.hypot(
      position.x - listenerPos.x,
      position.y - listenerPos.y,
      position.z - listenerPos.z,
    )
  }

  function fetchRawUrl(url: string): Promise<ArrayBuffer | null> {
    if (typeof window === 'undefined') return Promise.resolve(null)
    const cached = rawByUrl.get(url)
    if (cached) return Promise.resolve(cached)
    let pending = rawPromises.get(url)
    if (!pending) {
      pending = fetch(url)
        .then(async (res) => {
          if (!res.ok) return null
          const buf = await res.arrayBuffer()
          rawByUrl.set(url, buf)
          return buf
        })
        .catch(() => {
          rawPromises.delete(url)
          return null
        })
      rawPromises.set(url, pending)
    }
    return pending
  }

  function decodeUrl(url: string): Promise<AudioBuffer | null> {
    const cached = decodedByUrl.get(url)
    if (cached) return Promise.resolve(cached)
    const c = ensureContext()
    if (!c) return Promise.resolve(null)
    let pending = decodePromises.get(url)
    if (!pending) {
      pending = fetchRawUrl(url)
        .then(async (raw) => {
          if (!raw || !ctx) return null
          // Copy before decodeAudioData because it detaches the passed ArrayBuffer.
          const decoded = await ctx.decodeAudioData(raw.slice(0))
          decodedByUrl.set(url, decoded)
          return decoded
        })
        .catch(() => {
          decodePromises.delete(url)
          return null
        })
      decodePromises.set(url, pending)
    }
    return pending
  }

  function preloadAllRaw() {
    if (typeof window === 'undefined') return
    for (const url of referencedUrls) {
      void fetchRawUrl(url)
    }
  }

  function decodeAllReferenced() {
    const c = ensureContext()
    if (!c || bulkDecoded) return
    bulkDecoded = true
    for (const url of referencedUrls) {
      void decodeUrl(url)
    }
    // Pre-initialize active reverb presets so their ConvolverNodes are ready immediately.
    for (const presetId of activeReverbPresets) {
      ensureReverbInput(presetId)
    }
  }

  // Begin fetching audio bytes immediately so they are ready on first user gesture.
  preloadAllRaw()

  return {
    /** Resumes the shared AudioContext and kicks off decoding for all manifest clips & reverb IRs. */
    unlock() {
      decodeAllReferenced()
    },

    /** Syncs the 3D AudioListener pose to the active game camera every frame. */
    updateListener(position: Vec3Like, forward: Vec3Like, up: Vec3Like = { x: 0, y: 1, z: 0 }) {
      const first = !listenerInitialized
      listenerPos.x = position.x
      listenerPos.y = position.y
      listenerPos.z = position.z
      listenerFwd.x = forward.x
      listenerFwd.y = forward.y
      listenerFwd.z = forward.z
      listenerUp.x = up.x
      listenerUp.y = up.y
      listenerUp.z = up.z
      listenerInitialized = true
      if (ctx) {
        applyListenerPose(ctx, first)
      }
    },

    /** Returns the shared AudioContext (creating/resuming it if available). */
    getContext(): AudioContext | null {
      return ensureContext()
    },

    /** Returns the GainNode for the requested routing bus. */
    getBusNode(bus: AudioBus): GainNode | null {
      ensureContext()
      return busGains.get(bus) ?? masterGain
    },

    setMasterVolume(volume: number) {
      masterVolume = Math.max(0, Math.min(2, volume))
      if (ctx && masterGain) {
        masterGain.gain.setTargetAtTime(masterVolume, ctx.currentTime, 0.02)
      }
    },

    setBusVolume(bus: AudioBus, volume: number) {
      const clamped = Math.max(0, Math.min(2, volume))
      busVolumes[bus] = clamped
      const node = busGains.get(bus)
      if (ctx && node) {
        node.gain.setTargetAtTime(clamped, ctx.currentTime, 0.02)
      }
    },

    /** Returns all resolved clips for a cue (following `fallbackCue` if empty). */
    getClips(cueId: AudioCueId): readonly ResolvedClip[] {
      return resolveCuePool(cueId).clips
    },

    /** True if the cue (or its fallbackCue) has at least one audio file on disk. */
    hasClips(cueId: AudioCueId): boolean {
      return resolveCuePool(cueId).clips.length > 0
    },

    /** Decodes and returns a specific AudioBuffer for custom DSP consumers (e.g. engine loops). */
    async getDecodedBuffer(cueId: AudioCueId, clipIndex = 0): Promise<AudioBuffer | null> {
      const { clips } = resolveCuePool(cueId)
      const clip = clips[clipIndex]
      if (!clip) return null
      return decodeUrl(clip.url)
    },

    /**
     * Creates a persistent 3D HRTF spatial emitter (with distance-based air absorption, smooth
     * maxDistance silence cutoff, and optional convolution reverb send) for moving or continuous
     * sound sources such as Santa's sleigh, the approaching motorcycle, or lurking creatures.
     */
    createSpatialEmitter(
      bus: AudioBus,
      spatial: SpatialConfig,
      initialPosition?: Vec3Like,
      reverb?: ReverbSendConfig,
    ): SpatialEmitter | null {
      const c = ensureContext()
      if (!c) return null
      const targetBus = busGains.get(bus) ?? masterGain ?? c.destination
      const pos: Vec3Like = initialPosition ? { ...initialPosition } : { ...listenerPos }

      const input = c.createGain()
      const edgeGain = c.createGain()
      const panner = createConfiguredPanner(c, spatial, pos)
      const airFilter = spatial.airAbsorption ? c.createBiquadFilter() : null
      if (airFilter) {
        airFilter.type = 'lowpass'
        airFilter.Q.value = 0.55
        input.connect(edgeGain)
        edgeGain.connect(airFilter)
        airFilter.connect(panner)
      } else {
        input.connect(edgeGain)
        edgeGain.connect(panner)
      }
      panner.connect(targetBus)

      let reverbSendGain: GainNode | null = null
      if (reverb) {
        const reverbInput = ensureReverbInput(reverb.preset)
        if (reverbInput) {
          reverbSendGain = c.createGain()
          panner.connect(reverbSendGain)
          reverbSendGain.connect(reverbInput)
        }
      }

      let baseGain = 1
      let lastDist = distanceToListener(pos)
      const syncDistance = (immediate: boolean) => {
        const now = c.currentTime
        lastDist = distanceToListener(pos)
        const edge = computeEdgeFade(lastDist, spatial.maxDistance)
        if (immediate) {
          edgeGain.gain.setValueAtTime(edge, now)
        } else {
          edgeGain.gain.setTargetAtTime(edge, now, 0.03)
        }
        if (airFilter) {
          const hz = computeAirCutoffHz(lastDist, spatial)
          if (immediate) {
            airFilter.frequency.setValueAtTime(hz, now)
          } else {
            airFilter.frequency.setTargetAtTime(hz, now, 0.04)
          }
        }
        if (reverbSendGain && reverb) {
          const wet = computeReverbSendGain(reverb, lastDist, spatial)
          if (immediate) {
            reverbSendGain.gain.setValueAtTime(wet, now)
          } else {
            reverbSendGain.gain.setTargetAtTime(wet, now, 0.05)
          }
        }
      }
      syncDistance(true)

      let disposed = false
      return {
        input,
        setPosition(nextPos: Vec3Like, immediate = false) {
          if (disposed) return
          pos.x = nextPos.x
          pos.y = nextPos.y
          pos.z = nextPos.z
          setPannerPosition(panner, pos, c.currentTime, immediate)
          syncDistance(immediate)
        },
        setGain(gain: number, rampSeconds = 0.04) {
          if (disposed) return
          baseGain = Math.max(0, Math.min(2, gain))
          const now = c.currentTime
          if (rampSeconds <= 0.001) {
            input.gain.setValueAtTime(baseGain, now)
          } else {
            input.gain.setTargetAtTime(baseGain, now, rampSeconds)
          }
        },
        getDistance() {
          return lastDist
        },
        dispose() {
          if (disposed) return
          disposed = true
          try {
            input.disconnect()
            edgeGain.disconnect()
            airFilter?.disconnect()
            panner.disconnect()
            reverbSendGain?.disconnect()
          } catch {
            // Ignore disconnect failures.
          }
        },
      }
    },

    /**
     * Plays a random variation from `cueId` directly through an existing moving `SpatialEmitter`
     * and returns a handle to smoothly fade out the dry voice (while any reverb tail keeps ringing).
     */
    playOnEmitter(
      emitter: SpatialEmitter,
      cueId: AudioCueId,
      options?: Pick<PlayCueOptions, 'volume' | 'volumeScale' | 'playbackRate' | 'pitchRange' | 'delaySeconds' | 'excludeIndex'>,
    ): ActiveVoiceHandle | null {
      const { cueId: resolvedCueId, config, clips } = resolveCuePool(cueId)
      if (clips.length === 0) return null

      const c = ensureContext()
      if (!c) return null
      decodeAllReferenced()

      const useAntiRepeat = config.antiRepeat !== false
      const exclude = options?.excludeIndex !== undefined
        ? options.excludeIndex
        : (useAntiRepeat ? lastIndexByCue.get(resolvedCueId) : undefined)
      const chosenIdx = pickClipIndex(clips.length, exclude)
      if (chosenIdx < 0) return null
      lastIndexByCue.set(resolvedCueId, chosenIdx)

      const clip = clips[chosenIdx]
      const buf = decodedByUrl.get(clip.url)
      if (!buf) return null

      const baseCueConfig = AUDIO_MANIFEST[cueId]
      const baseVolume = options?.volume !== undefined ? options.volume : baseCueConfig.volume
      const finalVolume = Math.max(0.001, Math.min(1, baseVolume * (options?.volumeScale ?? 1) * clip.clipGain))

      let rate = options?.playbackRate
      if (rate === undefined) {
        const range = options?.pitchRange ?? baseCueConfig.pitchRange ?? config.pitchRange
        rate = range ? range[0] + Math.random() * (range[1] - range[0]) : 1
      }

      const startAt = c.currentTime + Math.max(0, options?.delaySeconds ?? 0)
      const src = c.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = Math.max(0.25, Math.min(4, rate))

      const voiceGain = c.createGain()
      voiceGain.gain.setValueAtTime(0.001, startAt)
      voiceGain.gain.linearRampToValueAtTime(finalVolume, startAt + 0.035)
      src.connect(voiceGain)
      voiceGain.connect(emitter.input)
      src.start(startAt)

      let stopped = false
      const cleanup = () => {
        try {
          src.disconnect()
          voiceGain.disconnect()
        } catch {
          // Ignore cleanup errors.
        }
      }
      src.onended = () => {
        stopped = true
        cleanup()
      }

      return {
        stop(fadeSeconds = 0.35) {
          if (stopped) return
          stopped = true
          const now = c.currentTime
          const fade = Math.max(0.02, fadeSeconds)
          voiceGain.gain.cancelScheduledValues(now)
          voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), now)
          voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + fade)
          try {
            src.stop(now + fade + 0.03)
          } catch {
            cleanup()
          }
        },
      }
    },

    /**
     * Creates a lightweight one-shot 3D HRTF output node at a fixed world position (ideal for
     * synthesized world SFX like enemy gunshots, explosions, and grenade bounces).
     * Returns `null` if the position is beyond `spatial.maxDistance`.
     */
    createOneShotSpatialOutput(
      bus: AudioBus,
      spatial: SpatialConfig,
      position: Vec3Like,
      lifetimeSeconds = 2.0,
      reverb?: ReverbSendConfig,
    ): AudioNode | null {
      const c = ensureContext()
      if (!c) return null
      const dist = distanceToListener(position)
      const edge = computeEdgeFade(dist, spatial.maxDistance)
      if (edge <= 0.001) return null

      const targetBus = busGains.get(bus) ?? masterGain ?? c.destination
      const entryGain = c.createGain()
      entryGain.gain.setValueAtTime(edge, c.currentTime)
      const panner = createConfiguredPanner(c, spatial, position)
      const airFilter = spatial.airAbsorption ? c.createBiquadFilter() : null
      if (airFilter) {
        airFilter.type = 'lowpass'
        airFilter.Q.value = 0.55
        airFilter.frequency.setValueAtTime(computeAirCutoffHz(dist, spatial), c.currentTime)
        entryGain.connect(airFilter)
        airFilter.connect(panner)
      } else {
        entryGain.connect(panner)
      }
      panner.connect(targetBus)

      let reverbSend: GainNode | null = null
      if (reverb) {
        const reverbInput = ensureReverbInput(reverb.preset)
        if (reverbInput) {
          reverbSend = c.createGain()
          reverbSend.gain.setValueAtTime(computeReverbSendGain(reverb, dist, spatial), c.currentTime)
          panner.connect(reverbSend)
          reverbSend.connect(reverbInput)
        }
      }

      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          try {
            entryGain.disconnect()
            airFilter?.disconnect()
            panner.disconnect()
            reverbSend?.disconnect()
          } catch {
            // Ignore cleanup errors.
          }
        }, Math.ceil((lifetimeSeconds + 0.15) * 1000))
      }

      return entryGain
    },

    /**
     * Plays a cue according to its manifest configuration, with optional per-call overrides.
     * Supports 3D HRTF spatialization, distance air absorption, and shared convolution reverb sends.
     */
    play(cueId: AudioCueId, options?: PlayCueOptions): PlayCueResult {
      const { cueId: resolvedCueId, config, clips } = resolveCuePool(cueId)
      if (clips.length === 0) return { played: false, clipIndex: -1 }

      const c = ensureContext()
      if (!c) return { played: false, clipIndex: -1 }
      decodeAllReferenced()

      const baseCueConfig = AUDIO_MANIFEST[cueId]
      const spatial = options?.spatial ?? baseCueConfig.spatial ?? config.spatial
      const reverb = options?.reverb ?? baseCueConfig.reverb ?? config.reverb
      const position = options?.position

      // Skip spawning nodes for 3D spatial sounds completely beyond audible range.
      let spatialDist = 0
      let spatialEdge = 1
      if (spatial && position) {
        spatialDist = distanceToListener(position)
        spatialEdge = computeEdgeFade(spatialDist, spatial.maxDistance)
        if (spatialEdge <= 0.001) return { played: false, clipIndex: -1 }
      }

      const useAntiRepeat = config.antiRepeat !== false
      const exclude = options?.excludeIndex !== undefined
        ? options.excludeIndex
        : (useAntiRepeat ? lastIndexByCue.get(resolvedCueId) : undefined)
      const chosenIdx = pickClipIndex(clips.length, exclude)
      if (chosenIdx < 0) return { played: false, clipIndex: -1 }
      lastIndexByCue.set(resolvedCueId, chosenIdx)

      const clip = clips[chosenIdx]
      const buf = decodedByUrl.get(clip.url)
      if (!buf) return { played: false, clipIndex: chosenIdx }

      const baseVolume = options?.volume !== undefined ? options.volume : baseCueConfig.volume
      const distanceCurve = baseCueConfig.distance ?? config.distance
      // When full 3D spatialization is active, PannerNode + spatialEdge handle distance rolloff.
      const scalarDistanceMult = !(spatial && position) && distanceCurve && options?.distance !== undefined
        ? evaluateDistanceGain(options.distance, distanceCurve)
        : 1
      const finalVolume = Math.max(
        0.001,
        Math.min(1, baseVolume * scalarDistanceMult * spatialEdge * (options?.volumeScale ?? 1) * clip.clipGain),
      )

      let rate = options?.playbackRate
      if (rate === undefined) {
        const range = options?.pitchRange ?? baseCueConfig.pitchRange ?? config.pitchRange
        if (range) {
          rate = range[0] + Math.random() * (range[1] - range[0])
        } else {
          rate = 1
        }
      }

      const startAt = c.currentTime + Math.max(0, options?.delaySeconds ?? 0)
      const src = c.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = Math.max(0.25, Math.min(4, rate))

      const gain = c.createGain()
      gain.gain.setValueAtTime(finalVolume, startAt)

      const targetBus = busGains.get(baseCueConfig.bus) ?? masterGain ?? c.destination
      const attachReverb = (sourceNode: AudioNode): GainNode | null => {
        if (!reverb) return null
        const reverbInput = ensureReverbInput(reverb.preset)
        if (!reverbInput) return null
        const sendGain = c.createGain()
        sendGain.gain.setValueAtTime(computeReverbSendGain(reverb, spatialDist, spatial), startAt)
        sourceNode.connect(sendGain)
        sendGain.connect(reverbInput)
        return sendGain
      }

      if (spatial && position) {
        const panner = createConfiguredPanner(c, spatial, position)
        const airFilter = spatial.airAbsorption ? c.createBiquadFilter() : null
        src.connect(gain)
        if (airFilter) {
          airFilter.type = 'lowpass'
          airFilter.Q.value = 0.55
          airFilter.frequency.setValueAtTime(computeAirCutoffHz(spatialDist, spatial), startAt)
          gain.connect(airFilter)
          airFilter.connect(panner)
        } else {
          gain.connect(panner)
        }
        panner.connect(targetBus)
        const reverbSend = attachReverb(panner)
        src.onended = () => {
          try {
            src.disconnect()
            gain.disconnect()
            airFilter?.disconnect()
            panner.disconnect()
            reverbSend?.disconnect()
          } catch {
            // Ignore cleanup errors.
          }
        }
      } else {
        src.connect(gain)
        gain.connect(targetBus)
        const reverbSend = attachReverb(gain)
        src.onended = () => {
          try {
            src.disconnect()
            gain.disconnect()
            reverbSend?.disconnect()
          } catch {
            // Ignore cleanup errors.
          }
        }
      }

      src.start(startAt)
      return { played: true, clipIndex: chosenIdx }
    },
  }
}

/** Shared game-wide audio bank (one AudioContext, unified bus routing, 3D HRTF spatialization, convolution reverb, manifest-driven pools). */
export const audioBank = createAudioBank()
