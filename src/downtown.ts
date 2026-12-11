import {
  BufferGeometry, DataTexture, ExtrudeGeometry, Float32BufferAttribute, Group, LinearMipmapLinearFilter, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Path, Raycaster, RepeatWrapping, Shape, ShapeGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import data from './downtown.json'
import { baseballParking, baseballParkingRoad, gravelOffset } from './baseball-parking'
import { bridgeProfile, concreteDeck, hasConcreteDeck, splitOverpass } from './bridges'
import { buildCentralHouse, isCentralHouse } from './central-avenue-house'
import { buildingLook } from './building-style'
import { buildKitBuilding, type KitSpec } from './kit/kit-building'
import { useBuildingPatterns } from './kit/materials'
import type { BoxMesh } from './kit/house-render'
import { attachDoorLeaf, buildStaticDoors, placeHouseModel } from './kit/house-models'
import { shopDoors } from './shop-doors'
import { buildWorldModels } from './world-models'
import { buildCityPool } from './city-pool'
import { isPoolBuilding } from './city-pool-layout'
import { buildCourthouseSquare, courthouseParking, isCourthouseServiceRoad, squareFootprint } from './courthouse-square'
import { buildReferenceBuildings, hasReferenceBuilding } from './east-central-storefronts'
import { buildParkDetails, isParkCreek, modeledParkBuildings } from './park-details'
import { buildParkEntrance } from './park-entrance'
import { markPavedGeometry } from './paved-ground'
import { planRoadEnds } from './road-junctions'
import { roadRibbon } from './road-ribbon'
import { applyGroundShading } from './ground-shading'
import { pitchedRoofParts, ridgeRise, roofGeometry } from './lod-roofs'
import { hasModeledFrontage } from './square-frontages'
import { buildStorefronts, replacesStorefrontFootprint } from './storefronts'
import { creekLevels, terrainHeight, terrainMeshes } from './terrain'
import type { GamePalette } from './game-palette'
import { flatSantaRoofAnchors, modeledSantaRoofs, type SantaRoof } from './santa-roofs'
import type { LurkerRoof } from './lurking-creatures'

type Point = number[]
type Batch = 'roads' | 'markings' | 'gravel' | 'parkingPaint' | 'concrete' | 'buildings' | 'parkField' | 'creek' | 'parkCreek' | 'creekBank'
type Chunk = {
  x: number
  z: number
  corridor: boolean
  group: Group
  parts: Record<Batch, BufferGeometry[]>
  kitJobs: KitJob[]
  kit?: Mesh
  glow?: Mesh
  boxes?: Mesh
  doors?: Group[]
  /** Library furniture standing in the houses of this chunk. */
  models?: Group[]
}
/** A swinging house door. `open` is the player's choice; `current` is the animated swing (0 closed, 1 open). */
export type Door = { group: Group; angle: number; open: boolean; current: number; pivot: Vector3; collision: ColliderGeometry; collider?: unknown }
type KitJob = { id: string; ring: [number, number][]; baseY: number; groundY: number; topY: number; wall: string; roof: string; seed: number; spec?: KitSpec }
type ColliderGeometry = { vertices: Float32Array; indices: Uint32Array }

const chunkSize = 48
const corridorHalfWidth = 112
const detailRadius = 145
const lowDetailRadius = 120
const lowCorridorRadius = 580
const kitRadius = 80
const batches: Batch[] = ['roads', 'markings', 'gravel', 'parkingPaint', 'concrete', 'buildings', 'parkField', 'creek', 'parkCreek', 'creekBank']

export function distanceSquared(point: Point, a: Point, b: Point) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const fraction = Math.max(0, Math.min(1, ((point[0]-a[0])*dx + (point[1]-a[1])*dz) / (dx*dx + dz*dz)))
  return (point[0]-a[0]-fraction*dx)**2 + (point[1]-a[1]-fraction*dz)**2
}

const highway = data.roads.filter((road) => road.corridor)
const nearHighway = (x: number, z: number, distance: number) =>
  highway.some(({ a, b }) => distanceSquared([x, z], a, b) <= distance ** 2)

