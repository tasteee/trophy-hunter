export type WeaponId = 'fists' | 'katana' | 'pistol' | 'shotgun' | 'machine-gun' | 'sniper' | 'crossbow' | 'grenade'
export type AmmoType = 'pistol' | 'shotgun' | 'rifle' | 'sniper' | 'arrow' | 'grenade'
export type AimMode = 'none' | 'ads' | 'scope' | 'arc'

export type WeaponSpec = {
  id: WeaponId
  slot: number
  name: string
  shortName: string
  kind: 'melee' | 'gun' | 'throwable'
  aimMode: AimMode
  ammoType: AmmoType | null
  damage: number
  /** Attacks, shots, or throws per second. */
  fireRate: number
  automatic: boolean
  magSize: number
  reloadTime: number
  pickupReserve: number
  range: number
  /** Degrees of vertical camera kick per shot. */
  recoilPitch: number
  /** Max horizontal camera kick (radians) per shot. */
  recoilYaw: number
  /** Viewmodel backward kick in meters. */
  viewKickZ: number
  /** Viewmodel upward muzzle flip in radians. */
  viewKickPitch: number
  /** Base hipfire spread in radians. */
  hipSpread: number
  /** Spread in radians when aiming down sights / scoped. */
  adsSpread: number
  /** Target camera FOV while fully aiming. */
  adsFov: number
  /** Mouse sensitivity multiplier while fully aiming. */
  adsSensitivity: number
  /** ADS blend speed (higher = snappier). */
  adsSpeed: number
  /** Grenade blast radius in meters (0 for non-explosives). */
  blastRadius: number
  /** Number of pellets/projectiles fired per shot (default 1). */
  pellets?: number
  /** Whether firing this weapon is silent for stealth mechanics. */
  silent?: boolean
  /** Glow / accent hex color for pickups & HUD badges. */
  accentColor: string
}

export type AmmoSpec = {
  type: AmmoType
  name: string
  shortName: string
  maxReserve: number
  pickupAmount: number
  accentColor: string
}

export type WorldPickupDef = {
  id: string
  kind: 'weapon' | 'ammo' | 'health'
  weaponId?: WeaponId
  ammoType?: AmmoType
  amount?: number
  x: number
  z: number
  heightOffset?: number
  /** Optional label shown on pickup toast. */
  label?: string
}

export const HEALTH_POTION = {
  name: 'Health Potion',
  amount: 35,
  maxCarry: 9,
  accentColor: '#ff527d',
}

export type WeaponHudSnapshot = {
  equipped: WeaponId | null
  owned: WeaponId[]
  katanaCount: number
  mag: Record<WeaponId, number>
  reserve: Record<AmmoType, number>
  healthPotions: number
  healthPotionsMax: number
  reloading: boolean
  reloadProgress: number
  punchCharge: number
  punchCharging: boolean
  aimMode: AimMode
  adsAmount: number
  scoped: boolean
  spread: number
  hitMarker: number
  hitCrit: boolean
  canHonkOnBike: boolean
  toast: { id: number; text: string; accent: string } | null
  nearPickupPrompt: string | null
}

/** Hotbar weapon slots 1–7 (fists are slot 0 / unarmed fallback). */
export const WEAPON_ORDER: WeaponId[] = ['katana', 'pistol', 'shotgun', 'machine-gun', 'sniper', 'crossbow', 'grenade']
export const ALL_WEAPONS: WeaponId[] = ['fists', ...WEAPON_ORDER]

/** Fists combat constants: 3/s rate, least damaging weapon even charged, 5% chance to KO for 3s. */
export const FIST_CHARGED_BONUS_DAMAGE = 6
export const FIST_CHARGE_DELAY_S = 0.14
export const FIST_CHARGE_DURATION_S = 0.72
export const FIST_KNOCKOUT_CHANCE = 0.05
export const FIST_KNOCKOUT_DURATION = 3.0

/** Dual katanas grant 2× attack speed and 1.5× jump height (velocity mult = sqrt(1.5)). */
export const DUAL_KATANA_SPEED_MULT = 2
export const DUAL_KATANA_JUMP_HEIGHT_MULT = 1.5

