import { Color } from 'three'
import style from './building-style.json'

// Per-building look for the generic footprints. `building-style.json` is generated from lidar and photo
// specs by the facade-lab tool; anything missing there gets a stable default so the town is never gray.
type Entry = { h?: number; wall?: string; roof?: string; shape?: string; fw?: number; fd?: number; fl?: number; src: string }
const entries = (style as { buildings: Record<string, Entry> }).buildings

const walls = ['#cfc6b0', '#d8d0bd', '#bcae94', '#a9755a', '#b9b2a2', '#9da597', '#dcd6c8', '#8f7664', '#c7bda8', '#b7a48a']
const roofs = ['#6b5648', '#585a5c', '#7a4f3f', '#4d4f50', '#8a8378', '#5f625d']

// Stable pseudo-random pick from a building id, so a building keeps its look between runs.
function hash(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return h >>> 0
}

export type BuildingLook = { height?: number; wall: Color; roof: Color; source: string; shape?: string; frontWindows?: number; frontDoors?: number; floors?: number }

export function buildingLook(id: string): BuildingLook {
  const entry = entries[id]
  const h = hash(id)
  const wall = entry?.wall ?? walls[h % walls.length]
  const roof = entry?.roof ?? roofs[(h >>> 8) % roofs.length]
  const height = entry?.h == null ? undefined : Math.min(40, Math.max(2.4, entry.h))
  return { height, wall: new Color(wall), roof: new Color(roof), source: entry?.src ?? 'default',
    shape: entry?.shape, frontWindows: entry?.fw, frontDoors: entry?.fd, floors: entry?.fl }
}
