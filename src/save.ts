import type { Appearance } from './appearance'
import { normalizeAppearance } from './appearance'
import type { Waypoint } from './waypoint-route'

const SAVE_KEY = 'reindeer-trophy-hunter:save'
const SAVE_VERSION = 1
export const markerNameLimit = 48

export type MapMarker = Waypoint & { id: number; name: string }

export type GameSave = {
  version: typeof SAVE_VERSION
  memoryIds: string[]
  mapMarkers: MapMarker[]
  /** Saved looks of placed vehicles by instance id. Optional in old saves. An empty `zones` means factory paint. */
  vehicleAppearance: Record<string, Appearance>
}

export function loadVehicleAppearance(value: unknown): Record<string, Appearance> {
  const out: Record<string, Appearance> = {}
  if (!value || typeof value !== 'object') return out
  for (const [id, look] of Object.entries(value)) {
    if (!look || typeof look !== 'object' || !('zones' in look)) continue
    out[id] = normalizeAppearance(look) ?? { zones: {} }
  }
  return out
}

function loadMapMarkers(value: unknown): MapMarker[] {
  if (!Array.isArray(value)) return []
  const markers = new Map<number, MapMarker>()
  for (const item of value as unknown[]) {
    if (!item || typeof item !== 'object' || !('id' in item) || !('x' in item) || !('z' in item) || !('name' in item)) continue
    const { id, x, z, name } = item
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 ||
      typeof x !== 'number' || !Number.isFinite(x) || typeof z !== 'number' || !Number.isFinite(z) ||
      typeof name !== 'string') continue
    const label = name.trim().slice(0, markerNameLimit)
    if (label) markers.set(id, { id, x, z, name: label })
  }
  return [...markers.values()]
}

export function loadSave(): GameSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const save: unknown = raw ? JSON.parse(raw) : null
    if (
      save && typeof save === 'object' && 'version' in save && save.version === SAVE_VERSION &&
      'memoryIds' in save && Array.isArray(save.memoryIds) &&
      save.memoryIds.every((id): id is string => typeof id === 'string')
    ) {
      return {
        version: SAVE_VERSION,
        memoryIds: [...new Set(save.memoryIds)],
        mapMarkers: loadMapMarkers('mapMarkers' in save ? save.mapMarkers : undefined),
        vehicleAppearance: loadVehicleAppearance('vehicleAppearance' in save ? save.vehicleAppearance : undefined),
      }
    }
  } catch {
    // The game can run when storage is blocked or the save is unreadable.
  }
  return { version: SAVE_VERSION, memoryIds: [], mapMarkers: [], vehicleAppearance: {} }
}

/** Vehicle looks are owned by `setVehicleAppearance`, so a stale in-memory save never overwrites them. */
export function writeSave(save: GameSave, ownVehicles = false): boolean {
  try {
    const stored = ownVehicles ? save.vehicleAppearance : loadSave().vehicleAppearance
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...save, vehicleAppearance: stored }))
    return true
  } catch {
    return false
  }
}