type SurfaceHeight = (x: number, z: number, t: number) => number

function strip(a: Point, b: Point, width: number, elevation: SurfaceHeight, extend = 0) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / length
  const dz = (b[1] - a[1]) / length
  const across = Math.max(1, Math.ceil(width / 2.5))
  const along = Math.max(1, Math.ceil((length + extend * 2) / 2.8))
  const vertices = []
  const indices = []
  for (let row = 0; row <= along; row++) {
    const distance = (length + 2 * extend) * row / along - extend
    const t = Math.max(0, Math.min(1, distance / length))
    for (let column = 0; column <= across; column++) {
      const offset = width * (column / across - 0.5)
      const x = a[0] + dx * distance - dz * offset
      const z = a[1] + dz * distance + dx * offset
      vertices.push(x, elevation(x, z, t), z)
      if (row === along || column === across) continue
      const index = row * (across + 1) + column
      const next = index + across + 1
      indices.push(index, index + 1, next, next, index + 1, next + 1)
    }
  }
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

function collisionFor(mesh: BufferGeometry) {
  const positions = mesh.getAttribute('position')
  return {
    vertices: new Float32Array(positions.array),
    indices: mesh.index
      ? new Uint32Array(mesh.index.array)
      : Uint32Array.from({ length: positions.count }, (_, index) => index),
  }
}

function gravelTexture() {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  let seed = 27
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const shade = 156 + (seed >>> 25) % 85
    pixels.set([shade, shade, shade, 255], i)
  }
  const texture = new DataTexture(pixels, size, size)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.needsUpdate = true
  return texture
}

function footprint(rings: Point[][]) {
  const [outer, ...holes] = rings.map((ring) => ring.map(([x, z]) => new Vector2(x, -z)))
  const shape = new Shape(outer)
  shape.holes = holes.map((ring) => new Path(ring))
  return shape
}

