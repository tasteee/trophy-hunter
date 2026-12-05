export type AudioBus = 'sfx' | 'voice' | 'vehicle' | 'player' | 'ambient'

export type ReverbPresetId = 'creepy' | 'outdoor' | 'creekNear' | 'creekMid'

export type ReverbPresetConfig = {
  /** Folder under `audio/` where a custom impulse response (.wav/.flac/.mp3/.ogg) can be dropped. */
  folder: string
  /** Master return level for this shared reverb bus. */
  returnGain: number
  /** Optional low-pass filter (Hz) on the reverb return to keep tails dark and smooth. */
  tailLowpassHz?: number
  /** Procedural stereo IR used automatically whenever `folder` has no IR file yet. */
  fallback: {
    durationSeconds: number
    decay: number
    damping: number
  }
}

export type ReverbSendConfig = {
  preset: ReverbPresetId
  /** Base wet send level (0..1.5) relative to the dry signal. */
  wet: number
  /** Extra wet send added at farther distances so distant emitters sound more cavernous/echoing. */
  distanceWetBoost?: number
}

export const REVERB_PRESETS: Record<ReverbPresetId, ReverbPresetConfig> = {
  /** 100m valley/creek/forest IR — long eerie outdoor echo for creatures & distant sleigh bells. */
  creepy: {
    folder: 'reverb/creepy',
    returnGain: 0.72,
    tailLowpassHz: 3800,
    fallback: {
      durationSeconds: 3.1,
      decay: 2.5,
      damping: 0.55,
    },
  },
  /** 50m mountains/field/houses IR — natural small-town outdoor tail for gunshots, shouts, explosions, and approaching bike. */
  outdoor: {
    folder: 'reverb/outdoor',
    returnGain: 0.55,
    tailLowpassHz: 5200,
    fallback: {
      durationSeconds: 1.15,
      decay: 3.4,
      damping: 0.35,
    },
  },
  /** 30m valley/creek/forest IR — tighter natural outdoor space (lazy-loaded when assigned to a cue). */
  creekNear: {
    folder: 'reverb/creek-near',
    returnGain: 0.58,
    tailLowpassHz: 5400,
    fallback: {
      durationSeconds: 1.6,
      decay: 3.0,
      damping: 0.4,
    },
  },
  /** 50m valley/creek/forest IR — mid-range natural forest/creek space (lazy-loaded when assigned to a cue). */
  creekMid: {
    folder: 'reverb/creek-mid',
    returnGain: 0.64,
    tailLowpassHz: 4600,
    fallback: {
      durationSeconds: 2.3,
      decay: 2.7,
      damping: 0.48,
    },
  },
}

export type Vec3Like = {
  x: number
  y: number
  z: number
}

export type AirAbsorptionConfig = {
  /** Distance (m) where full high-frequency clarity starts rolling off. */
  nearDistance: number
  /** Distance (m) where high-frequency rolloff reaches `farHz`. */
  farDistance: number
  /** Cutoff frequency at `nearDistance` (defaults to 18000 Hz). */
  nearHz?: number
  /** Cutoff frequency at `farDistance` (lower = more muffled/distant). */
  farHz: number
}

export type SpatialConfig = {
  /** Distance (m) at which the sound is at full base loudness before attenuating. */
  refDistance: number
  /** Distance (m) at which the sound fades completely to silence. */
  maxDistance: number
  /** Attenuation steepness (Web Audio `PannerNode.rolloffFactor`). */
  rolloffFactor: number
  /** Distance model (defaults to `'inverse'`). */
  distanceModel?: DistanceModelType
  /** Optional low-pass air absorption so distant sounds sound far away, not just quiet. */
  airAbsorption?: AirAbsorptionConfig
}

export type DistanceFalloffConfig = {
  /** Distance (m) at or below which the sound plays at maxGain. */
  minDistance: number
  /** Distance (m) at or beyond which the sound clamps to minGain. */
  maxDistance: number
  /** Linear gain at minDistance. */
  maxGain: number
  /** Linear gain at maxDistance. */
  minGain: number
  /** Falloff exponent (default 1.0 = linear, >1 drops off faster near listener). */
  curve?: number
}

