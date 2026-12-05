import { centralHouseApproach } from './central-avenue-house'
import { isCourthouseServiceRoad } from './courthouse-square'
import data from './downtown.json'
import { dairyQueenEntrance } from './storefronts'
import type { AmmoType, WeaponId, WorldPickupDef } from './weapons'

type BBox = { minX: number; maxX: number; minZ: number; maxZ: number; rings: number[][][] }

function pointInRing(x: number, z: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const zi = ring[i][1]
    const xj = ring[j][0]
    const zj = ring[j][1]
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function pointToSegDistSq(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const lenSq = dx * dx + dz * dz
  if (lenSq < 1e-8) return (x - ax) * (x - ax) + (z - az) * (z - az)
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq))
  const px = ax + dx * t
  const pz = az + dz * t
  return (x - px) * (x - px) + (z - pz) * (z - pz)
}

const buildingBoxes: BBox[] = data.buildings.map((b) => {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const ring of b.rings) {
    for (const pt of ring) {
      if (pt[0] < minX) minX = pt[0]
      if (pt[0] > maxX) maxX = pt[0]
      if (pt[1] < minZ) minZ = pt[1]
      if (pt[1] > maxZ) maxZ = pt[1]
    }
  }
  return { minX: minX - 1.8, maxX: maxX + 1.8, minZ: minZ - 1.8, maxZ: maxZ + 1.8, rings: b.rings }
})

const playableRoads = data.roads.filter((r) => {
  if (!r.playable || isCourthouseServiceRoad(r.roadId)) return false
  return Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) >= 4.5
})

function isInsideOrNearBuilding(x: number, z: number): boolean {
  const padSq = 1.65 * 1.65
  for (const b of buildingBoxes) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue
    for (const ring of b.rings) {
      if (pointInRing(x, z, ring)) return true
      for (let i = 0; i < ring.length - 1; i++) {
        if (pointToSegDistSq(x, z, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]) < padSq) {
          return true
        }
      }
    }
  }
  return false
}

function isNearCreek(x: number, z: number): boolean {
  const minSq = 5.5 * 5.5
  for (const c of data.creeks) {
    if (pointToSegDistSq(x, z, c.a[0], c.a[1], c.b[0], c.b[1]) < minSq) return true
  }
  return false
}

function isInsidePlayableBoundary(x: number, z: number): boolean {
  if (!pointInRing(x, z, data.boundary)) return false
  const marginSq = 14 * 14
  for (let i = 0; i < data.boundary.length - 1; i++) {
    const a = data.boundary[i]
    const b = data.boundary[i + 1]
    if (pointToSegDistSq(x, z, a[0], a[1], b[0], b[1]) < marginSq) return false
  }
  return true
}


export const PICKUP_SEED = 1205
export const PICKUP_LAYOUT_VERSION = 2

type Point = { x: number; z: number }
type Kind = WorldPickupDef['kind']
type Road = typeof playableRoads[number]
type Loot =
  | { kind: 'weapon'; weaponId: WeaponId }
  | { kind: 'ammo'; ammoType: AmmoType; amount?: number }
  | { kind: 'health' }

export type PickupPlacement = WorldPickupDef & {
  groundY: number
  region: string
  placement: 'fixed' | 'contextual' | 'exploration' | 'surprise'
  restockSeconds?: number
}

export type PickupManifest = {
  version: number
  seed: number
  placements: PickupPlacement[]
  shortages: string[]
  rejected: Record<string, number>
}

export type PickupValidator = (point: Point, approach: Point) => number | string

