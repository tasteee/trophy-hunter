import {
  BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, Mesh,
  MeshStandardMaterial, Path, Raycaster, Shape, ShapeGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import data from './downtown.json'
import { bridgeProfile } from './bridges'
import { creekLevels, terrainHeight, terrainMeshes } from './terrain'
import type { GamePalette } from './game-palette'

type Point = number[]
type Batch = 'roads' | 'markings' | 'buildings' | 'courthouse' | 'parkField' | 'parkPool' | 'creek'
type Chunk = {
  x: number
  z: number
  corridor: boolean
  group: Group
  parts: Record<Batch, BufferGeometry[]>
}
type ColliderGeometry = { vertices: Float32Array; indices: Uint32Array }

const chunkSize = 48
const corridorHalfWidth = 112
const detailRadius = 145
const batches: Batch[] = ['roads', 'markings', 'buildings', 'courthouse', 'parkField', 'parkPool', 'creek']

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

function footprint(rings: Point[][]) {
  const [outer, ...holes] = rings.map((ring) => ring.map(([x, z]) => new Vector2(x, -z)))
  const shape = new Shape(outer)
  shape.holes = holes.map((ring) => new Path(ring))
  return shape
}

export function buildDowntown(palette: GamePalette) {
  const root = new Group()
  const chunks = new Map<string, Chunk>()
  const collisions: ColliderGeometry[] = []
  const roadSurfaces: Mesh[] = []
  const roadRay = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const terrain = new MeshStandardMaterial({ color: palette.ground, roughness: 1 })
  for (const tile of terrainMeshes()) root.add(new Mesh(tile, terrain))
  const materials = {
    roads: new MeshStandardMaterial({ color: palette.asphalt, roughness: 1 }),
    markings: new MeshStandardMaterial({ color: palette.amber, roughness: 1 }),
    buildings: new MeshStandardMaterial({ color: palette.building, roughness: 1 }),
    courthouse: new MeshStandardMaterial({ color: palette.landmark, roughness: 1 }),
    parkField: new MeshStandardMaterial({ color: '#869986', roughness: 1 }),
    parkPool: new MeshStandardMaterial({ color: '#498ba0', roughness: 0.65 }),
    creek: new MeshStandardMaterial({ color: '#456d80', roughness: 0.72 }),
  }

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
      group: new Group(), parts: { roads: [], markings: [], buildings: [], courthouse: [], parkField: [], parkPool: [], creek: [] },
    }
    chunks.set(key, chunk)
    root.add(chunk.group)
    return chunk
  }

  for (const road of data.roads) {
    const { a, b, width, corridor, divided } = road
    const deck = bridgeProfile(road.roadId)
    const elevation = deck ?? terrainHeight
    const roadOffset = corridor ? 0.125 : 0.09
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const length = Math.hypot(dx, dz)
    const sections = Math.ceil(length / (chunkSize / 2))
    const along = (distance: number, offset = 0) => [
      a[0] + dx * distance / length - dz * offset / length,
      a[1] + dz * distance / length + dx * offset / length,
    ]
    for (let section = 0; section < sections; section++) {
      const start = section * length / sections
      const end = (section + 1) * length / sections
      const [x, z] = along((start + end) / 2)
      const { parts } = getChunk(x, z)
      const segmentStart = along(start)
      const segmentEnd = along(end)
      const surface = strip(segmentStart, segmentEnd, width, (x, z) => elevation(x, z) + roadOffset, Math.min(1.25, width / 3))
      if (deck && [segmentStart, [x, z], segmentEnd].some(([px, pz]) => deck(px, pz) - terrainHeight(px, pz) > 0.025)) {
        collisions.push(collisionFor(surface))
      }
      parts.roads.push(surface)
      if (!corridor) continue
      if (!divided) parts.markings.push(strip(segmentStart, segmentEnd, 0.15, (x, z) => elevation(x, z) + roadOffset + 0.028))
      for (const offset of divided ? [0] : [-3.5, 3.5]) {
        for (let dash = Math.ceil(start / 9) * 9; dash + 2.6 <= end; dash += 9) {
          parts.markings.push(strip(along(dash, offset), along(dash + 2.6, offset), 0.11, (x, z) => elevation(x, z) + roadOffset + 0.028))
        }
      }
    }
  }

  for (const [index, { a, b }] of data.creeks.entries()) {
    const { parts } = getChunk((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    const [upstream, downstream] = creekLevels[index]
    parts.creek.push(strip(a, b, 7, (_x, _z, t) => upstream + (downstream - upstream) * t, 1.1))
  }

  for (const area of data.areas) {
    const mesh = new ShapeGeometry(footprint(area.rings))
    mesh.rotateX(-Math.PI / 2)
    const positions = mesh.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      positions.setY(i, terrainHeight(positions.getX(i), positions.getZ(i)) + 0.04)
    }
    mesh.computeVertexNormals()
    const { parts } = getChunk(area.center[0], area.center[1])
    parts[area.surface === 'pool' ? 'parkPool' : 'parkField'].push(mesh)
  }

  for (const building of data.buildings) {
    const mesh = new ExtrudeGeometry(footprint(building.rings), { depth: building.height, bevelEnabled: false })
    mesh.rotateX(-Math.PI / 2)
    const [x, z] = building.center
    const base = Math.min(...building.rings[0].map(([px, pz]) => terrainHeight(px, pz)))
    const floor = terrainHeight(x, z)
    mesh.scale(1, (building.height + floor - base) / building.height, 1)
    mesh.translate(0, base - 0.05, 0)
    collisions.push(collisionFor(mesh))
    // Strip UVs so matching surfaces can share a single mesh per cell.
    mesh.deleteAttribute('uv')
    const { parts } = getChunk(building.center[0], building.center[1])
    parts[building.courthouse ? 'courthouse' : 'buildings'].push(mesh)
  }

  for (const { group, parts } of chunks.values()) {
    for (const type of batches) {
      const meshes = parts[type]
      if (!meshes.length) continue
      const merged = mergeGeometries(meshes)
      if (merged) {
        const mesh = new Mesh(merged, materials[type])
        group.add(mesh)
        if (type === 'roads') {
          merged.computeBoundingBox()
          roadSurfaces.push(mesh)
        }
      }
      meshes.forEach((mesh) => mesh.dispose())
      parts[type] = []
    }
  }

  let lastX = Infinity
  let lastZ = Infinity
  return {
    root, collisions,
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
    updateVisibility(x: number, z: number) {
      if (Math.hypot(x - lastX, z - lastZ) < 5) return
      lastX = x
      lastZ = z
      const onCorridor = nearHighway(x, z, 48)
      for (const chunk of chunks.values()) {
        chunk.group.visible = (onCorridor && chunk.corridor)
          || Math.hypot(x - chunk.x, z - chunk.z) <= detailRadius
      }
    },
    dispose() {
      root.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose() })
      terrain.dispose()
      Object.values(materials).forEach((material) => material.dispose())
    },
  }
}

export const downtownBounds = data.bounds
