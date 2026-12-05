import { audioBank } from './audio-bank'
import {
  SPATIAL_PROFILES,
  type AudioCueId,
  type ReverbSendConfig,
  type SpatialConfig,
  type Vec3Like,
} from './audio-manifest'
import type { WeaponId } from './weapons'

const FIRE_CUE_BY_WEAPON: Partial<Record<WeaponId, AudioCueId>> = {
  katana: 'weapons.katana.swing',
  pistol: 'weapons.pistol.fire',
  shotgun: 'weapons.shotgun.fire',
  'machine-gun': 'weapons.machineGun.fire',
  sniper: 'weapons.sniper.fire',
  crossbow: 'weapons.crossbow.fire',
}

const RELOAD_CUE_BY_WEAPON: Partial<Record<WeaponId, AudioCueId>> = {
  pistol: 'weapons.pistol.reload',
  shotgun: 'weapons.shotgun.reload',
  'machine-gun': 'weapons.machineGun.reload',
  sniper: 'weapons.sniper.reload',
  crossbow: 'weapons.crossbow.reload',
}

export function createWeaponAudio() {
  let noiseBuffer: AudioBuffer | null = null
  let disposed = false

  function ensureSynthContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (disposed) return null
    const ctx = audioBank.getContext()
    if (!ctx) return null
    if (!noiseBuffer) {
      const length = Math.floor(ctx.sampleRate * 1.1)
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1
      }
      noiseBuffer = buffer
    }
    const out = audioBank.getBusNode('sfx') ?? ctx.destination
    return { ctx, out }
  }

  function ensureSpatialSynthContext(
    spatial: SpatialConfig,
    position: Vec3Like | undefined,
    lifetimeSeconds: number,
    reverb?: ReverbSendConfig,
  ): { ctx: AudioContext; out: AudioNode; spatialized: boolean } | null {
    const base = ensureSynthContext()
    if (!base) return null
    if (!position) return { ...base, spatialized: false }
    const out = audioBank.createOneShotSpatialOutput('sfx', spatial, position, lifetimeSeconds, reverb)
    if (!out) return null
    return { ctx: base.ctx, out, spatialized: true }
  }

  function playNoise(
    c: AudioContext,
    out: AudioNode,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    delay = 0,
  ) {
    if (!noiseBuffer) return
    const now = c.currentTime + delay
    const src = c.createBufferSource()
    src.buffer = noiseBuffer
    const filter = c.createBiquadFilter()
    filter.type = filterType
    filter.frequency.setValueAtTime(freqStart, now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration)
    const gain = c.createGain()
    gain.gain.setValueAtTime(Math.max(0.0001, volume), now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(out)
    src.start(now)
    src.stop(now + duration + 0.02)
  }

  function playTone(
    c: AudioContext,
    out: AudioNode,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    delay = 0,
  ) {
    const now = c.currentTime + delay
    const osc = c.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freqStart, now)
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration)
    const gain = c.createGain()
    gain.gain.setValueAtTime(Math.max(0.0001, volume), now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(gain)
    gain.connect(out)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  }

  return {
    unlock() {
      if (disposed) return
      audioBank.unlock()
    },

    playFire(weapon: WeaponId) {
      if (disposed) return
      const cue = FIRE_CUE_BY_WEAPON[weapon]
      const samplePlayed = cue ? audioBank.play(cue).played : false

      // Shotgun racks the pump right after firing (real sample if available, else synth chk-chk).
      if (weapon === 'shotgun') {
        const cockPlayed = audioBank.play('weapons.shotgun.cock', { delaySeconds: 0.24 }).played
        if (!samplePlayed) {
          const synth = ensureSynthContext()
          if (!synth) return
          const { ctx: c, out } = synth
          // Heavy 12-gauge blast fallback
          playNoise(c, out, 0.32, 0.38, 'lowpass', 1900, 140)
          playNoise(c, out, 0.14, 0.26, 'bandpass', 950, 260)
          playTone(c, out, 'sawtooth', 145, 32, 0.24, 0.32)
          playTone(c, out, 'sine', 95, 28, 0.26, 0.26)
          if (!cockPlayed) {
            playNoise(c, out, 0.055, 0.11, 'bandpass', 1650, 850, 0.24)
            playTone(c, out, 'triangle', 680, 420, 0.05, 0.075, 0.24)
            playNoise(c, out, 0.055, 0.12, 'bandpass', 1950, 1100, 0.42)
            playTone(c, out, 'triangle', 540, 920, 0.05, 0.085, 0.42)
          }
        }
        return
      }

      if (samplePlayed) return

      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth

      switch (weapon) {
        case 'fists':
          playNoise(c, out, 0.085, 0.12, 'bandpass', 950, 320)
          playTone(c, out, 'sine', 240, 110, 0.075, 0.06)
          break
        case 'katana':
          playNoise(c, out, 0.16, 0.16, 'bandpass', 2200, 620)
          playTone(c, out, 'triangle', 520, 170, 0.13, 0.08)
          break
        case 'pistol':
          playNoise(c, out, 0.13, 0.24, 'bandpass', 1800, 420)
          playTone(c, out, 'sawtooth', 260, 58, 0.11, 0.2)
          break
        case 'machine-gun':
          playNoise(c, out, 0.095, 0.2, 'bandpass', 1500, 340)
          playTone(c, out, 'square', 195, 52, 0.08, 0.14)
          break
        case 'sniper':
          playNoise(c, out, 0.34, 0.34, 'lowpass', 2400, 180)
          playTone(c, out, 'sawtooth', 165, 34, 0.28, 0.28)
          // Bolt cycle click-clack after the shot
          playTone(c, out, 'triangle', 920, 620, 0.045, 0.06, 0.42)
          playTone(c, out, 'triangle', 680, 1080, 0.05, 0.065, 0.62)
          break
        case 'crossbow':
          playTone(c, out, 'triangle', 320, 145, 0.11, 0.11)
          playNoise(c, out, 0.09, 0.08, 'bandpass', 2400, 950)
          break
        case 'grenade':
          playNoise(c, out, 0.14, 0.12, 'bandpass', 1400, 540)
          playTone(c, out, 'sine', 340, 180, 0.12, 0.07)
          break
      }
    },

    playMeleeImpact() {
      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth
      playTone(c, out, 'triangle', 1280, 380, 0.11, 0.12)
      playNoise(c, out, 0.08, 0.14, 'highpass', 1800, 800)
    },

    playPunchSwing(charge: number) {
      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth
      const power = Math.max(0, Math.min(1, charge))
      playNoise(c, out, 0.08 + power * 0.07, 0.11 + power * 0.1, 'bandpass', 1100 - power * 360, 260)
      playTone(c, out, 'sine', 240 - power * 60, 85, 0.08 + power * 0.05, 0.06 + power * 0.08)
    },

    playPunchImpact(charge: number, knockedOut: boolean) {
      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth
      const power = Math.max(0, Math.min(1, charge))
      // Solid low-mid knuckle thud
      playTone(c, out, 'triangle', 190 - power * 45, 52, 0.11 + power * 0.06, 0.18 + power * 0.12)
      playNoise(c, out, 0.075 + power * 0.04, 0.14 + power * 0.1, 'lowpass', 1400, 260)
      if (knockedOut) {
        // Crisp ringside KO bell chime!
        playTone(c, out, 'sine', 1180, 1170, 0.42, 0.15, 0.02)
        playTone(c, out, 'triangle', 1770, 1755, 0.32, 0.09, 0.02)
      }
    },

    playDryFire(weapon?: WeaponId) {
      if (disposed) return
      if (weapon !== 'grenade' && weapon !== 'fists' && weapon !== 'katana') {
        if (audioBank.play('weapons.dryFire').played) return
      }
      const synth = ensureSynthContext()
      if (!synth) return
      playTone(synth.ctx, synth.out, 'square', 820, 340, 0.03, 0.08)
    },

    playEmptyClip() {
      if (disposed) return
      audioBank.play('weapons.emptyClip', { delaySeconds: 0.11 })
    },

    playReload(weapon: WeaponId) {
      if (disposed) return
      const cue = RELOAD_CUE_BY_WEAPON[weapon]
      if (cue && audioBank.play(cue).played) return

      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth

      if (weapon === 'pistol') {
        playTone(c, out, 'triangle', 540, 310, 0.05, 0.08, 0.05)
        playTone(c, out, 'triangle', 460, 760, 0.06, 0.09, 0.65)
        playTone(c, out, 'square', 880, 1240, 0.045, 0.07, 1.05)
      } else if (weapon === 'shotgun') {
        // Shell insertions + final pump rack
        playTone(c, out, 'triangle', 460, 660, 0.05, 0.075, 0.18)
        playTone(c, out, 'triangle', 480, 680, 0.05, 0.075, 0.62)
        playTone(c, out, 'triangle', 500, 700, 0.05, 0.075, 1.06)
        if (!audioBank.play('weapons.shotgun.cock', { delaySeconds: 1.62 }).played) {
          playNoise(c, out, 0.055, 0.1, 'bandpass', 1700, 900, 1.62)
          playTone(c, out, 'square', 640, 980, 0.06, 0.085, 1.84)
        }
      } else if (weapon === 'crossbow') {
        // Quiet bowstring ratchet + arrow click
        playTone(c, out, 'triangle', 340, 520, 0.06, 0.055, 0.18)
        playTone(c, out, 'triangle', 520, 720, 0.05, 0.055, 0.52)
        playTone(c, out, 'sine', 780, 980, 0.04, 0.06, 0.92)
      } else if (weapon === 'machine-gun') {
        playTone(c, out, 'triangle', 420, 220, 0.07, 0.1, 0.1)
        playTone(c, out, 'triangle', 360, 680, 0.08, 0.11, 1.15)
        playTone(c, out, 'sawtooth', 720, 1040, 0.06, 0.08, 1.75)
      } else if (weapon === 'sniper') {
        playTone(c, out, 'triangle', 760, 440, 0.06, 0.09, 0.15)
        playTone(c, out, 'triangle', 520, 700, 0.06, 0.08, 1.1)
        playTone(c, out, 'triangle', 600, 820, 0.06, 0.08, 1.65)
        playTone(c, out, 'square', 680, 1060, 0.07, 0.1, 2.35)
      }
    },

    playPinPull() {
      const synth = ensureSynthContext()
      if (!synth) return
      playTone(synth.ctx, synth.out, 'sine', 1650, 2150, 0.055, 0.06)
    },

    playBounce(speed: number, position?: Vec3Like) {
      const synth = ensureSpatialSynthContext(SPATIAL_PROFILES.worldClose, position, 0.25)
      if (!synth) return
      const vol = Math.min(0.16, Math.max(0.025, speed * 0.014))
      playTone(synth.ctx, synth.out, 'triangle', 260, 110, 0.055, vol)
    },

    playExplosion(distance: number, position?: Vec3Like) {
      const synth = ensureSpatialSynthContext(
        SPATIAL_PROFILES.explosion,
        position,
        1.2,
        { preset: 'outdoor', wet: 0.42, distanceWetBoost: 0.35 },
      )
      if (!synth) return
      const { ctx: c, out, spatialized } = synth
      const falloff = spatialized ? 1 : Math.max(0.15, Math.min(1, 1 - distance / 55))
      playNoise(c, out, 0.85, 0.48 * falloff, 'lowpass', 950, 75)
      playTone(c, out, 'sawtooth', 110, 24, 0.55, 0.38 * falloff)
      playTone(c, out, 'sine', 75, 22, 0.72, 0.35 * falloff)
    },

    playPickup(isWeapon: boolean, weaponId?: WeaponId) {
      if (disposed) return
      if (weaponId === 'katana' && audioBank.play('weapons.katana.pickup').played) return
      if (weaponId === 'shotgun' && audioBank.play('weapons.shotgun.cock').played) return

      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth
      if (isWeapon) {
        playTone(c, out, 'triangle', 520, 780, 0.09, 0.1, 0)
        playTone(c, out, 'triangle', 780, 1080, 0.14, 0.11, 0.08)
      } else {
        playTone(c, out, 'sine', 640, 920, 0.09, 0.085, 0)
      }
    },

    playHorn() {
      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth
      // Punchy dual-tone motorcycle horn (F4 + A4 major third)
      const now = c.currentTime
      for (const freq of [349.23, 440.0]) {
        const osc = c.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(freq, now)
        const filter = c.createBiquadFilter()
        filter.type = 'bandpass'
        filter.frequency.setValueAtTime(980, now)
        filter.Q.setValueAtTime(1.4, now)
        const gain = c.createGain()
        gain.gain.setValueAtTime(0.001, now)
        gain.gain.linearRampToValueAtTime(0.14, now + 0.02)
        gain.gain.setValueAtTime(0.13, now + 0.24)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
        osc.connect(filter)
        filter.connect(gain)
        gain.connect(out)
        osc.start(now)
        osc.stop(now + 0.36)
      }
    },

    playCritHit() {
      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth
      playTone(c, out, 'triangle', 1480, 2120, 0.08, 0.12)
      playTone(c, out, 'sine', 960, 1440, 0.09, 0.09, 0.03)
    },

    playHitConfirm() {
      const synth = ensureSynthContext()
      if (!synth) return
      playTone(synth.ctx, synth.out, 'triangle', 740, 420, 0.045, 0.085)
    },

    playEnemyShot(distance: number, position?: Vec3Like) {
      const synth = ensureSpatialSynthContext(
        SPATIAL_PROFILES.enemyGunshot,
        position,
        0.4,
        { preset: 'outdoor', wet: 0.26, distanceWetBoost: 0.34 },
      )
      if (!synth) return
      const { ctx: c, out, spatialized } = synth
      const vol = spatialized ? 0.34 : Math.max(0.04, Math.min(0.24, 0.24 * (1 - distance / 85)))
      playNoise(c, out, 0.2, vol, 'lowpass', 1700, 260)
      playTone(c, out, 'sawtooth', 180, 48, 0.16, vol * 0.85)
    },

    playAcrobatSwoosh(distance: number, position?: Vec3Like) {
      const synth = ensureSpatialSynthContext(SPATIAL_PROFILES.worldClose, position, 0.35)
      if (!synth) return
      const { ctx: c, out, spatialized } = synth
      const vol = spatialized ? 0.2 : Math.max(0.03, Math.min(0.15, 0.15 * (1 - distance / 42)))
      playNoise(c, out, 0.22, vol, 'bandpass', 1600, 420)
      playTone(c, out, 'sine', 420, 190, 0.18, vol * 0.45)
    },

    playBugleCall(position?: Vec3Like) {
      const synth = ensureSpatialSynthContext(SPATIAL_PROFILES.enemyShout, position, 1.2)
      if (!synth) return
      const { ctx: c, out } = synth
      // Classic urgent 4-note cavalry charge call
      const notes: [number, number, number][] = [
        [392.0, 0.0, 0.16],
        [523.25, 0.17, 0.16],
        [659.25, 0.34, 0.18],
        [783.99, 0.54, 0.42],
      ]
      for (const [freq, delay, dur] of notes) {
        const now = c.currentTime + delay
        const osc = c.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(freq, now)
        const filter = c.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(1650, now)
        const gain = c.createGain()
        gain.gain.setValueAtTime(0.001, now)
        gain.gain.linearRampToValueAtTime(0.13, now + 0.025)
        gain.gain.setValueAtTime(0.11, now + dur * 0.72)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
        osc.connect(filter)
        filter.connect(gain)
        gain.connect(out)
        osc.start(now)
        osc.stop(now + dur + 0.03)
      }
    },

    playHeal() {
      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth
      playTone(c, out, 'sine', 523.25, 659.25, 0.12, 0.1, 0)
      playTone(c, out, 'sine', 659.25, 880, 0.16, 0.1, 0.09)
      playTone(c, out, 'triangle', 1046.5, 1174.66, 0.22, 0.08, 0.18)
    },

    playPlayerHit() {
      const synth = ensureSynthContext()
      if (!synth) return
      const { ctx: c, out } = synth
      playNoise(c, out, 0.12, 0.22, 'lowpass', 720, 140)
      playTone(c, out, 'sawtooth', 145, 52, 0.14, 0.2)
    },

    dispose() {
      disposed = true
      noiseBuffer = null
    },
  }
}
