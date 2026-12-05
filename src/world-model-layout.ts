import map from './downtown.json'
import catalog from './world-model-catalog.json'
import sites from './world-model-sites.json'
import { baseballParkingOutline, baseballParkingRoad } from './baseball-parking'
import { bridgeProfile } from './bridges'
import { isCourthouseServiceRoad } from './courthouse-square'
import lidar from './lidar-trees.json'
import { pavedNear } from './paved-ground'
import { terrainHeight } from './terrain'

type Point = number[]
type Road = typeof map.roads[number]
const arterials = new Set(['trunk', 'primary', 'secondary', 'tertiary'])

type Segment = { a: Point; b: Point }
type Model = keyof typeof catalog.assets
type Palette = keyof typeof catalog.palettes
export type AuthoredTree = { x: number; z: number; size: number; leafy: boolean; yaw: number }
export type WorldModel = {
  model: string; position: [number, number, number]; yaw: number; scale: number; range: number
}
const roadTags: Record<string, { highway: string; maxspeed?: string }> = sites.roads
const palettes = catalog.palettes as Record<Palette, Model[]>
const cellSize = 48

function index<T>() {
  const cells = new Map<string, T[]>()
  function visit(minX: number, minZ: number, maxX: number, maxZ: number, each: (key: string) => void) {
    for (let x = Math.floor(minX / cellSize); x <= Math.floor(maxX / cellSize); x++) {
      for (let z = Math.floor(minZ / cellSize); z <= Math.floor(maxZ / cellSize); z++) each(`${x},${z}`)
    }
  }
  return {
    add(item: T, points: Point[], pad = 0) {
      const xs = points.map(([x]) => x)
      const zs = points.map(([, z]) => z)
      visit(Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) + pad, Math.max(...zs) + pad, (key) => {
        const cell = cells.get(key)
        if (cell) cell.push(item)
        else cells.set(key, [item])
      })
    },
    at(x: number, z: number) {
      return cells.get(`${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`) ?? []
    },
  }
}

/** Whether the 2017 lidar survey covers this spot (its trees are then the real ones; nothing is invented there). */
const lidarCovers = (() => {
  const { x0, z0, cell, columns, rows, bits } = lidar.coverage
  const bytes = Uint8Array.from(atob(bits), (c) => c.charCodeAt(0))
  return (x: number, z: number) => {
    const cx = Math.floor((x - x0) / cell), cz = Math.floor((z - z0) / cell)
    if (cx < 0 || cz < 0 || cx >= columns || cz >= rows) return false
    const i = cz * columns + cx
    return ((bytes[i >> 3] >> (i & 7)) & 1) === 1
  }
})()

function sample(seed: number, salt: number) {
  let n = Math.imul(seed ^ Math.imul(salt + 1, 0x9e3779b9), 0x85ebca6b)
  n = Math.imul(n ^ (n >>> 16), 0xc2b2ae35)
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296
}

function ringContains(ring: Point[], x: number, z: number) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j]
    const [bx, bz] = ring[i]
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside
  }
  return inside
}

function project({ a, b }: Segment, x: number, z: number) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / length
  const dz = (b[1] - a[1]) / length
  const t = Math.max(0, Math.min(length, (x - a[0]) * dx + (z - a[1]) * dz))
  const px = a[0] + t * dx
  const pz = a[1] + t * dz
  return { dx, dz, length, t, px, pz, distance: Math.hypot(x - px, z - pz) }
}

function outlineClear(ring: Point[], x: number, z: number, margin: number) {
  if (ringContains(ring, x, z)) return false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i]
    if ((a[0] !== b[0] || a[1] !== b[1]) && project({ a, b }, x, z).distance < margin) return false
  }
  return true
}

