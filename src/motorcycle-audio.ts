import { audioBank, type SpatialEmitter } from './audio-bank'
import { AUDIO_MANIFEST, SPATIAL_PROFILES, type Vec3Like } from './audio-manifest'

export type MotorcycleAudioState = {
  riding: boolean
  /** True while the motorcycle has been called and is autonomously driving toward the player. */
  approaching?: boolean
  /** Live 3D world position of the motorcycle (used to spatialize the approaching engine). */
  position?: Vec3Like
  speed: number
  throttle: number
  braking: boolean
  boost: boolean
}

type DecodedClips = {
  startup: AudioBuffer
  idle: AudioBuffer
  cruise: AudioBuffer
  accelShift: AudioBuffer | null
}

type EngineSession = {
  rootGain: GainNode
  startupSource: AudioBufferSourceNode | null
  startupGain: GainNode
  idleSource: AudioBufferSourceNode
  idleGain: GainNode
  cruiseSource: AudioBufferSourceNode
  cruiseGain: GainNode
  startupStartedAt: number
  startupDuration: number
  startupDone: boolean
  startupBlend: number
  driveBlend: number
  cruiseRate: number
  disposed: boolean
}

type ApproachSession = {
  emitter: SpatialEmitter
  gain: GainNode
  source: AudioBufferSourceNode
  rate: number
  level: number
  disposed: boolean
}

const MASTER_VOLUME = 0.3
const STARTUP_GAIN = AUDIO_MANIFEST['vehicles.motorcycle.startup'].volume
const IDLE_GAIN = AUDIO_MANIFEST['vehicles.motorcycle.idle'].volume
const CRUISE_BASE_GAIN = AUDIO_MANIFEST['vehicles.motorcycle.cruise'].volume
const APPROACH_BASE_GAIN = AUDIO_MANIFEST['vehicles.motorcycle.accelShift'].volume
const IDLE_LOOP_CROSSFADE_S = 0.38
const CRUISE_LOOP_CROSSFADE_S = 0.65
const ACCEL_LOOP_CROSSFADE_S = 0.45
const STARTUP_TO_IDLE_FADE_S = 0.5
const DISMOUNT_FADE_S = 0.18
const APPROACH_FADE_OUT_S = 0.35
const PAUSE_FADE_S = 0.08
const MAX_ROAD_SPEED_MPS = 100 / 2.236936

function computeWindowRms(buffer: AudioBuffer, windowFrames: number): Float32Array {
  const numWindows = Math.max(1, Math.floor(buffer.length / windowFrames))
  const rms = new Float32Array(numWindows)
  const channels = buffer.numberOfChannels
  const channelData: Float32Array[] = []
  for (let ch = 0; ch < channels; ch++) {
    channelData.push(buffer.getChannelData(ch))
  }
  for (let w = 0; w < numWindows; w++) {
    const start = w * windowFrames
    const end = Math.min(buffer.length, start + windowFrames)
    let sumSq = 0
    for (let ch = 0; ch < channels; ch++) {
      const data = channelData[ch]
      for (let i = start; i < end; i++) {
        const s = data[i]
        sumSq += s * s
      }
    }
    const count = (end - start) * channels
    rms[w] = count > 0 ? Math.sqrt(sumSq / count) : 0
  }
  return rms
}

function sliceBuffer(ctx: AudioContext, buffer: AudioBuffer, startFrame: number, endFrame: number): AudioBuffer {
  const safeStart = Math.max(0, Math.min(buffer.length - 1, startFrame))
  const safeEnd = Math.max(safeStart + 1, Math.min(buffer.length, endFrame))
  const length = safeEnd - safeStart
  const out = ctx.createBuffer(buffer.numberOfChannels, length, buffer.sampleRate)
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.getChannelData(ch).set(buffer.getChannelData(ch).subarray(safeStart, safeEnd))
  }
  return out
}

function trimStartupBuffer(ctx: AudioContext, buffer: AudioBuffer): AudioBuffer {
  const windowFrames = Math.max(1, Math.floor(buffer.sampleRate * 0.01))
  const rms = computeWindowRms(buffer, windowFrames)
  const maxStartWin = Math.min(rms.length - 1, Math.floor(0.15 * buffer.sampleRate / windowFrames))
  const maxEndTrimWin = Math.min(rms.length - 1, Math.floor(0.35 * buffer.sampleRate / windowFrames))
  const threshold = 0.006

  let startWin = 0
  while (startWin < maxStartWin && rms[startWin] < threshold) startWin++

  let endWin = rms.length - 1
  const minEndWin = Math.max(startWin + 1, rms.length - 1 - maxEndTrimWin)
  while (endWin > minEndWin && rms[endWin] < threshold) endWin--

  const startFrame = startWin * windowFrames
  const endFrame = Math.min(buffer.length, (endWin + 1) * windowFrames)
  return sliceBuffer(ctx, buffer, startFrame, endFrame)
}