export function buildDowntown(palette: GamePalette, invalidate: () => void) {
  const root = new Group()
  const chunks = new Map<string, Chunk>()
  const collisions: ColliderGeometry[] = []
  const curbCollisions: ColliderGeometry[] = []
  const roadSurfaces: Mesh[] = []
  const roadRay = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const terrain = applyGroundShading(new MeshStandardMaterial({ roughness: 1 }), 'terrain')
  for (const tile of terrainMeshes()) root.add(new Mesh(tile, terrain))
  const gravel = gravelTexture()
  const materials = {
    roads: applyGroundShading(new MeshStandardMaterial({ roughness: 1 }), 'road'),
    markings: new MeshStandardMaterial({ color: palette.amber, roughness: 1 }),
    gravel: new MeshStandardMaterial({ color: '#9b9183', map: gravel, roughness: 1 }),
    parkingPaint: new MeshStandardMaterial({ color: '#dedbd0', roughness: 1 }),
    concrete: new MeshStandardMaterial({ color: '#b3aca2', roughness: 1 }),
    buildings: new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1 }),
    parkField: applyGroundShading(new MeshStandardMaterial({ roughness: 1 }), 'lawn'),
    creek: new MeshStandardMaterial({ color: '#456d80', roughness: 0.72 }),
    parkCreek: new MeshStandardMaterial({ color: '#626e56', roughness: 0.44 }),
    creekBank: new MeshStandardMaterial({ color: '#a59b80', roughness: 1 }),
  }
  useBuildingPatterns(materials.buildings)

  function getChunk(x: number, z: number) {
    const cellX = Math.floor(x / chunkSize)
    const cellZ = Math.floor(z / chunkSize)
    const key = `${cellX},${cellZ}`
    const existing = chunks.get(key)
    if (existing) return existing
    const centerX = (cellX + 0.5) * chunkSize
    const centerZ = (cellZ + 0.5) * chunkSize
    const chunk: Chunk = {
      x: centerX, z: centerZ, corridor: nearHighway(centerX, centerZ, corridorHalfWidth),
      group: new Group(), kitJobs: [], parts: {
        roads: [], markings: [], gravel: [], parkingPaint: [], concrete: [], buildings: [], parkField: [],
        creek: [], parkCreek: [], creekBank: [],
      },
    }
    chunks.set(key, chunk)
    root.add(chunk.group)
    return chunk
  }

  const baseRoadOffset = (road: typeof data.roads[number]) =>
    road.roadId === baseballParkingRoad ? gravelOffset : road.corridor ? 0.125 : 0.09
  // Where roads meet, side roads stop at the through road's edge and sit just under it, so nothing z-fights.
  const roadEnds = planRoadEnds(data.roads, (index) => {
    const road = data.roads[index]
    return isCourthouseServiceRoad(road.roadId) || road.roadId === baseballParkingRoad || !!bridgeProfile(road.roadId)
      || hasConcreteDeck(road.roadId) || !!splitOverpass(road, baseRoadOffset(road))
  }, (road) => Math.min(2.2, road.width / 3), (index) => baseRoadOffset(data.roads[index]))

  for (const [roadIndex, road] of data.roads.entries()) {
    if (isCourthouseServiceRoad(road.roadId)) continue
    const { a, b, width, corridor, divided } = road
    const gravelRoad = road.roadId === baseballParkingRoad
    const ends = roadEnds[roadIndex]
    const roadOffset = baseRoadOffset(road) - ends.drop
    const overpass = splitOverpass(road, roadOffset)
    if (overpass) {
      const { parts } = getChunk((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      parts.roads.push(overpass.pavement)
      parts.markings.push(...overpass.markings)
      collisions.push(collisionFor(overpass.pavement))
      if (overpass.concrete) {
        const { slab, rails } = overpass.concrete
        parts.concrete.push(slab, ...rails)
        for (const rail of rails) collisions.push(collisionFor(rail))
      }
      continue
    }
    const deck = bridgeProfile(road.roadId)
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const length = Math.hypot(dx, dz)
    const bridge = hasConcreteDeck(road.roadId)
    const sections = bridge ? 1 : Math.ceil(length / (chunkSize / 2))
    const along = (distance: number, offset = 0) => [
      a[0] + dx * distance / length - dz * offset / length,
      a[1] + dz * distance / length + dx * offset / length,
    ]
    if (bridge && deck) {
      const { parts } = getChunk((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      // Leave room for the mapped merge where the western access roads join the highway.
      const railEnd = road.roadId === '1026425698' ? 0 : road.roadId === '734276283' ? 0.82 : 1
      const sharedCrossing = road.roadId === '734276283'
      // This span carries the highway and its adjoining access lanes over the same cut.
      const { slab, rails } = concreteDeck(a, b, sharedCrossing ? 21.5 : width, roadOffset, deck, railEnd)
      parts.concrete.push(slab, ...rails)
      if (sharedCrossing) collisions.push(collisionFor(slab))
      for (const rail of rails) collisions.push(collisionFor(rail))
    }
    for (let section = 0; section < sections; section++) {
      const start = section * length / sections
      const end = (section + 1) * length / sections
      const [x, z] = along((start + end) / 2)
      const { parts } = getChunk(x, z)
      const segmentStart = along(start)
      const segmentEnd = along(end)
      // Highways keep firmer shoulders; town streets crumble at the edges.
      // Sections of one road abut exactly; only the road's own two ends reach into (or stop short of) a junction.
      const surface = roadRibbon(segmentStart, segmentEnd, width, roadOffset, deck,
        [section === 0 ? ends.start : 0, section === sections - 1 ? ends.end : 0], bridge ? 0 : corridor ? 0.45 : 1)
      if (!surface) continue
      if (bridge || surface.raised) collisions.push(collisionFor(surface.mesh))
      parts[gravelRoad ? 'gravel' : 'roads'].push(surface.mesh)
      if (!corridor) continue
      if (!divided) {
        const centerLine = roadRibbon(segmentStart, segmentEnd, 0.15, roadOffset + 0.028, deck)
        if (centerLine) parts.markings.push(centerLine.mesh)
      }
      for (const offset of divided ? [0] : [-3.5, 3.5]) {
        for (let dash = Math.ceil(start / 9) * 9; dash + 2.6 <= end; dash += 9) {
          const marking = roadRibbon(along(dash, offset), along(dash + 2.6, offset), 0.11, roadOffset + 0.028, deck)
          if (marking) parts.markings.push(marking.mesh)
        }
      }
    }
  }

  for (const [index, { a, b }] of data.creeks.entries()) {
    const x = (a[0] + b[0]) / 2
    const z = (a[1] + b[1]) / 2
    const { parts } = getChunk(x, z)
    const [upstream, downstream] = creekLevels[index]
    if (isParkCreek(x, z)) {
      const width = 3.9 + Math.sin(x * 0.041) * 1.2
      parts.parkCreek.push(strip(a, b, width, (_x, _z, t) => upstream + (downstream - upstream) * t - 0.13, 0.9))
      parts.creekBank.push(strip(a, b, 8.6, (px, pz) => terrainHeight(px, pz) + 0.032, 0.65))
      continue
    }
    parts.creek.push(strip(a, b, 7, (_x, _z, t) => upstream + (downstream - upstream) * t, 1.1))
  }

  for (const area of data.areas) {
    if (area.surface === 'pool') continue
    const mesh = new ShapeGeometry(footprint(area.rings))
    mesh.rotateX(-Math.PI / 2)
    const positions = mesh.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      positions.setY(i, terrainHeight(positions.getX(i), positions.getZ(i)) + 0.04)
    }
    mesh.computeVertexNormals()
    const { parts } = getChunk(area.center[0], area.center[1])
    parts.parkField.push(mesh)
  }

  const parking = baseballParking()
  const parkingParts = getChunk(-1350, 455).parts
  if (parking.gravel) parkingParts.gravel.push(parking.gravel)
  parkingParts.parkingPaint.push(...parking.paint)

  const santaRoofs: SantaRoof[] = [...modeledSantaRoofs]
  const lurkerRoofs: LurkerRoof[] = []
  for (const building of data.buildings) {
    if (hasReferenceBuilding(building.buildingId) || modeledParkBuildings.has(building.buildingId)) continue
    if (isCentralHouse(building.center) || isPoolBuilding(building.center) || replacesStorefrontFootprint(building.center)) continue
    const rings = squareFootprint(building.rings, building.center, building.landmark)
    if (!rings.length) continue
    const look = buildingLook(building.buildingId)
    const height = hasModeledFrontage(building.center) ? 3.8 : look.height ?? building.height
    const mesh = new ExtrudeGeometry(footprint(rings), { depth: height, bevelEnabled: false })
    mesh.rotateX(-Math.PI / 2)
    const [x, z] = building.center
    const base = Math.min(...building.rings[0].map(([px, pz]) => terrainHeight(px, pz)))
    const floor = terrainHeight(x, z)
    mesh.scale(1, (height + floor - base) / height, 1)
    mesh.translate(0, base - 0.05, 0)
    // Kit houses sit on a floor near the high side of the lot (a foundation fills the low side), not at the lowest corner.
    const samples = [...building.rings[0].map(([px, pz]) => terrainHeight(px, pz)), floor].sort((a, b) => a - b)
    const floorY = samples[Math.floor((samples.length - 1) * 0.75)]
    const roofY = floor + height - 0.05
    // Houses get the same pitched roof the kit gives them up close (lod-roofs.ts); big buildings stay flat.
    const roofParts = pitchedRoofParts(building.rings[0], Number(building.buildingId) || 1, look.shape)
    const mainRoof = roofParts.reduce<(typeof roofParts)[number] | undefined>((best, part) =>
      !best || part.halfAlong * part.halfAcross > best.halfAlong * best.halfAcross ? part : best, undefined)
    const anchor = flatSantaRoofAnchors[building.buildingId]
    if (anchor) {
      const [roofX, roofZ, yaw] = anchor
      if (mainRoof) {
        // On a pitched roof the sleigh sits astride the ridge, pointing whichever way along it is nearer its old heading.
        const ridgeYaw = Math.atan2(mainRoof.along[0], mainRoof.along[1])
        const turn = Math.abs(Math.atan2(Math.sin(yaw - ridgeYaw), Math.cos(yaw - ridgeYaw)))
        santaRoofs.push({
          position: [mainRoof.center[0], roofY + ridgeRise(mainRoof), mainRoof.center[1]],
          yaw: turn > Math.PI / 2 ? ridgeYaw + Math.PI : ridgeYaw,
        })
      } else {
        santaRoofs.push({ position: [roofX, roofY, roofZ], yaw })
      }
    }
    // A creature can hop in any direction on these roofs and still land on the surface.
    const [outline] = rings
    if (rings.length === 1 && outline.length === 5 && roofParts.length <= 1) {
      const corners = outline.slice(0, -1)
      const safeEdges = corners.map(([ax, az], index) => {
        const b = corners[(index + 1) % corners.length]
        return ((b[0] - ax) * (z - az) - (b[1] - az) * (x - ax)) / Math.hypot(b[0] - ax, b[1] - az)
      })
      if (safeEdges.every((edge) => edge > 3.8) || safeEdges.every((edge) => edge < -3.8)) {
        if (mainRoof) {
          // Perched on the ridge; walks down the slope (or along the ridge to a gable end) before jumping.
          const ridgeY = roofY + ridgeRise(mainRoof)
          lurkerRoofs.push({
            center: [mainRoof.center[0], ridgeY, mainRoof.center[1]], corners,
            pitched: { eaveY: roofY, along: mainRoof.along, pitch: mainRoof.pitch, hip: mainRoof.hip },
          })
        } else {
          lurkerRoofs.push({ center: [x, roofY, z], corners })
        }
      }
    }
    // No solid prism collision: the kit house builds its own walls, floors and door gaps when you come near.
    // Walls and roof take their own colors; faces pointing up are the roof.
    const normals = mesh.getAttribute('normal')
    const colors = new Float32Array(normals.count * 3)
    for (let i = 0; i < normals.count; i++) {
      const c = normals.getY(i) > 0.7 ? look.roof : look.wall
      colors.set([c.r, c.g, c.b], i * 3)
    }
    mesh.setAttribute('color', new Float32BufferAttribute(colors, 3))
    // Strip UVs so matching surfaces can share a single mesh per cell.
    mesh.deleteAttribute('uv')
    const { parts, kitJobs } = getChunk(building.center[0], building.center[1])
    parts.buildings.push(mesh)
    if (roofParts.length) parts.buildings.push(roofGeometry(roofParts, roofY, look.roof, look.wall))
    kitJobs.push({
      id: building.buildingId,
      ring: building.rings[0].map(([px, pz]) => [px, pz] as [number, number]), baseY: floorY - 0.05, groundY: base - 0.05,
      topY: floorY + height - 0.05, wall: `#${look.wall.getHexString()}`, roof: `#${look.roof.getHexString()}`,
      seed: Number(building.buildingId) || 1,
      spec: { shape: look.shape, frontWindows: look.frontWindows, frontDoors: look.frontDoors, floors: look.floors },
    })
  }

  getChunk(13.36, -25.29).parts.roads.push(...courthouseParking())
  const pool = buildCityPool(palette.asphalt)
  if (pool.pavement) roadSurfaces.push(pool.pavement)
  const customBuildings = [
    ...buildStorefronts(), ...buildReferenceBuildings(), ...buildCourthouseSquare(), ...buildParkDetails(),
    buildCentralHouse(), buildParkEntrance(), pool,
  ]
  // Lots, aprons, gravel and concrete pads drawn here are pavement for grass and trees.
  for (const chunk of chunks.values()) {
    for (const batch of ['gravel', 'parkingPaint', 'concrete'] as const) chunk.parts[batch].forEach((mesh) => markPavedGeometry(mesh))
  }
  const outdoor = buildWorldModels(customBuildings.flatMap((building) => 'trees' in building ? building.trees : []), invalidate)
  root.add(outdoor.root)
  const shopLeaves = buildStaticDoors(shopDoors, invalidate)
  root.add(shopLeaves.root)
  for (const building of customBuildings) {
    const [x, z] = building.center
    getChunk(x, z).group.add(building.root)
    if (building.collision.indices.length) collisions.push(building.collision)
    if ('curbCollision' in building && building.curbCollision?.indices.length) {
      curbCollisions.push(building.curbCollision)
    }
  }

  for (const chunk of chunks.values()) {
    const { group, parts } = chunk
    for (const type of batches) {
      const meshes = parts[type]
      if (!meshes.length) continue
      if (type === 'gravel') {
        for (const mesh of meshes) {
          const positions = mesh.getAttribute('position')
          const uv = new Float32Array(positions.count * 2)
          for (let i = 0; i < positions.count; i++) {
            uv[i * 2] = positions.getX(i) / 2
            uv[i * 2 + 1] = positions.getZ(i) / 2
          }
          mesh.setAttribute('uv', new Float32BufferAttribute(uv, 2))
        }
      }
      // Every part must carry the same attributes to merge; parts without road edges get clean ones.
      if (meshes.some((mesh) => mesh.hasAttribute('roadEdge'))) {
        for (const mesh of meshes) {
          if (!mesh.hasAttribute('roadEdge')) {
            mesh.setAttribute('roadEdge', new Float32BufferAttribute(new Float32Array(mesh.getAttribute('position').count * 2), 2))
          }
        }
      }
      const merged = mergeGeometries(meshes)
      if (merged) {
        const mesh = new Mesh(merged, materials[type])
        group.add(mesh)
        if (type === 'buildings') chunk.boxes = mesh
        if (type === 'roads' || type === 'gravel') {
          merged.computeBoundingBox()
          roadSurfaces.push(mesh)
        }
      }
      meshes.forEach((mesh) => mesh.dispose())
      parts[type] = []
    }
  }

  const glowMaterial = new MeshBasicMaterial({ color: '#ffffff', vertexColors: true })
  const roadList = data.roads.filter((road) => !road.corridor).map((road) => ({ a: road.a, b: road.b, width: road.width }))
  // Colliders for houses built since the physics world last looked; GameScene drains this and adds them.
  const kitQueue: { collision: ColliderGeometry; doors: Door[] }[] = []
  const doorList: Door[] = []
  /** Ceiling lights of lit rooms in every house built so far (game metres). */
  const roomLights: [number, number, number][] = []
  function buildKit(chunk: Chunk) {
    const parts: BufferGeometry[] = []
    const glows: BufferGeometry[] = []
    for (const job of chunk.kitJobs) {
      const near = roadList.filter((r) => Math.min(r.a[0], r.b[0]) - 40 < job.ring[0][0] && Math.max(r.a[0], r.b[0]) + 40 > job.ring[0][0]
        && Math.min(r.a[1], r.b[1]) - 40 < job.ring[0][1] && Math.max(r.a[1], r.b[1]) + 40 > job.ring[0][1])
      const geometry = buildKitBuilding({ id: job.id, ring: job.ring, baseY: job.baseY, groundY: job.groundY, topY: job.topY, look: { wall: job.wall, roof: job.roof }, roads: near, seed: job.seed, spec: job.spec, groundAt: terrainHeight })
      if (geometry) {
        parts.push(geometry.main)
        if (geometry.glow) glows.push(geometry.glow)
        const doors: Door[] = (geometry.doors ?? []).map((d) => {
          const group = new Group()
          group.position.set(...d.pivot)
          const leaf = d.geometry.clone()
          leaf.translate(-d.pivot[0], -d.pivot[1], -d.pivot[2])
          const slab = new Mesh(leaf, materials.buildings)
          group.add(slab)
          attachDoorLeaf(group, slab, d.leaf, d.pivot[0] * 31 + d.pivot[2] * 17, invalidate)
          chunk.group.add(group)
          ;(chunk.doors ??= []).push(group)
          return { group, angle: d.angle, open: false, current: 0, pivot: new Vector3(...d.pivot),
            collision: { vertices: new Float32Array(d.collision.vertices), indices: new Uint32Array(d.collision.indices) } }
        })
        for (const item of geometry.models ?? []) {
          const group = placeHouseModel(item, invalidate)
          chunk.group.add(group)
          ;(chunk.models ??= []).push(group)
        }
        doorList.push(...doors)
        roomLights.push(...(geometry.lights ?? []))
        if (geometry.collision) kitQueue.push({ collision: { vertices: new Float32Array(geometry.collision.vertices), indices: new Uint32Array(geometry.collision.indices) }, doors })
        else doors.length = 0
      }
    }
    const merged = parts.length ? mergeGeometries(parts) : null
    parts.forEach((part) => part.dispose())
    if (!merged) { chunk.kitJobs = []; return }
    chunk.kit = new Mesh(merged, materials.buildings)
    chunk.group.add(chunk.kit)
    const mergedGlow = glows.length ? mergeGeometries(glows) : null
    glows.forEach((part) => part.dispose())
    if (mergedGlow) { chunk.glow = new Mesh(mergedGlow, glowMaterial); chunk.group.add(chunk.glow) }
  }

  let lastX = Infinity
  let lastZ = Infinity
  let lastLowPerformance: boolean | undefined
  return {
    root, collisions, curbCollisions, santaRoofs, lurkerRoofs, kitQueue, doors: doorList, roomLights,
    /** Swings every door toward its target; returns doors that just finished closing (so the caller can re-add their collider). */
    animateDoors(delta: number) {
      const closed: Door[] = []
      let moving = false
      for (const door of doorList) {
        const target = door.open ? 1 : 0
        if (door.current === target) continue
        const step = delta * 3.2
        door.current = door.current < target ? Math.min(target, door.current + step) : Math.max(target, door.current - step)
        door.group.rotation.y = door.angle * door.current
        moving = true
        if (door.current === 0) closed.push(door)
      }
      return { closed, moving }
    },
    pavementHeight(x: number, z: number, restingY: number) {
      const terrain = terrainHeight(x, z)
      let surface = terrain
      // Stay near the bike's physical level when a bridge crosses above it.
      roadRay.ray.origin.set(x, Math.max(terrain, restingY) + 0.7, z)
      for (const road of roadSurfaces) {
        const bounds = road.geometry.boundingBox
        if (!bounds || x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z) continue
        const [hit] = roadRay.intersectObject(road, false)
        if (hit) surface = Math.max(surface, hit.point.y)
      }
      return surface
    },
    updateVisibility(x: number, z: number, lowPerformance: boolean) {
      if (lowPerformance === lastLowPerformance && Math.hypot(x - lastX, z - lastZ) < 5) return
      lastX = x
      lastZ = z
      lastLowPerformance = lowPerformance
      outdoor.updateVisibility(x, z, lowPerformance)
      shopLeaves.update(x, z)
      const onCorridor = nearHighway(x, z, 48)
      const localRadius = lowPerformance ? lowDetailRadius : detailRadius
      const corridorRadius = lowPerformance ? lowCorridorRadius : Infinity
      for (const chunk of chunks.values()) {
        const distance = Math.hypot(x - chunk.x, z - chunk.z)
        chunk.group.visible = distance <= localRadius || (onCorridor && chunk.corridor && distance <= corridorRadius)
        if (chunk.kitJobs.length && !chunk.kit && distance <= kitRadius + chunkSize) buildKit(chunk)
        if (chunk.kit && chunk.boxes) {
          const near = distance <= kitRadius + chunkSize
          chunk.kit.visible = near
          chunk.doors?.forEach((d) => { d.visible = near })
          chunk.models?.forEach((m) => { m.visible = near })
          if (chunk.glow) chunk.glow.visible = near
          chunk.boxes.visible = !near
        }
      }
    },
    dispose() {
      outdoor.dispose()
      for (const chunk of chunks.values()) {
        chunk.models?.forEach((model) => model.removeFromParent())
      }
      customBuildings.forEach((building) => building.dispose())
      root.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose() })
      terrain.dispose()
      gravel.dispose()
      Object.values(materials).forEach((material) => material.dispose())
    },
  }
}