export function planWorldModels(authoredTrees: readonly AuthoredTree[] = []) {
  const result: WorldModel[] = []
  const roads = index<Road>()
  const creeks = index<Segment>()
  const paths = index<Segment>()
  const obstacles = index<Point[]>()
  const fixtures = index<{ x: number; z: number; model: Model }>()
  const plants = index<{ x: number; z: number }>()
  const intersections = new Map<string, { at: Point; roads: Road[] }>()
  const reserved = [...sites.keepClear, ...map.areas.map(({ rings }) => rings[0]), baseballParkingOutline]
  for (const ring of reserved) obstacles.add(ring, ring, 8)
  for (const { rings } of map.buildings) obstacles.add(rings[0], rings[0], 8)
  for (const path of sites.paths) paths.add(path, [path.a, path.b], 5)
  for (const creek of map.creeks) creeks.add(creek, [creek.a, creek.b], 44)
  for (const road of map.roads) {
    roads.add(road, [road.a, road.b], 54)
    if (!road.playable || isCourthouseServiceRoad(road.roadId) || roadTags[road.roadId]?.highway === 'service') continue
    for (const at of [road.a, road.b]) {
      const key = at.join(',')
      const entry = intersections.get(key)
      if (entry) entry.roads.push(road)
      else intersections.set(key, { at, roads: [road] })
    }
  }
  const junctions = index<Point>()
  for (const { at, roads: legs } of intersections.values()) {
    if (legs.length >= 3) junctions.add(at, [at], 22)
  }
  const nearestRoad = (x: number, z: number, accept: (road: Road) => boolean) => {
    let closest: { road: Road; distance: number; dx: number; dz: number; px: number; pz: number } | undefined
    for (const road of roads.at(x, z)) {
      if (!accept(road)) continue
      const hit = project(road, x, z)
      if (hit.distance < (closest?.distance ?? Infinity)) closest = { road, ...hit }
    }
    return closest
  }
  const creekDistance = (x: number, z: number) => Math.min(Infinity, ...creeks.at(x, z).map((creek) => project(creek, x, z).distance))
  function clear(x: number, z: number, roadMargin: number, edgeMargin: number) {
    return ringContains(map.boundary, x, z)
      && roads.at(x, z).every((road) => project(road, x, z).distance >= road.width / 2 + roadMargin)
      && obstacles.at(x, z).every((ring) => outlineClear(ring, x, z, edgeMargin))
      && paths.at(x, z).every((path) => project(path, x, z).distance > 0.85 + roadMargin)
      && creekDistance(x, z) > 5.3
      // Never on a parking lot, driveway, sidewalk or pad.
      && !pavedNear(x, z, Math.min(1.2, 0.4 + roadMargin))
  }
  function place(model: Model, x: number, z: number, yaw: number, scale: number, range: number) {
    result.push({ model: catalog.assets[model].model, position: [x, terrainHeight(x, z) - 0.02, z], yaw, scale, range })
  }
  function fixture(model: Model, x: number, z: number, yaw: number, gap: number, range: number) {
    const isLamp = model.startsWith('streetlight')
    if (!clear(x, z, 0.45, 0.55) || fixtures.at(x, z).some((other) => {
      const bothLamps = isLamp && other.model.startsWith('streetlight')
      return Math.hypot(x - other.x, z - other.z) < (bothLamps ? gap : 1.8)
    })) return false
    fixtures.add({ x, z, model }, [[x, z]], 66)
    place(model, x, z, yaw, 1, range)
    return true
  }
  function plant(palette: Palette, x: number, z: number, seed: number, height: number, gap: number, authoredYaw?: number) {
    const pool = palettes[palette]
    const model = pool[Math.floor(sample(seed, 0) * pool.length)]
    const asset = catalog.assets[model]
    const scale = height / asset.height
    const crown = Math.max(asset.width, asset.depth) * scale * 0.36
    if (authoredYaw === undefined && (!clear(x, z, Math.max(0.32, crown * 0.65), Math.max(0.4, crown))
      || plants.at(x, z).some((other) => Math.hypot(x - other.x, z - other.z) < gap)
      || fixtures.at(x, z).some((other) => Math.hypot(x - other.x, z - other.z) < Math.max(1.2, crown)))) return false
    const range = height > 3 ? 220 : height > 1.5 ? 135 : 74
    plants.add({ x, z }, [[x, z]], 14)
    place(model, x, z, authoredYaw ?? sample(seed, 1) * Math.PI * 2, scale, range)
    return true
  }

  /** The model in `palette` whose crown-to-height proportions best match, with a little variety among the closest. */
  function shapedModel(palette: Palette, height: number, crown: number, seed: number) {
    const want = Math.log(Math.max(0.3, (2 * crown) / height))
    const ranked = palettes[palette].map((model) => {
      const { width, depth, height: tall } = catalog.assets[model]
      return { model, misfit: Math.abs(Math.log(Math.max(width, depth) / tall) - want) }
    }).sort((a, b) => a.misfit - b.misfit)
    return ranked[Math.floor(sample(seed, 11) * Math.min(3, ranked.length))].model
  }
  function plantMeasured(x: number, z: number, height: number, crown: number, seed: number) {
    if (!ringContains(map.boundary, x, z)) return false
    const creek = creekDistance(x, z)
    const palette: Palette = creek < 26 ? 'creekTree' : height < 4.5 ? 'yardTree' : 'canopy'
    // Push a trunk that stands in a road out to the verge; a crown may still hang over the street, as real ones do.
    const hit = nearestRoad(x, z, () => true)
    if (hit && hit.distance < hit.road.width / 2 + 0.7) {
      const need = hit.road.width / 2 + 0.7
      if (need - hit.distance > 3.2 || hit.distance < 0.05) return false
      x = hit.px + (x - hit.px) / hit.distance * need
      z = hit.pz + (z - hit.pz) / hit.distance * need
      if (roads.at(x, z).some((road) => project(road, x, z).distance < road.width / 2 + 0.5)) return false
    }
    if (creekDistance(x, z) < 2.6 || pavedNear(x, z, 0.8)) return false
    if (obstacles.at(x, z).some((ring) => !outlineClear(ring, x, z, 0.6))) return false
    if (paths.at(x, z).some((path) => project(path, x, z).distance < 1)) return false
    const gap = Math.max(1.6, crown * 0.5)
    if (plants.at(x, z).some((other) => Math.hypot(x - other.x, z - other.z) < gap)) return false
    if (fixtures.at(x, z).some((other) => Math.hypot(x - other.x, z - other.z) < 1.2)) return false
    const model = shapedModel(palette, height, crown, seed)
    plants.add({ x, z }, [[x, z]], 14)
    place(model, x, z, sample(seed, 1) * Math.PI * 2, height / catalog.assets[model].height, height > 3 ? 200 : 135)
    return true
  }

  // A model faces +Z. Place signs on the right-hand shoulder, facing approaching drivers.
  function approach(model: Model, x: number, z: number, road: Road, dx: number, dz: number, atJunction: boolean) {
    const signal = model === 'traffic-signal-horizontal'
    for (const setback of atJunction ? (signal ? [9, 12, 15] : [6.5, 9, 12]) : [0, 2, 4]) {
      for (const verge of [0.95, 1.65]) {
        const shoulder = road.width / 2 + verge
        // The signal's mast extends in +X. Its face and arm both point correctly on the far-side pole.
        const along = signal ? setback : -setback
        const side = signal ? -shoulder : shoulder
        const px = x + along * dx - side * dz
        const pz = z + along * dz + side * dx
        if (fixture(model, px, pz, Math.atan2(-dx, -dz), 0, signal ? 215 : 115)) return
      }
    }
  }

  const trafficPoints = sites.points.filter(({ kind }) => kind === 'traffic_signals' || kind === 'stop')
  for (const { kind, position: [x, z], direction } of trafficPoints) {
    const signal = kind === 'traffic_signals'
    const model = signal ? 'traffic-signal-horizontal' : 'road-sign-stop'
    const junction = intersections.get(`${x},${z}`)
    if ((signal || direction === 'both') && junction && junction.roads.length >= 3) {
      for (const road of junction.roads) {
        const away = road.a[0] === x && road.a[1] === z ? road.b : road.a
        const length = Math.hypot(away[0] - x, away[1] - z)
        if (length > 1) approach(model, x, z, road, (x - away[0]) / length, (z - away[1]) / length, true)
      }
      continue
    }
    const hit = nearestRoad(x, z, (road) => roadTags[road.roadId]?.highway !== 'service')
    if (!hit || hit.distance > 9) continue
    const side = direction === 'backward' ? -1 : 1
    approach(model, hit.px, hit.pz, hit.road, hit.dx * side, hit.dz * side, signal || direction === 'both')
    if (signal || direction === 'both') approach(model, hit.px, hit.pz, hit.road, -hit.dx * side, -hit.dz * side, true)
  }
  // At unmapped junctions, stop the local approaches where a major road continues through.
  for (const { at: [x, z], roads: legs } of intersections.values()) {
    const through = legs.filter((road) => arterials.has(roadTags[road.roadId]?.highway))
    if (through.length !== 2 || legs.length < 3 || through.some((road) => bridgeProfile(road.roadId))) continue
    if (through[0].name !== through[1].name || trafficPoints.some(({ position: [px, pz] }) => Math.hypot(px - x, pz - z) < 23)) continue
    for (const road of legs) {
      if (roadTags[road.roadId]?.highway !== 'residential') continue
      const away = road.a[0] === x && road.a[1] === z ? road.b : road.a
      const length = Math.hypot(away[0] - x, away[1] - z)
      if (length > 9) approach('road-sign-stop', x, z, road, (x - away[0]) / length, (z - away[1]) / length, true)
    }
  }
  for (const { kind, position: [x, z] } of sites.points) {
    if (kind === 'street_lamp') fixture('streetlight-downtown-double', x, z, 0, 40, 205)
  }

  const speedPosted = new Set<string>()
  const roadRuns = new Map<string, number>()
  for (const road of map.roads) {
    if (!road.playable || bridgeProfile(road.roadId) || isCourthouseServiceRoad(road.roadId) || road.roadId === baseballParkingRoad) continue
    const highway = roadTags[road.roadId]?.highway
    const arterial = arterials.has(highway)
    const residential = highway === 'residential'
    if (!arterial && !residential && !road.park) continue
    const { dx, dz, length } = project(road, road.a[0], road.a[1])
    const start = roadRuns.get(road.roadId) ?? 0
    roadRuns.set(road.roadId, start + length)
    const spacing = arterial ? 65 : road.park ? 54 : 105
    const downtown = Math.abs(road.a[0]) < 174 && road.a[1] > -160 && road.a[1] < 165
    const model = downtown || road.park ? 'streetlight-downtown' : arterial ? 'streetlight-cobra-single' : 'streetlight-cobra-short'
    const speed = roadTags[road.roadId]?.maxspeed
    if ((speed === '25 mph' || speed === '30 mph') && !speedPosted.has(road.roadId) && length >= 16) {
      const distance = Math.min(length / 2, 24)
      const shoulder = road.width / 2 + 1.5
      const x = road.a[0] + dx * distance - dz * shoulder
      const z = road.a[1] + dz * distance + dx * shoulder
      if (fixture(speed === '25 mph' ? 'road-sign-speed-limit-25' : 'road-sign-speed-limit-30', x, z, Math.atan2(-dx, -dz), 0, 115)) {
        speedPosted.add(road.roadId)
      }
    }
    const phase = 10 + 18 * sample(Number(road.roadId) || 37, 19)
    for (let step = Math.max(0, Math.ceil((start - phase) / spacing)); phase + step * spacing < start + length; step++) {
      const distance = phase + step * spacing - start
      const side = step % 2 === 0 ? 1 : -1
      const shoulder = road.width / 2 + (downtown ? 1.25 : 1.03)
      const x = road.a[0] + dx * distance - side * dz * shoulder
      const z = road.a[1] + dz * distance + side * dx * shoulder
      if (junctions.at(x, z).some(([jx, jz]) => Math.hypot(x - jx, z - jz) < (arterial ? 9 : 6))) continue
      fixture(model, x, z, Math.atan2(side * dx, side * dz), downtown ? 28 : 43, 205)
    }
  }

  for (const { x, z, size, leafy, yaw } of authoredTrees) {
    plant(leafy ? (creekDistance(x, z) < 28 ? 'creekTree' : 'canopy') : 'bareTree',
      x, z, Math.round(x * 131 + z * 2039), size * (leafy ? 4.8 : 4.25), 0, yaw)
  }
  for (const { kind, position: [x, z] } of sites.points) {
    const seed = Math.round(x * 131 + z * 2039)
    if (kind === 'tree') plant('canopy', x, z, seed, 5.5 + sample(seed, 2) * 4, 4)
    if (kind === 'shrub') plant('shrub', x, z, seed, 0.65 + sample(seed, 2) * 0.6, 1)
  }

  // Real trees, measured from lidar: each gets the library tree closest to its measured shape (crown width against
  // height), scaled to its measured height. A trunk that lands on a road is nudged off it; one on a building, a
  // pavement, a sports field or in the creek is left out.
  const measured = lidar.trees
  for (let i = 0; i + 3 < measured.length; i += 4) {
    const [x, z, height, crown] = [measured[i], measured[i + 1], measured[i + 2], measured[i + 3]]
    plantMeasured(x, z, height, crown, Math.round(x * 131 + z * 2039))
  }

  // Place foundation plants to either side of an inferred front walk, and small trees farther into the yard.
  for (const building of map.buildings) {
    const [x, z] = building.center
    if (building.courthouse || building.landmark || !ringContains(map.boundary, x, z)) continue
    const [ring] = building.rings
    const hit = nearestRoad(x, z, (road) => road.playable && (road.width > 4 || road.park))
    if (!hit || hit.distance < 6.5 || hit.distance > 44) continue
    const fx = (hit.px - x) / hit.distance, fz = (hit.pz - z) / hit.distance
    const front = Math.max(...ring.map(([px, pz]) => (px - x) * fx + (pz - z) * fz))
    const half = Math.max(...ring.map(([px, pz]) => Math.abs((px - x) * fz - (pz - z) * fx)))
    if (front < 2.4 || front > 13 || half < 2.8 || half > 13 || hit.distance - front < hit.road.width / 2 + 2.7) continue
    const seed = Number(building.buildingId)
    const landscaping = sample(seed, 2)
    if (landscaping < 0.24) continue
    for (const side of [-1, 1]) {
      const offset = side * Math.min(half * 0.67, 5.6)
      const px = x + fx * (front + 1.5) + fz * offset
      const pz = z + fz * (front + 1.5) - fx * offset
      const flower = sample(seed, side + 6) < 0.34
      plant(flower ? 'flower' : 'shrub', px, pz, seed + side, flower ? 0.49 : 0.72 + landscaping * 0.5, 1.35)
    }
    const side = sample(seed, 8) > 0.5 ? 1 : -1
    // Where the lidar reaches, the real trees are already planted.
    if (!lidarCovers(x, z) && landscaping > 0.3) {
      plant('yardTree', x + fz * side * (half + 3.2), z - fx * side * (half + 3.2),
        seed, 3.2 + sample(seed, 9) * 3.4, 6.8)
    }
    if (!hit.road.corridor && !hit.road.park && landscaping > 0.86) {
      const reach = hit.distance - hit.road.width / 2 - 1.4
      fixture('street-furniture-mailbox-residential', x + fx * reach - fz * side * 2.4,
        z + fz * reach + fx * side * 2.4, Math.atan2(fx, fz), 0, 75)
    }
  }

  // Beyond the lidar survey, jittered terrain samples cover neighborhoods and the outskirts, with denser growth
  // beside Indian Creek.
  const [[west, east], [north, south]] = map.bounds
  const spacing = 22
  for (let x = west; x < east; x += spacing) {
    for (let z = north; z < south; z += spacing) {
      const seed = Math.imul(x, 19349663) ^ Math.imul(z, 73856093)
      const px = x + spacing * sample(seed, 3), pz = z + spacing * sample(seed, 4)
      const creek = creekDistance(px, pz)
      const nearRoad = nearestRoad(px, pz, (road) => road.width > 4)?.distance ?? Infinity
      const park = px > -1730 && px < -970 && pz > 330 && pz < 735
      const plaza = px > -42 && px < 67 && pz > -75 && pz < 25
      if (lidarCovers(px, pz)) continue
      if (plaza || sample(seed, 5) > (creek < 35 || park ? 0.93 : nearRoad < 38 ? 0.85 : 0.55)) continue
      const range = 5.4 + sample(seed, 6) * (creek < 36 ? 6.5 : 5.1)
      if (!plant(creek < 36 ? 'creekTree' : 'canopy', px, pz, seed, range, 9)) continue
      if (sample(seed, 7) < (park || creek < 36 ? 0.76 : 0.38)) {
        const angle = sample(seed, 8) * Math.PI * 2
        const palette = (park || nearRoad < 24) && sample(seed, 9) < 0.36 ? 'flower' : 'shrub'
        plant(palette, px + Math.sin(angle) * 4.6, pz + Math.cos(angle) * 4.6, seed + 29, palette === 'flower' ? 0.53 : 0.78, 2.6)
      }
    }
  }
  return result
}