/**
 * Strips MP3 encoder padding / edge fades and bakes an equal-power (cos/sin)
 * crossfade directly into the loop seam so native AudioBufferSourceNode looping
 * is sample-accurate, click-free, and supports real-time playbackRate changes.
 */
function buildCrossfadedLoopBuffer(
  ctx: AudioContext,
  buffer: AudioBuffer,
  crossfadeSeconds: number,
): AudioBuffer {
  const windowFrames = Math.max(1, Math.floor(buffer.sampleRate * 0.01))
  const rms = computeWindowRms(buffer, windowFrames)

  const sorted = Array.from(rms).filter((v) => v > 0.002).sort((a, b) => a - b)
  const medianRms = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.5)] : 0
  const edgeThreshold = medianRms * 0.32

  const maxTrimWin = Math.min(
    Math.floor(rms.length * 0.15),
    Math.floor(0.35 * buffer.sampleRate / windowFrames),
  )

  let startWin = 0
  while (startWin < maxTrimWin && rms[startWin] < edgeThreshold) startWin++

  let endWin = rms.length - 1
  const minEndWin = Math.max(startWin + 1, rms.length - 1 - maxTrimWin)
  while (endWin > minEndWin && rms[endWin] < edgeThreshold) endWin--

  const startFrame = startWin * windowFrames
  const endFrame = Math.min(buffer.length, (endWin + 1) * windowFrames)
  const trimmedFrames = endFrame - startFrame

  const fadeFrames = Math.min(
    Math.floor(crossfadeSeconds * buffer.sampleRate),
    Math.floor(trimmedFrames * 0.3),
  )

  if (fadeFrames < 16 || trimmedFrames <= fadeFrames * 2) {
    return sliceBuffer(ctx, buffer, startFrame, endFrame)
  }

  const outFrames = trimmedFrames - fadeFrames
  const out = ctx.createBuffer(buffer.numberOfChannels, outFrames, buffer.sampleRate)

  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch)
    const dst = out.getChannelData(ch)

    for (let i = 0; i < fadeFrames; i++) {
      const t = i / fadeFrames
      const angle = t * Math.PI * 0.5
      const fadeIn = Math.sin(angle)
      const fadeOut = Math.cos(angle)
      dst[i] = src[startFrame + i] * fadeIn + src[startFrame + outFrames + i] * fadeOut
    }

    dst.set(src.subarray(startFrame + fadeFrames, startFrame + outFrames), fadeFrames)
  }

  return out
}

function stopSourceSafe(source: AudioBufferSourceNode | null) {
  if (!source) return
  try {
    source.stop()
  } catch {
    // Source may already be stopped.
  }
  try {
    source.disconnect()
  } catch {
    // Ignore disconnect failures.
  }
}