export type AudioCueId =
  // Player
  | 'player.footstep'
  | 'player.jumpLand'
  | 'player.walking'
  // Weapons — firing & melee
  | 'weapons.katana.swing'
  | 'weapons.katana.pickup'
  | 'weapons.pistol.fire'
  | 'weapons.shotgun.fire'
  | 'weapons.shotgun.cock'
  | 'weapons.machineGun.fire'
  | 'weapons.sniper.fire'
  | 'weapons.crossbow.fire'
  // Weapons — dry fire / empty clip / reload
  | 'weapons.dryFire'
  | 'weapons.emptyClip'
  | 'weapons.reload.shared'
  | 'weapons.pistol.reload'
  | 'weapons.shotgun.reload'
  | 'weapons.machineGun.reload'
  | 'weapons.sniper.reload'
  | 'weapons.crossbow.reload'
  // Enemy voices (3D spatial)
  | 'racist.alerted'
  | 'racist.damaged'
  | 'racist.defeated'
  | 'racist.engaged'
  | 'racist.engaging'
  | 'racist.idle'
  | 'racist.witnessed'
  // Vehicles
  | 'vehicles.motorcycle.startup'
  | 'vehicles.motorcycle.idle'
  | 'vehicles.motorcycle.cruise'
  | 'vehicles.motorcycle.accelShift'
  // Creepy lurking creatures (3D spatial)
  | 'creatures.lurk'
  | 'creatures.flee'

export type CueConfig = {
  /**
   * Folder path(s) relative to `audio/` whose direct audio files populate this cue's variation pool.
   * Drop any `.mp3`, `.wav`, or `.ogg` into the folder — filenames do not affect behavior.
   */
  folder?: string | readonly string[]
  /**
   * Optional explicit file path(s) relative to `audio/` (e.g. `'weapons/reload/reload-0.mp3'`).
   * Useful for assigning specific clips to a cue without moving them, or sharing a clip across cues.
   */
  files?: readonly string[]
  /** Fallback cue to use when this cue currently has no audio files. */
  fallbackCue?: AudioCueId
  /** Base linear volume (0..1). */
  volume: number
  /** Random playbackRate range `[min, max]`. Defaults to `[1, 1]`. */
  pitchRange?: readonly [number, number]
  /** Avoid repeating the same variation back-to-back (default `true`). */
  antiRepeat?: boolean
  /** True 3D HRTF spatialization config for world-space emitters. */
  spatial?: SpatialConfig
  /** Optional convolution reverb send (uses real IRs from `audio/reverb/<preset>/` with procedural fallback). */
  reverb?: ReverbSendConfig
  /** Optional non-spatial distance fallback when a caller only supplies scalar `distance`. */
  distance?: DistanceFalloffConfig
  /** Routing bus for mixing / future volume sliders. */
  bus: AudioBus
  /** Optional per-file gain trim keyed by filename (e.g. `{ 'reload-full-0.mp3': 0.85 }`). */
  clipGain?: Readonly<Record<string, number>>
}

export const SPATIAL_PROFILES = {
  /** Loud shouting / combat voices audible across a couple of blocks. */
  enemyShout: {
    refDistance: 5.5,
    maxDistance: 115,
    rolloffFactor: 1.15,
    airAbsorption: { nearDistance: 12, farDistance: 105, nearHz: 18000, farHz: 1600 },
  },
  /** Casual idle muttering — clear nearby, distant & muffled across the street (e.g. Brookshire's). */
  enemyIdle: {
    refDistance: 4.5,
    maxDistance: 95,
    rolloffFactor: 1.35,
    airAbsorption: { nearDistance: 8, farDistance: 85, nearHz: 16500, farHz: 1250 },
  },
  /** Approaching motorcycle accelerating/shifting gears down city streets. */
  motorcycleCall: {
    refDistance: 8,
    maxDistance: 210,
    rolloffFactor: 1.2,
    airAbsorption: { nearDistance: 14, farDistance: 180, nearHz: 18000, farHz: 1100 },
  },
  /** Santa's sleigh bells high overhead or several blocks away — soft & directional, never right at your feet. */
  santaSleigh: {
    refDistance: 14,
    maxDistance: 240,
    rolloffFactor: 1.6,
    airAbsorption: { nearDistance: 18, farDistance: 210, nearHz: 15000, farHz: 1400 },
  },
  /** Enemy gunshots, grenade blasts, swooshes, and world impacts. */
  enemyGunshot: {
    refDistance: 9,
    maxDistance: 150,
    rolloffFactor: 1.05,
    airAbsorption: { nearDistance: 18, farDistance: 140, nearHz: 18000, farHz: 1500 },
  },
  explosion: {
    refDistance: 12,
    maxDistance: 190,
    rolloffFactor: 0.95,
    airAbsorption: { nearDistance: 20, farDistance: 175, nearHz: 16000, farHz: 950 },
  },
  worldClose: {
    refDistance: 4,
    maxDistance: 55,
    rolloffFactor: 1.4,
    airAbsorption: { nearDistance: 8, farDistance: 50, nearHz: 16000, farHz: 1700 },
  },
  /** Creepy rooftop / alley creatures — localized tightly to their exact perch or darting path. */
  creature: {
    refDistance: 5,
    maxDistance: 85,
    rolloffFactor: 1.3,
    airAbsorption: { nearDistance: 10, farDistance: 75, nearHz: 16500, farHz: 1350 },
  },
} as const satisfies Record<string, SpatialConfig>

