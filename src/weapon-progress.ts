import { ALL_WEAPONS, AMMO_SPECS, HEALTH_POTION, WEAPON_SPECS } from './weapons'
import type { AmmoType, WeaponId } from './weapons'

const weaponProgressKey = 'reindeer-trophy-hunter:pickup-progress'
const progressVersion = 1

export type WeaponProgress = {
  owned: WeaponId[]
  katanaCount: number
  equipped: WeaponId
  mag: Record<WeaponId, number>
  reserve: Record<AmmoType, number>
  healthPotions: number
  /** null marks a one-time placement. Restocking supplies carry an absolute timestamp. */
  collected: Record<string, number | null>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function count(value: unknown, max: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0
}

export function loadWeaponProgress(): WeaponProgress {
  let raw: unknown
  try {
    raw = JSON.parse(localStorage.getItem(weaponProgressKey) ?? 'null')
  } catch {
    // Storage may be unavailable or contain an unreadable save.
  }
  const progress = isRecord(raw) && raw.version === progressVersion ? raw : {}
  const savedOwned = progress.owned
  const owned = ALL_WEAPONS.filter((id) => id !== 'fists' && Array.isArray(savedOwned) && savedOwned.includes(id))
  const savedMag = isRecord(progress.mag) ? progress.mag : {}
  const savedReserve = isRecord(progress.reserve) ? progress.reserve : {}
  const now = Date.now()
  const collected = Object.fromEntries(Object.entries(isRecord(progress.collected) ? progress.collected : {})
    .filter((entry): entry is [string, number | null] => {
      const time = entry[1]
      return time === null || (typeof time === 'number' && Number.isFinite(time) && time > now)
    }))

  return {
    owned,
    katanaCount: owned.includes('katana') ? Math.max(1, count(progress.katanaCount, 2)) : 0,
    equipped: owned.find((id) => id === progress.equipped) ?? 'fists',
    mag: Object.fromEntries(ALL_WEAPONS.map((id) => [id, count(savedMag[id], WEAPON_SPECS[id].magSize)])) as Record<WeaponId, number>,
    reserve: Object.fromEntries(Object.entries(AMMO_SPECS).map(([id, spec]) =>
      [id, count(savedReserve[id], spec.maxReserve)])) as Record<AmmoType, number>,
    healthPotions: count(progress.healthPotions, HEALTH_POTION.maxCarry),
    collected,
  }
}

export function writeWeaponProgress(progress: WeaponProgress) {
  try {
    localStorage.setItem(weaponProgressKey, JSON.stringify({ version: progressVersion, ...progress }))
  } catch {
    // The in-memory run remains usable with storage disabled.
  }
}