export function createMotorcycleAudio() {
  let engineBus: GainNode | null = null
  let decodePromise: Promise<DecodedClips | null> | null = null
  let clips: DecodedClips | null = null
  let session: EngineSession | null = null
  let approachSession: ApproachSession | null = null
  let approachRequested = false
  let lastApproachPos: Vec3Like | null = null
  let mounted = false
  let active = true
  let disposed = false

  function ensureEngineBus(): { ctx: AudioContext; bus: GainNode } | null {
    if (disposed) return null
    const ctx = audioBank.getContext()
    if (!ctx) return null
    if (!engineBus) {
      engineBus = ctx.createGain()
      engineBus.gain.setValueAtTime(active ? MASTER_VOLUME : 0, ctx.currentTime)
      const vehicleBus = audioBank.getBusNode('vehicle') ?? ctx.destination
      engineBus.connect(vehicleBus)
    }
    return { ctx, bus: engineBus }
  }

  function ensureDecoded(): Promise<DecodedClips | null> {
    if (clips) return Promise.resolve(clips)
    const ready = ensureEngineBus()
    if (!ready) return Promise.resolve(null)
    if (!decodePromise) {
      decodePromise = Promise.all([
        audioBank.getDecodedBuffer('vehicles.motorcycle.startup'),
        audioBank.getDecodedBuffer('vehicles.motorcycle.idle'),
        audioBank.getDecodedBuffer('vehicles.motorcycle.cruise'),
        audioBank.getDecodedBuffer('vehicles.motorcycle.accelShift'),
      ])
        .then(([rawStartup, rawIdle, rawCruise, rawAccelShift]) => {
          const ctx = audioBank.getContext()
          if (disposed || !ctx || !rawStartup || !rawIdle || !rawCruise) return null
          clips = {
            startup: trimStartupBuffer(ctx, rawStartup),
            idle: buildCrossfadedLoopBuffer(ctx, rawIdle, IDLE_LOOP_CROSSFADE_S),
            cruise: buildCrossfadedLoopBuffer(ctx, rawCruise, CRUISE_LOOP_CROSSFADE_S),
            accelShift: rawAccelShift
              ? buildCrossfadedLoopBuffer(ctx, rawAccelShift, ACCEL_LOOP_CROSSFADE_S)
              : null,
          }
          return clips
        })
        .catch(() => {
          decodePromise = null
          return null
        })
    }
    return decodePromise
  }

  function destroySession(target: EngineSession, immediate: boolean) {
    if (target.disposed) return
    target.disposed = true

    const cleanup = () => {
      stopSourceSafe(target.startupSource)
      stopSourceSafe(target.idleSource)
      stopSourceSafe(target.cruiseSource)
      try {
        target.startupGain.disconnect()
        target.idleGain.disconnect()
        target.cruiseGain.disconnect()
        target.rootGain.disconnect()
      } catch {
        // Ignore disconnect errors on already-closed contexts.
      }
    }

    const ctx = audioBank.getContext()
    if (immediate || !ctx || ctx.state !== 'running') {
      cleanup()
      return
    }

    const now = ctx.currentTime
    target.rootGain.gain.cancelScheduledValues(now)
    target.rootGain.gain.setValueAtTime(target.rootGain.gain.value, now)
    target.rootGain.gain.linearRampToValueAtTime(0, now + DISMOUNT_FADE_S)
    window.setTimeout(cleanup, Math.ceil((DISMOUNT_FADE_S + 0.05) * 1000))
  }

  function destroyApproachSession(target: ApproachSession, immediate: boolean) {
    if (target.disposed) return
    target.disposed = true

    const cleanup = () => {
      stopSourceSafe(target.source)
      try {
        target.gain.disconnect()
      } catch {
        // Ignore disconnect errors.
      }
      target.emitter.dispose()
    }

    const ctx = audioBank.getContext()
    if (immediate || !ctx || ctx.state !== 'running') {
      cleanup()
      return
    }

    const now = ctx.currentTime
    target.gain.gain.cancelScheduledValues(now)
    target.gain.gain.setValueAtTime(target.gain.gain.value, now)
    target.gain.gain.linearRampToValueAtTime(0, now + APPROACH_FADE_OUT_S)
    window.setTimeout(cleanup, Math.ceil((APPROACH_FADE_OUT_S + 0.06) * 1000))
  }

  function startApproachSession(position: Vec3Like) {
    if (disposed || !approachRequested || !clips) return
    const ctx = audioBank.getContext()
    if (!ctx) return
    const buffer = clips.accelShift ?? clips.cruise
    const emitter = audioBank.createSpatialEmitter(
      'vehicle',
      SPATIAL_PROFILES.motorcycleCall,
      position,
      AUDIO_MANIFEST['vehicles.motorcycle.accelShift'].reverb,
    )
    if (!emitter) return

    if (approachSession) {
      destroyApproachSession(approachSession, false)
      approachSession = null
    }

    const now = ctx.currentTime
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(active ? APPROACH_BASE_GAIN * 0.72 : 0, now + 0.14)
    gain.connect(emitter.input)

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.setValueAtTime(0.92, now)
    source.connect(gain)
    source.start(now)

    approachSession = {
      emitter,
      gain,
      source,
      rate: 0.92,
      level: APPROACH_BASE_GAIN * 0.72,
      disposed: false,
    }
  }

  function stopApproach(immediate = false) {
    approachRequested = false
    if (approachSession) {
      const prev = approachSession
      approachSession = null
      destroyApproachSession(prev, immediate || !active)
    }
  }

  function startSession() {
    if (disposed || !mounted || !clips) return
    const ready = ensureEngineBus()
    if (!ready) return
    const { ctx, bus } = ready

    if (session) {
      destroySession(session, false)
      session = null
    }

    const now = ctx.currentTime
    const rootGain = ctx.createGain()
    rootGain.gain.setValueAtTime(0, now)
    rootGain.gain.linearRampToValueAtTime(1, now + 0.025)
    rootGain.connect(bus)

    const startupGain = ctx.createGain()
    startupGain.gain.setValueAtTime(STARTUP_GAIN, now)
    startupGain.connect(rootGain)

    const idleGain = ctx.createGain()
    idleGain.gain.setValueAtTime(0, now)
    idleGain.connect(rootGain)

    const cruiseGain = ctx.createGain()
    cruiseGain.gain.setValueAtTime(0, now)
    cruiseGain.connect(rootGain)

    const startupSource = ctx.createBufferSource()
    startupSource.buffer = clips.startup
    startupSource.connect(startupGain)

    const idleSource = ctx.createBufferSource()
    idleSource.buffer = clips.idle
    idleSource.loop = true
    idleSource.connect(idleGain)

    const cruiseSource = ctx.createBufferSource()
    cruiseSource.buffer = clips.cruise
    cruiseSource.loop = true
    cruiseSource.playbackRate.setValueAtTime(0.86, now)
    cruiseSource.connect(cruiseGain)

    startupSource.start(now)
    idleSource.start(now)
    cruiseSource.start(now)

    const nextSession: EngineSession = {
      rootGain,
      startupSource,
      startupGain,
      idleSource,
      idleGain,
      cruiseSource,
      cruiseGain,
      startupStartedAt: now,
      startupDuration: clips.startup.duration,
      startupDone: false,
      startupBlend: 1,
      driveBlend: 0,
      cruiseRate: 0.86,
      disposed: false,
    }

    startupSource.onended = () => {
      if (nextSession.disposed) return
      nextSession.startupDone = true
      nextSession.startupBlend = 0
      nextSession.startupSource = null
    }

    session = nextSession
  }

  return {
    unlock() {
      if (disposed) return
      audioBank.unlock()
      void ensureDecoded()
    },

    mount() {
      if (disposed) return
      stopApproach(false)
      mounted = true
      if (!ensureEngineBus()) return
      if (clips) {
        startSession()
      } else {
        void ensureDecoded().then((ready) => {
          if (ready && mounted && !session && !disposed) {
            startSession()
          }
        })
      }
    },

    dismount() {
      mounted = false
      if (session) {
        const previous = session
        session = null
        destroySession(previous, !active)
      }
    },

    setActive(nextActive: boolean) {
      if (disposed || active === nextActive) return
      active = nextActive
      const ctx = audioBank.getContext()
      if (!ctx) return

      const now = ctx.currentTime
      if (engineBus) {
        engineBus.gain.cancelScheduledValues(now)
        engineBus.gain.setValueAtTime(engineBus.gain.value, now)
        engineBus.gain.linearRampToValueAtTime(active ? MASTER_VOLUME : 0, now + PAUSE_FADE_S)
      }
      if (approachSession && !approachSession.disposed) {
        approachSession.emitter.setGain(active ? 1 : 0, PAUSE_FADE_S)
      }
    },

    update(dt: number, state: MotorcycleAudioState) {
      if (disposed || !active) return
      const safeDt = Math.max(0.001, Math.min(0.1, dt))

      // Handle called motorcycle driving toward the player in 3D space!
      if (!state.riding && state.approaching && state.position) {
        if (mounted || session) this.dismount()
        lastApproachPos = state.position
        if (!approachRequested) {
          approachRequested = true
          if (clips) {
            startApproachSession(state.position)
          } else {
            void ensureDecoded().then((ready) => {
              if (ready && approachRequested && !approachSession && !disposed && lastApproachPos) {
                startApproachSession(lastApproachPos)
              }
            })
          }
        }
        const ctx = audioBank.getContext()
        if (ctx && approachSession && !approachSession.disposed) {
          const now = ctx.currentTime
          approachSession.emitter.setPosition(state.position)
          const speedRatio = Math.max(0, Math.min(1, Math.abs(state.speed) / 24))
          const targetRate = 0.82 + speedRatio * 0.3
          const targetLevel = APPROACH_BASE_GAIN * (0.35 + 0.65 * Math.min(1, Math.abs(state.speed) / 10))
          approachSession.rate += (targetRate - approachSession.rate) * (1 - Math.exp(-5.0 * safeDt))
          approachSession.level += (targetLevel - approachSession.level) * (1 - Math.exp(-6.0 * safeDt))
          approachSession.source.playbackRate.setTargetAtTime(approachSession.rate, now, 0.04)
          approachSession.gain.gain.setTargetAtTime(approachSession.level, now, 0.04)
        }
        return
      }

      if (approachRequested || approachSession) {
        stopApproach(false)
      }

      if (!state.riding) {
        if (mounted || session) this.dismount()
        return
      }
      if (!mounted) {
        this.mount()
      }
      const ctx = audioBank.getContext()
      if (!ctx || !session || session.disposed) return

      const now = ctx.currentTime
      const absSpeed = Math.abs(state.speed)
      const speedRatio = Math.min(1, absSpeed / MAX_ROAD_SPEED_MPS)
      const forwardThrottle = state.throttle > 0 && !state.braking
      const reverseThrottle = state.throttle < 0 && !state.braking
      const movingFast = absSpeed > 1.2
      const isDriving = forwardThrottle || reverseThrottle || movingFast

      if (!session.startupDone) {
        const elapsed = now - session.startupStartedAt
        const tailFade = Math.min(STARTUP_TO_IDLE_FADE_S, session.startupDuration * 0.25)
        const tailStart = Math.max(0, session.startupDuration - tailFade)

        if (isDriving) {
          // Crossfade smoothly out of startup into driving when the rider takes off early.
          session.startupBlend = Math.max(0, session.startupBlend - safeDt / 0.42)
        } else if (elapsed >= tailStart) {
          const remainingRatio = Math.max(0, 1 - (elapsed - tailStart) / Math.max(0.05, tailFade))
          session.startupBlend = Math.min(session.startupBlend, remainingRatio)
        }

        if (elapsed >= session.startupDuration + 0.04 || session.startupBlend <= 0.002) {
          session.startupBlend = 0
          session.startupDone = true
          stopSourceSafe(session.startupSource)
          session.startupSource = null
        }
      }

      let driveTarget = 0
      if (forwardThrottle) {
        driveTarget = Math.min(1, 0.85 + (absSpeed / 12) * 0.15)
      } else if (reverseThrottle) {
        driveTarget = 0.45
      } else if (absSpeed > 0.8) {
        const t = Math.max(0, Math.min(1, (absSpeed - 0.8) / 7.2))
        driveTarget = t * t * (3 - 2 * t)
      }

      const blendRate = driveTarget > session.driveBlend ? 7.5 : 5.0
      session.driveBlend += (driveTarget - session.driveBlend) * (1 - Math.exp(-blendRate * safeDt))

      // Equal-power crossfade across startup, idle loop, and cruising loop.
      const startupAngle = session.startupBlend * Math.PI * 0.5
      const startupWeight = Math.sin(startupAngle)
      const engineWeight = Math.cos(startupAngle)

      const driveAngle = session.driveBlend * Math.PI * 0.5
      const idleWeight = engineWeight * Math.cos(driveAngle)
      const cruiseWeight = engineWeight * Math.sin(driveAngle)

      const boosting = state.boost && forwardThrottle
      const cruiseLevel = CRUISE_BASE_GAIN + 0.14 * speedRatio + (boosting ? 0.08 : 0)

      const throttlePitchOffset = forwardThrottle ? 0.04 : (reverseThrottle ? -0.06 : -0.03)
      const boostPitchOffset = boosting ? 0.07 : 0
      const targetCruiseRate = Math.max(
        0.78,
        Math.min(1.16, 0.85 + speedRatio * 0.21 + throttlePitchOffset + boostPitchOffset),
      )
      session.cruiseRate += (targetCruiseRate - session.cruiseRate) * (1 - Math.exp(-5.5 * safeDt))

      const smoothTime = 0.03
      session.startupGain.gain.setTargetAtTime(startupWeight * STARTUP_GAIN, now, smoothTime)
      session.idleGain.gain.setTargetAtTime(idleWeight * IDLE_GAIN, now, smoothTime)
      session.cruiseGain.gain.setTargetAtTime(cruiseWeight * cruiseLevel, now, smoothTime)
      session.cruiseSource.playbackRate.setTargetAtTime(session.cruiseRate, now, 0.045)
    },

    dispose() {
      disposed = true
      mounted = false
      stopApproach(true)
      if (session) {
        destroySession(session, true)
        session = null
      }
      if (engineBus) {
        try {
          engineBus.disconnect()
        } catch {
          // Ignore disconnect errors.
        }
        engineBus = null
      }
      clips = null
      decodePromise = null
    },
  }
}