export const AMMO_SPECS: Record<AmmoType, AmmoSpec> = {
  pistol: {
    type: 'pistol',
    name: '9mm Pistol Ammo',
    shortName: '9mm',
    maxReserve: 120,
    pickupAmount: 24,
    accentColor: '#f0b650',
  },
  shotgun: {
    type: 'shotgun',
    name: '12-Gauge Shotgun Shells',
    shortName: '12ga',
    maxReserve: 48,
    pickupAmount: 12,
    accentColor: '#e8833a',
  },
  rifle: {
    type: 'rifle',
    name: '5.56 Rifle Ammo',
    shortName: '5.56',
    maxReserve: 240,
    pickupAmount: 45,
    accentColor: '#eb6c44',
  },
  sniper: {
    type: 'sniper',
    name: '.308 Sniper Ammo',
    shortName: '.308',
    maxReserve: 45,
    pickupAmount: 8,
    accentColor: '#3ec7a6',
  },
  arrow: {
    type: 'arrow',
    name: 'Crossbow Arrows',
    shortName: 'Arrows',
    maxReserve: 40,
    pickupAmount: 10,
    accentColor: '#b388ff',
  },
  grenade: {
    type: 'grenade',
    name: 'Frag Grenades',
    shortName: 'Frag',
    maxReserve: 12,
    pickupAmount: 2,
    accentColor: '#90d857',
  },
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  fists: {
    id: 'fists',
    slot: 0,
    name: 'Bare Fists',
    shortName: 'Fists',
    kind: 'melee',
    aimMode: 'none',
    ammoType: null,
    damage: 10,
    fireRate: 3,
    automatic: false,
    magSize: 0,
    reloadTime: 0,
    pickupReserve: 0,
    range: 2.35,
    recoilPitch: 0,
    recoilYaw: 0,
    viewKickZ: 0,
    viewKickPitch: 0,
    hipSpread: 0,
    adsSpread: 0,
    adsFov: 68,
    adsSensitivity: 1,
    adsSpeed: 10,
    blastRadius: 0,
    accentColor: '#f5b87a',
  },
  katana: {
    id: 'katana',
    slot: 1,
    name: 'Katana',
    shortName: 'Katana',
    kind: 'melee',
    aimMode: 'none',
    ammoType: null,
    damage: 58,
    fireRate: 1.9,
    automatic: false,
    magSize: 0,
    reloadTime: 0,
    pickupReserve: 0,
    range: 3.1,
    recoilPitch: 0,
    recoilYaw: 0,
    viewKickZ: 0,
    viewKickPitch: 0,
    hipSpread: 0,
    adsSpread: 0,
    adsFov: 68,
    adsSensitivity: 1,
    adsSpeed: 10,
    blastRadius: 0,
    accentColor: '#69c9ff',
  },
  pistol: {
    id: 'pistol',
    slot: 2,
    name: 'Tactical Pistol',
    shortName: 'Pistol',
    kind: 'gun',
    aimMode: 'ads',
    ammoType: 'pistol',
    damage: 26,
    fireRate: 4.6,
    automatic: false,
    magSize: 12,
    reloadTime: 1.35,
    pickupReserve: 24,
    range: 150,
    recoilPitch: 0.022,
    recoilYaw: 0.008,
    viewKickZ: 0.055,
    viewKickPitch: 0.145,
    hipSpread: 0.016,
    adsSpread: 0.0035,
    adsFov: 52,
    adsSensitivity: 0.72,
    adsSpeed: 12,
    blastRadius: 0,
    accentColor: '#f0b650',
  },
  shotgun: {
    id: 'shotgun',
    slot: 3,
    name: 'Pump Shotgun',
    shortName: 'Shotgun',
    kind: 'gun',
    aimMode: 'ads',
    ammoType: 'shotgun',
    damage: 18,
    pellets: 8,
    fireRate: 1.15,
    automatic: false,
    magSize: 6,
    reloadTime: 2.15,
    pickupReserve: 12,
    range: 58,
    recoilPitch: 0.056,
    recoilYaw: 0.019,
    viewKickZ: 0.11,
    viewKickPitch: 0.22,
    hipSpread: 0.075,
    adsSpread: 0.048,
    adsFov: 56,
    adsSensitivity: 0.78,
    adsSpeed: 11,
    blastRadius: 0,
    accentColor: '#e8833a',
  },
  'machine-gun': {
    id: 'machine-gun',
    slot: 4,
    name: 'Machine Gun',
    shortName: 'MG',
    kind: 'gun',
    aimMode: 'ads',
    ammoType: 'rifle',
    damage: 18,
    fireRate: 10.5,
    automatic: true,
    magSize: 30,
    reloadTime: 2.25,
    pickupReserve: 60,
    range: 200,
    recoilPitch: 0.0155,
    recoilYaw: 0.013,
    viewKickZ: 0.044,
    viewKickPitch: 0.075,
    hipSpread: 0.028,
    adsSpread: 0.0075,
    adsFov: 48,
    adsSensitivity: 0.66,
    adsSpeed: 10,
    blastRadius: 0,
    accentColor: '#eb6c44',
  },
  sniper: {
    id: 'sniper',
    slot: 5,
    name: 'Sniper Rifle',
    shortName: 'Sniper',
    kind: 'gun',
    aimMode: 'scope',
    ammoType: 'sniper',
    damage: 118,
    fireRate: 0.72,
    automatic: false,
    magSize: 5,
    reloadTime: 2.85,
    pickupReserve: 10,
    range: 520,
    recoilPitch: 0.068,
    recoilYaw: 0.016,
    viewKickZ: 0.125,
    viewKickPitch: 0.24,
    hipSpread: 0.045,
    adsSpread: 0.0004,
    adsFov: 18,
    adsSensitivity: 0.28,
    adsSpeed: 9,
    blastRadius: 0,
    accentColor: '#3ec7a6',
  },
  crossbow: {
    id: 'crossbow',
    slot: 6,
    name: 'Stealth Crossbow',
    shortName: 'Crossbow',
    kind: 'gun',
    aimMode: 'ads',
    ammoType: 'arrow',
    silent: true,
    damage: 85,
    fireRate: 0.9,
    automatic: false,
    magSize: 1,
    reloadTime: 1.2,
    pickupReserve: 12,
    range: 145,
    recoilPitch: 0.014,
    recoilYaw: 0.004,
    viewKickZ: 0.04,
    viewKickPitch: 0.055,
    hipSpread: 0.009,
    adsSpread: 0.0012,
    adsFov: 44,
    adsSensitivity: 0.62,
    adsSpeed: 12,
    blastRadius: 0,
    accentColor: '#b388ff',
  },
  grenade: {
    id: 'grenade',
    slot: 7,
    name: 'Frag Grenade',
    shortName: 'Grenade',
    kind: 'throwable',
    aimMode: 'arc',
    ammoType: 'grenade',
    damage: 145,
    fireRate: 0.9,
    automatic: false,
    magSize: 0,
    reloadTime: 0,
    pickupReserve: 3,
    range: 45,
    recoilPitch: 0,
    recoilYaw: 0,
    viewKickZ: 0,
    viewKickPitch: 0,
    hipSpread: 0,
    adsSpread: 0,
    adsFov: 64,
    adsSensitivity: 0.9,
    adsSpeed: 9,
    blastRadius: 6.5,
    accentColor: '#90d857',
  },
}

export function pickupAccentColor(def: WorldPickupDef): string {
  if (def.kind === 'health') return HEALTH_POTION.accentColor
  if (def.kind === 'weapon' && def.weaponId) return WEAPON_SPECS[def.weaponId].accentColor
  if (def.ammoType) return AMMO_SPECS[def.ammoType].accentColor
  return '#f0b650'
}

export function pickupDisplayName(def: WorldPickupDef): string {
  if (def.label) return def.label
  if (def.kind === 'health') return HEALTH_POTION.name
  if (def.kind === 'weapon' && def.weaponId) return WEAPON_SPECS[def.weaponId].name
  if (def.ammoType) return AMMO_SPECS[def.ammoType].name
  return 'Supply'
}
