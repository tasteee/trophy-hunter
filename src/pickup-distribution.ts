import { centralHouseApproach, isCentralHouse } from './central-avenue-house'
import { isCourthouseServiceRoad } from './courthouse-square'
import data from './downtown.json'
import { dairyQueenEntrance, replacesStorefrontFootprint } from './storefronts'
import { isPoolBuilding } from './city-pool-layout'
import { hasReferenceBuilding } from './east-central-storefronts'
import { modeledParkBuildings } from './park-details'
import { hasModeledFrontage } from './square-frontages'
import { terrainHeight } from './terrain'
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

  /** Loot inside a building. The kit house floor is not in the physics world until the house is built, so it is not probed. */
  function acceptIndoor(loot: WorldPickupDef, region: string, floorY: number) {
    const reject = (reason: string) => { rejected[reason] = (rejected[reason] ?? 0) + 1; return false }
    if (!isInsidePlayableBoundary(loot.x, loot.z)) return reject('boundary')
    if (isNearCreek(loot.x, loot.z)) return reject('creek')
    if (placements.some((other) => distance(loot, other) < 9)) return reject('pickup spacing')
    placements.push({ ...loot, region, placement: 'surprise', groundY: floorY, restockSeconds: restockSeconds[loot.kind] })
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

  scatterTownLoot(seed, random, accept, acceptIndoor, shortages)

  return { version: PICKUP_LAYOUT_VERSION, seed, placements, shortages, rejected }
}

// ---- Loot across the whole town: indoors, in yards, parking lots and the park ------------------------------------

type Site = 'indoor' | 'yard' | 'lot' | 'park'
/** How many of each, and what share of them are weapons / health (the rest is ammo). */
const scatterPlan: Record<Site, { count: number; weapon: number; health: number }> = {
  indoor: { count: 80, weapon: 0.3, health: 0.22 },
  yard: { count: 80, weapon: 0.2, health: 0.2 },
  lot: { count: 45, weapon: 0.25, health: 0.2 },
  park: { count: 45, weapon: 0.2, health: 0.2 },
}
const scatterWeapons: Array<[WeaponId, number]> = [['pistol', 3], ['shotgun', 3], ['machine-gun', 2], ['sniper', 1.2], ['crossbow', 2], ['katana', 0.8]]
const scatterAmmo: Array<[AmmoType, number]> = [['pistol', 4], ['shotgun', 3], ['rifle', 3], ['sniper', 1.4], ['arrow', 2], ['grenade', 1.2]]
const cityPark = { x: -1215, z: 620, radius: 200 }

function weighted<T>(table: Array<[T, number]>, random: () => number): T {
  let roll = random() * table.reduce((sum, [, w]) => sum + w, 0)
  for (const [item, w] of table) { roll -= w; if (roll <= 0) return item }
  return table[table.length - 1][0]
}

function ringArea(ring: number[][]) {
  let sum = 0
  for (let i = 0; i < ring.length - 1; i++) sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return Math.abs(sum) / 2
}

function distanceToRing(x: number, z: number, ring: number[][]) {
  let best = Infinity
  for (let i = 0; i < ring.length - 1; i++) {
    best = Math.min(best, pointToSegDistSq(x, z, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]))
  }
  return Math.sqrt(best)
}

let townBuildingCache: Array<(typeof data.buildings)[number] & { area: number }> | undefined
/** Ordinary buildings: not a hand-built landmark, big enough to walk into. */
function townBuildings() {
  return townBuildingCache ??= data.buildings.filter((b) => {
    if (b.landmark || b.courthouse) return false
    if (hasReferenceBuilding(b.buildingId) || modeledParkBuildings.has(b.buildingId)) return false
    if (isCentralHouse(b.center) || isPoolBuilding(b.center) || replacesStorefrontFootprint(b.center) || hasModeledFrontage(b.center)) return false
    const area = ringArea(b.rings[0])
    return area >= 35 && area <= 4000
  }).map((b) => ({ ...b, area: ringArea(b.rings[0]) }))
}