const [dqX, dqZ] = dairyQueenEntrance
const [houseX, houseZ] = centralHouseApproach
const fixed: Array<Loot & Point & { id: string; region: string }> = [
  { id: 'starter-pistol', region: 'dairy-queen', kind: 'weapon', weaponId: 'pistol', x: dqX - 1.2, z: dqZ + 5.3 },
  { id: 'starter-crossbow', region: 'dairy-queen', kind: 'weapon', weaponId: 'crossbow', x: dqX + 3.2, z: dqZ + 4.8 },
  { id: 'starter-arrows', region: 'dairy-queen', kind: 'ammo', ammoType: 'arrow', x: dqX + 6.5, z: dqZ + 3.5 },
  { id: 'starter-ammo', region: 'dairy-queen', kind: 'ammo', ammoType: 'pistol', x: dqX - 8.3, z: dqZ + 7.0 },
  { id: 'health-dairy-queen', region: 'dairy-queen', kind: 'health', x: dqX + 7, z: dqZ + 7.6 },
  { id: 'shotgun-courthouse', region: 'courthouse', kind: 'weapon', weaponId: 'shotgun', x: -34.5, z: 38.0 },
  { id: 'shotgun-ammo-courthouse', region: 'courthouse', kind: 'ammo', ammoType: 'shotgun', x: -37.5, z: 34.0 },
  { id: 'health-courthouse', region: 'courthouse', kind: 'health', x: -37.5, z: 55.5 },
  { id: 'courthouse-ammo', region: 'courthouse', kind: 'ammo', ammoType: 'pistol', x: -37.5, z: 45.5 },
  { id: 'katana-courthouse', region: 'courthouse', kind: 'weapon', weaponId: 'katana', x: -33, z: -5.5 },
  { id: 'health-stripes', region: 'west-central', kind: 'health', x: -893, z: 15 },
  { id: 'health-city-park', region: 'city-park', kind: 'health', x: -1210, z: 621 },
  { id: 'health-east-central', region: 'east-central', kind: 'health', x: 1440, z: 18 },
  { id: 'east-central-ammo', region: 'east-central', kind: 'ammo', ammoType: 'pistol', x: houseX + 4.2, z: houseZ + 0.7 },
  { id: 'katana-city-park', region: 'city-park', kind: 'weapon', weaponId: 'katana', x: -1201.5, z: 626.5 },
]

type Region = {
  id: string
  x: number
  z: number
  radius: number
  weapons: readonly WeaponId[]
  ammo: Partial<Record<AmmoType, number>>
  health: number
}
const regions: Region[] = [
  { id: 'dairy-queen', x: dqX, z: dqZ, radius: 150, weapons: ['shotgun'], ammo: { pistol: 2, shotgun: 2, arrow: 2 }, health: 1 },
  { id: 'courthouse', x: 0, z: 28, radius: 200, weapons: ['crossbow'], ammo: { pistol: 3, shotgun: 2, arrow: 2, grenade: 1 }, health: 1 },
  { id: 'west-central', x: -894, z: 11, radius: 230, weapons: ['machine-gun', 'shotgun'], ammo: { pistol: 2, shotgun: 2, rifle: 3, arrow: 1, grenade: 1 }, health: 2 },
  { id: 'city-park', x: -1215, z: 620, radius: 205, weapons: ['sniper', 'crossbow'], ammo: { pistol: 1, sniper: 3, arrow: 3 }, health: 1 },
  { id: 'east-central', x: houseX - 126, z: houseZ, radius: 195, weapons: ['machine-gun', 'shotgun'], ammo: { pistol: 3, shotgun: 2, rifle: 3, sniper: 1, arrow: 2, grenade: 1 }, health: 2 },
]

const restockSeconds: Partial<Record<Kind, number>> = { ammo: 180, health: 120 }
const modes: ReadonlyArray<PickupPlacement['placement']> = [
  'contextual', 'contextual', 'contextual', 'contextual', 'contextual',
  'contextual', 'contextual', 'exploration', 'exploration', 'surprise',
]