const RACIST_VOICE_DISTANCE_FALLBACK: DistanceFalloffConfig = {
  minDistance: 8,
  maxDistance: 95,
  maxGain: 0.72,
  minGain: 0.04,
  curve: 1.5,
}

/**
 * Single source of truth for all sample-backed audio cues in the game.
 *
 * To add variations to any cue, drop files into its `folder` under `audio/`.
 * To assign specific reload sounds to specific guns later, either:
 *   1. Move a clip from `audio/weapons/reload/` into `audio/weapons/<gun>-reload/`, OR
 *   2. Add `files: ['weapons/reload/reload-X.mp3']` directly on the gun's reload cue below.
 */
export const AUDIO_MANIFEST: Record<AudioCueId, CueConfig> = {
  // ── Player (head-locked / non-spatial) ──────────────────────────────────
  'player.footstep': {
    folder: 'player/footstep',
    volume: 0.065,
    pitchRange: [0.96, 1.08],
    bus: 'player',
  },
  'player.jumpLand': {
    folder: 'player/jump-land',
    volume: 0.3,
    pitchRange: [0.95, 1.05],
    bus: 'player',
  },
  'player.walking': {
    folder: 'player/walking',
    volume: 0.16,
    pitchRange: [0.98, 1.02],
    bus: 'player',
  },

  // ── Weapons: fire / melee / pickup (player-held) ────────────────────────
  'weapons.katana.swing': {
    folder: 'weapons/blade-swish',
    volume: 0.34,
    pitchRange: [0.95, 1.05],
    bus: 'sfx',
  },
  'weapons.katana.pickup': {
    folder: 'weapons/blade-pickup',
    volume: 0.42,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },
  'weapons.pistol.fire': {
    folder: 'weapons/pistol-shoot',
    volume: 0.38,
    pitchRange: [0.96, 1.04],
    reverb: { preset: 'outdoor', wet: 0.22 },
    bus: 'sfx',
  },
  'weapons.shotgun.fire': {
    folder: 'weapons/shotgun-shoot',
    volume: 0.46,
    pitchRange: [0.97, 1.03],
    reverb: { preset: 'outdoor', wet: 0.3 },
    bus: 'sfx',
  },
  'weapons.shotgun.cock': {
    folder: 'weapons/shotgun-cock',
    volume: 0.42,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },
  'weapons.machineGun.fire': {
    folder: 'weapons/machine-gun-shoot',
    volume: 0.34,
    pitchRange: [0.95, 1.05],
    reverb: { preset: 'outdoor', wet: 0.2 },
    bus: 'sfx',
  },
  'weapons.sniper.fire': {
    folder: 'weapons/sniper-shoot',
    volume: 0.48,
    pitchRange: [0.97, 1.03],
    reverb: { preset: 'outdoor', wet: 0.36 },
    bus: 'sfx',
  },
  'weapons.crossbow.fire': {
    folder: 'weapons/crossbow-shoot',
    volume: 0.44,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },

  // ── Weapons: dry-fire / empty clip / reload ─────────────────────────────
  'weapons.dryFire': {
    folder: 'weapons/dry-fire',
    volume: 0.36,
    pitchRange: [0.96, 1.04],
    bus: 'sfx',
  },
  'weapons.emptyClip': {
    folder: 'weapons/empty-clip',
    volume: 0.34,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },
  'weapons.reload.shared': {
    folder: 'weapons/reload',
    volume: 0.4,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },
  'weapons.pistol.reload': {
    folder: 'weapons/pistol-reload',
    fallbackCue: 'weapons.reload.shared',
    volume: 0.4,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },
  'weapons.shotgun.reload': {
    folder: 'weapons/shotgun-reload',
    fallbackCue: 'weapons.reload.shared',
    volume: 0.42,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },
  'weapons.machineGun.reload': {
    folder: 'weapons/machine-gun-reload',
    fallbackCue: 'weapons.reload.shared',
    volume: 0.4,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },
  'weapons.sniper.reload': {
    folder: 'weapons/sniper-reload',
    fallbackCue: 'weapons.reload.shared',
    volume: 0.42,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },
  'weapons.crossbow.reload': {
    folder: 'weapons/crossbow-reload',
    // Intentionally no firearm fallback: falls back to bowstring synth until crossbow reload clips are added.
    volume: 0.38,
    pitchRange: [0.97, 1.03],
    bus: 'sfx',
  },

  // ── Enemy voices (3D HRTF spatial + outdoor reflection) ─────────────────
  'racist.alerted': {
    folder: 'racist/alerted',
    volume: 0.85,
    pitchRange: [0.96, 1.04],
    spatial: SPATIAL_PROFILES.enemyShout,
    reverb: { preset: 'outdoor', wet: 0.12, distanceWetBoost: 0.38 },
    distance: RACIST_VOICE_DISTANCE_FALLBACK,
    bus: 'voice',
  },
  'racist.damaged': {
    folder: 'racist/damaged',
    volume: 0.85,
    pitchRange: [0.96, 1.04],
    spatial: SPATIAL_PROFILES.enemyShout,
    reverb: { preset: 'outdoor', wet: 0.1, distanceWetBoost: 0.32 },
    distance: RACIST_VOICE_DISTANCE_FALLBACK,
    bus: 'voice',
  },
  'racist.defeated': {
    folder: 'racist/defeated',
    volume: 0.88,
    pitchRange: [0.96, 1.04],
    spatial: SPATIAL_PROFILES.enemyShout,
    reverb: { preset: 'outdoor', wet: 0.14, distanceWetBoost: 0.38 },
    distance: RACIST_VOICE_DISTANCE_FALLBACK,
    bus: 'voice',
  },
  'racist.engaged': {
    folder: 'racist/engaged',
    volume: 0.88,
    pitchRange: [0.96, 1.04],
    spatial: SPATIAL_PROFILES.enemyShout,
    reverb: { preset: 'outdoor', wet: 0.12, distanceWetBoost: 0.38 },
    distance: RACIST_VOICE_DISTANCE_FALLBACK,
    bus: 'voice',
  },
  'racist.engaging': {
    folder: 'racist/engaging',
    volume: 0.82,
    pitchRange: [0.96, 1.04],
    spatial: SPATIAL_PROFILES.enemyShout,
    reverb: { preset: 'outdoor', wet: 0.12, distanceWetBoost: 0.36 },
    distance: RACIST_VOICE_DISTANCE_FALLBACK,
    bus: 'voice',
  },
  'racist.idle': {
    folder: 'racist/idle',
    volume: 0.72,
    pitchRange: [0.95, 1.05],
    spatial: SPATIAL_PROFILES.enemyIdle,
    reverb: { preset: 'outdoor', wet: 0.1, distanceWetBoost: 0.42 },
    distance: {
      minDistance: 5,
      maxDistance: 90,
      maxGain: 0.65,
      minGain: 0.02,
      curve: 1.6,
    },
    bus: 'voice',
  },
  'racist.witnessed': {
    folder: 'racist/witnessed',
    volume: 0.85,
    pitchRange: [0.96, 1.04],
    spatial: SPATIAL_PROFILES.enemyShout,
    reverb: { preset: 'outdoor', wet: 0.12, distanceWetBoost: 0.36 },
    distance: RACIST_VOICE_DISTANCE_FALLBACK,
    bus: 'voice',
  },

  // ── Vehicles ────────────────────────────────────────────────────────────
  'vehicles.motorcycle.startup': {
    folder: 'vehicles/motorcycle/startup',
    volume: 0.95,
    bus: 'vehicle',
  },
  'vehicles.motorcycle.idle': {
    folder: 'vehicles/motorcycle/idle',
    volume: 0.82,
    bus: 'vehicle',
  },
  'vehicles.motorcycle.cruise': {
    folder: 'vehicles/motorcycle/cruise',
    volume: 0.82,
    bus: 'vehicle',
  },
  'vehicles.motorcycle.accelShift': {
    folder: 'vehicles/motorcycle/accel-shift',
    volume: 0.88,
    spatial: SPATIAL_PROFILES.motorcycleCall,
    reverb: { preset: 'outdoor', wet: 0.14, distanceWetBoost: 0.36 },
    bus: 'vehicle',
  },

  // ── Creepy lurking creatures (3D HRTF spatial + creepy convolution reverb) ──
  'creatures.lurk': {
    folder: 'creatures/lurk',
    volume: 0.68,
    pitchRange: [0.92, 1.06],
    spatial: SPATIAL_PROFILES.creature,
    reverb: { preset: 'creepy', wet: 0.68, distanceWetBoost: 0.48 },
    bus: 'ambient',
  },
  'creatures.flee': {
    folder: 'creatures/flee',
    volume: 0.74,
    pitchRange: [0.93, 1.06],
    spatial: SPATIAL_PROFILES.creature,
    reverb: { preset: 'creepy', wet: 0.75, distanceWetBoost: 0.52 },
    bus: 'ambient',
  },
}