/** Where a kit house's floor sits (see downtown.ts: the high side of the lot, not the lowest corner). */
function floorOf(ring: number[][], center: number[]) {
  const samples = [...ring.map(([x, z]) => terrainHeight(x, z)), terrainHeight(center[0], center[1])].sort((a, b) => a - b)
  return samples[Math.floor((samples.length - 1) * 0.75)]
}

function scatterTownLoot(
  seed: number, random: () => number,
  accept: (loot: WorldPickupDef, region: string, placement: PickupPlacement['placement'], approach: Point) => boolean,
  acceptIndoor: (loot: WorldPickupDef, region: string, floorY: number) => boolean, shortages: string[],
) {
  const buildings = townBuildings()
  const big = buildings.filter((b) => b.area >= 250)
  const houses = buildings.filter((b) => b.area < 250 || b.height <= 7)
  const nearestRoadPoint = (point: Point) => playableRoads.map((road) => closestPointOnRoad(point, road))
    .sort((a, b) => distance(a, point) - distance(b, point))[0]
  const pick = (site: Site): Loot => {
    const plan = scatterPlan[site]
    const roll = random()
    if (roll < plan.weapon) return { kind: 'weapon', weaponId: weighted(scatterWeapons, random) }
    if (roll < plan.weapon + plan.health) return { kind: 'health' }
    return { kind: 'ammo', ammoType: weighted(scatterAmmo, random) }
  }
  const onRoad = (point: Point) => playableRoads.some((road) => distance(point, closestPointOnRoad(point, road)) < road.width / 2 + 0.6)

  for (const site of Object.keys(scatterPlan) as Site[]) {
    const wanted = scatterPlan[site].count
    let made = 0
    for (let attempt = 0; attempt < wanted * 40 && made < wanted; attempt++) {
      const id = `pickup-${PICKUP_LAYOUT_VERSION}-${seed}-${site}-${made}`
      const item = pick(site)
      if (site === 'indoor') {
        const b = buildings[Math.floor(random() * buildings.length)]
        const ring = b.rings[0]
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
        for (const [x, z] of ring) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z) }
        const x = minX + random() * (maxX - minX), z = minZ + random() * (maxZ - minZ)
        if (!pointInRing(x, z, ring) || distanceToRing(x, z, ring) < 1.6) continue
        if (acceptIndoor({ id, ...item, x, z }, 'town-indoor', floorOf(ring, b.center))) made++
        continue
      }
      let point: Point
      if (site === 'park') {
        const angle = random() * Math.PI * 2, r = Math.sqrt(random()) * cityPark.radius
        point = { x: cityPark.x + Math.cos(angle) * r, z: cityPark.z + Math.sin(angle) * r }
        if (onRoad(point)) continue
      } else {
        const pool = site === 'lot' ? big : houses
        if (!pool.length) continue
        const b = pool[Math.floor(random() * pool.length)]
        const ring = b.rings[0]
        const i = Math.floor(random() * (ring.length - 1))
        const [ax, az] = ring[i], [bx, bz] = ring[i + 1]
        const length = Math.hypot(bx - ax, bz - az)
        if (length < 4) continue
        const along = 0.2 + random() * 0.6
        let nx = -(bz - az) / length, nz = (bx - ax) / length
        const mx = ax + (bx - ax) * along, mz = az + (bz - az) * along
        if (pointInRing(mx + nx * 0.5, mz + nz * 0.5, ring)) { nx = -nx; nz = -nz }
        const out = site === 'lot' ? 6 + random() * 9 : 2.8 + random() * 4.5
        point = { x: mx + nx * out, z: mz + nz * out }
        if (onRoad(point)) continue
      }
      if (accept({ id, ...item, ...point }, `town-${site}`, site === 'park' ? 'exploration' : 'contextual', nearestRoadPoint(point))) made++
    }
    if (made < wanted) shortages.push(`town-${site}: ${wanted - made} of ${wanted} unfilled`)
  }
}