function seededRandom(seed: number) {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let x = Math.imul(state ^ (state >>> 15), state | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

function closestPointOnRoad(point: Point, road: Road) {
  const [x, z] = road.a
  const dx = road.b[0] - x
  const dz = road.b[1] - z
  const fraction = Math.max(0, Math.min(1, ((point.x - x) * dx + (point.z - z) * dz) / (dx * dx + dz * dz)))
  return { x: x + dx * fraction, z: z + dz * fraction }
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

export function generatePickupManifest(validate: PickupValidator, seed = PICKUP_SEED): PickupManifest {
  const placements: PickupPlacement[] = []
  const shortages: string[] = []
  const rejected: Record<string, number> = {}
  const random = seededRandom(seed)

  function accept(loot: WorldPickupDef, region: string, placement: PickupPlacement['placement'], approach: Point) {
    let result: number | string
    if (!isInsidePlayableBoundary(loot.x, loot.z)) result = 'boundary'
    else if (isNearCreek(loot.x, loot.z)) result = 'creek'
    else if (isInsideOrNearBuilding(loot.x, loot.z)) result = 'building footprint'
    else if (placements.some((other) => distance(loot, other) < (placement === 'fixed' ? 3.6 : 18))) result = 'pickup spacing'
    else result = validate(loot, approach)

    if (typeof result === 'string') {
      rejected[result] = (rejected[result] ?? 0) + 1
      return false
    }
    placements.push({ ...loot, region, placement, groundY: result, restockSeconds: restockSeconds[loot.kind] })
    return true
  }

  for (const { region, ...loot } of fixed) {
    const nearest = playableRoads.map((road) => closestPointOnRoad(loot, road))
      .sort((a, b) => distance(a, loot) - distance(b, loot))
    if (!accept(loot, region, 'fixed', nearest[0])) shortages.push(loot.id)
  }

  for (const region of regions) {
    const roads = playableRoads.filter((road) => !road.divided && distance(region, closestPointOnRoad(region, road)) < region.radius)
    const loot: Loot[] = [
      ...region.weapons.map((weaponId): Loot => ({ kind: 'weapon', weaponId })),
      ...(Object.entries(region.ammo) as Array<[AmmoType, number]>).flatMap(([ammoType, count]) =>
        Array.from({ length: count }, (): Loot => ({ kind: 'ammo', ammoType }))),
      ...Array.from({ length: region.health }, (): Loot => ({ kind: 'health' })),
    ]
    for (const [slot, item] of loot.entries()) {
      const mode = modes[Math.floor(random() * modes.length)]
      const preferred = roads.filter((road) => {
        if (mode === 'surprise') return true
        if (mode === 'exploration' || item.kind === 'weapon') return !road.corridor
        return region.id === 'city-park' ? road.park : road.corridor || !road.name
      })
      const id = `pickup-${PICKUP_LAYOUT_VERSION}-${seed}-${region.id}-${slot}`
      let placed = false
      for (let attempt = 0; attempt < 56 && roads.length && !placed; attempt++) {
        const candidates = attempt < 36 && preferred.length ? preferred : roads
        const road = candidates[Math.floor(random() * candidates.length)]
        const [ax, az] = road.a
        const dx = road.b[0] - ax
        const dz = road.b[1] - az
        const length = Math.hypot(dx, dz)
        const fraction = 0.12 + random() * 0.76
        const approach = { x: ax + dx * fraction, z: az + dz * fraction }
        const side = random() < 0.5 ? -1 : 1
        const offset = (road.width / 2 + (mode === 'exploration' ? 6 : 2.5) + random() * 5.0) * side
        const point = { x: approach.x - dz / length * offset, z: approach.z + dx / length * offset }
        if (distance(point, region) > region.radius) continue
        if (playableRoads.some((other) => distance(point, closestPointOnRoad(point, other)) < other.width / 2 + 0.6)) continue
        placed = accept({ id, ...item, ...point }, region.id, mode, approach)
      }
      if (!placed) shortages.push(`${region.id}: ${item.kind} slot ${slot + 1}`)
    }
  }

  return { version: PICKUP_LAYOUT_VERSION, seed, placements, shortages, rejected }
}
