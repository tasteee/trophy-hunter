import {
  BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial,
  Quaternion, Vector3, type Material, type Object3D,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hasConcreteDeck } from './bridges'
import map from './downtown.json'
import { downloadModel } from './kit/house-models'
import { pavedNear, pavedVersion } from './paved-ground'
import { snowAmount } from './snow-field'
import { terrainHeight } from './terrain'

// 3D grass around the player, from the models library's grass ground kit: verge strips along road edges, wild and
// tall meadow grass in the open, short lawn near houses, and sparse tufts and dry seed heads poking out of the snow.
// The town is split into square cells; a cell's pieces are worked out once, the first time you come near it, and the
// instance buffers are refilled from the cells in range whenever you cross into a new one. Pieces stay off roads, out
// of building footprints and creeks, out of the paved downtown core, and off anything gray on the ground
// (paved-ground.ts: parking lots, driveways, sidewalks, gravel and concrete pads). Beyond a few dozen metres the ground shader
// carries the look on its own, so the pieces shrink into the ground toward the edge of the patch.

const kit = 'grass-ground-kit/'
const pieces = {
  verge: 'grass-verge-edge-strip.glb',
  mixed: 'grass-mixed-mid-height.glb',
  meadow: 'grass-tall-meadow-clump.glb',
  lawn: 'grass-mown-lawn-patch.glb',
  worn: 'grass-worn-lawn-ring.glb',
  thaw: 'grass-sparse-thaw-tufts.glb',
  seeds: 'grass-dry-shoulder-seedheads.glb',
} as const
type Kind = keyof typeof pieces
const kinds = Object.keys(pieces) as Kind[]

const cellSize = 8
// Candidates per cell side; the spacing must divide the cell exactly or cells drift off their own ground.
const steps = 4
const spacing = cellSize / steps
// Verge strips are laid end to end along each road at this pitch (the strip is 1.95 m long).
const vergeStep = 1.85
const downtownCore: [number, number, number] = [13, -25, 250]

type Segment = { ax: number; az: number; bx: number; bz: number; reach: number; half: number; verge: boolean }
type Ring = { ring: number[][]; cx: number; cz: number; small: boolean }

function segmentDistanceSquared(x: number, z: number, s: Segment) {
  const dx = s.bx - s.ax
  const dz = s.bz - s.az
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)))
  return (x - s.ax - t * dx) ** 2 + (z - s.az - t * dz) ** 2
}

function insideRing(x: number, z: number, ring: number[][]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

// Spatial buckets of everything a piece must avoid, keyed by cell.
const blockers = new Map<string, { segments: Segment[]; rings: Ring[] }>()
const bucket = (cx: number, cz: number) => {
  const key = `${cx},${cz}`
  let entry = blockers.get(key)
  if (!entry) blockers.set(key, (entry = { segments: [], rings: [] }))
  return entry
}
function addSegment(segment: Segment) {
  const minX = Math.floor((Math.min(segment.ax, segment.bx) - segment.reach - 1) / cellSize)
  const maxX = Math.floor((Math.max(segment.ax, segment.bx) + segment.reach + 1) / cellSize)
  const minZ = Math.floor((Math.min(segment.az, segment.bz) - segment.reach - 1) / cellSize)
  const maxZ = Math.floor((Math.max(segment.az, segment.bz) + segment.reach + 1) / cellSize)
  for (let cx = minX; cx <= maxX; cx++) for (let cz = minZ; cz <= maxZ; cz++) bucket(cx, cz).segments.push(segment)
}
for (const road of map.roads) {
  const half = road.width / 2
  addSegment({ ax: road.a[0], az: road.a[1], bx: road.b[0], bz: road.b[1], reach: half + 0.6, half, verge: !hasConcreteDeck(road.roadId) })
}
for (const creek of map.creeks) {
  addSegment({ ax: creek.a[0], az: creek.a[1], bx: creek.b[0], bz: creek.b[1], reach: 5, half: 5, verge: false })
}
for (const building of map.buildings) {
  const ring = building.rings[0]
  const xs = ring.map(([x]) => x)
  const zs = ring.map(([, z]) => z)
  const entry: Ring = {
    ring,
    cx: (Math.min(...xs) + Math.max(...xs)) / 2,
    cz: (Math.min(...zs) + Math.max(...zs)) / 2,
    small: (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)) < 500,
  }
  // Registered a cell beyond the footprint too, so cells nearby can tell they are in a yard.
  for (let cx = Math.floor((Math.min(...xs) - cellSize) / cellSize); cx <= Math.floor((Math.max(...xs) + cellSize) / cellSize); cx++) {
    for (let cz = Math.floor((Math.min(...zs) - cellSize) / cellSize); cz <= Math.floor((Math.max(...zs) + cellSize) / cellSize); cz++) {
      bucket(cx, cz).rings.push(entry)
    }
  }
}

function hash(x: number, z: number, salt: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(salt, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// Smooth clumping so grass grows in patches rather than an even carpet.
function patchiness(x: number, z: number) {
  return 0.5 + 0.25 * Math.sin(x * 0.13 + Math.sin(z * 0.07) * 2) + 0.25 * Math.sin(z * 0.11 + Math.cos(x * 0.05) * 2)
}

type Piece = { kind: Kind; x: number; y: number; z: number; yaw: number; scale: number; color: Color }

const inCore = (x: number, z: number) => (x - downtownCore[0]) ** 2 + (z - downtownCore[1]) ** 2 < downtownCore[2] ** 2

// Live green down south, dry straw where the snow lies.
function tint(dry: number, shade: number) {
  return new Color().setRGB(1 + dry * 0.35, 1 - dry * 0.1, 1 - dry * 0.45).multiplyScalar(shade)
}

function piecesFor(cx: number, cz: number) {
  const found: Piece[] = []
  const nearby = blockers.get(`${cx},${cz}`)
  const segments = nearby?.segments ?? []
  const rings = nearby?.rings ?? []
  const onRoad = (x: number, z: number, margin: number) => segments.some((s) => segmentDistanceSquared(x, z, s) < (s.half + margin) ** 2)
  const inBuilding = (x: number, z: number) => rings.some((r) => insideRing(x, z, r.ring))
  const minX = cx * cellSize
  const minZ = cz * cellSize

  // Verge strips along both edges of every road that passes through, sparse side toward the asphalt.
  for (const s of segments) {
    if (!s.verge) continue
    const dx = s.bx - s.ax
    const dz = s.bz - s.az
    const length = Math.hypot(dx, dz)
    if (length < 1) continue
    const ux = dx / length
    const uz = dz / length
    const salt = Math.round(s.ax * 7 + s.az * 13)
    // Walk the whole road at a fixed pitch so neighbouring cells agree, keeping only the stops inside this cell.
    const first = Math.max(0, Math.ceil(((minX - s.ax) * ux + (minZ - s.az) * uz - cellSize * 2) / vergeStep))
    const last = Math.min(Math.floor(length / vergeStep), first + Math.ceil((cellSize * 4) / vergeStep))
    for (let i = first; i <= last; i++) {
      const t = i * vergeStep + vergeStep / 2
      if (t > length) break
      for (const side of [-1, 1]) {
        const nx = -uz * side
        const nz = ux * side
        const out = s.half + 0.2 + hash(i + salt, side, 41) * 0.25
        const x = s.ax + ux * t + nx * out
        const z = s.az + uz * t + nz * out
        if (x < minX || x >= minX + cellSize || z < minZ || z >= minZ + cellSize) continue
        if (inCore(x, z) || hash(i + salt, side + 7, 43) > 0.85) continue
        if (segments.some((other) => other !== s && segmentDistanceSquared(x, z, other) < (other.half + 0.4) ** 2)) continue
        if (inBuilding(x, z) || pavedNear(x, z, 0.5)) continue
        const snow = snowAmount(x, z)
        if (snow > 0.55) continue
        found.push({
          kind: 'verge', x, y: terrainHeight(x, z) - 0.02, z,
          // Local +X points away from the road.
          yaw: Math.atan2(-nz, nx),
          scale: 0.9 + hash(i + salt, side, 44) * 0.3,
          color: tint(snow * 0.8 + hash(i + salt, side, 45) * 0.25, 0.85 + hash(i + salt, side, 46) * 0.25),
        })
      }
    }
  }

  // Patches in the open.
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < steps; j++) {
      const gx = cx * steps + i
      const gz = cz * steps + j
      const x = (gx + hash(gx, gz, 1)) * spacing
      const z = (gz + hash(gx, gz, 2)) * spacing
      const patch = patchiness(x, z)
      const snow = snowAmount(x, z)
      if (hash(gx, gz, 3) > 0.18 + patch * 0.5) continue
      if (inCore(x, z)) continue
      if (onRoad(x, z, 0.9)) continue
      if (inBuilding(x, z)) continue
      if (pavedNear(x, z, 0.6)) continue
      const roll = hash(gx, gz, 8)
      let kind: Kind
      if (snow > 0.2 && roll < snow * 1.1) {
        // Out of the snow: mostly thin tufts, some dry seed heads.
        kind = hash(gx, gz, 9) < 0.75 ? 'thaw' : 'seeds'
      } else if (onRoad(x, z, 3)) {
        kind = roll < 0.5 ? 'seeds' : 'mixed'
      } else {
        const yard = rings.some((r) => r.small && Math.hypot(x - r.cx, z - r.cz) < 16)
        if (yard) kind = roll < 0.3 ? 'lawn' : roll < 0.6 ? 'worn' : 'mixed'
        else if (patch > 0.68) kind = roll < 0.55 ? 'meadow' : 'mixed'
        else kind = roll < 0.8 ? 'mixed' : roll < 0.9 ? 'seeds' : 'worn'
      }
      const dry = Math.min(1, hash(gx, gz, 4) * 0.5 + snow * 0.8)
      found.push({
        kind, x, y: terrainHeight(x, z) - 0.02, z, yaw: hash(gx, gz, 6) * Math.PI * 2,
        scale: (0.8 + hash(gx, gz, 7) * 0.45) * (kind === 'thaw' ? 1 + snow * 0.35 : 1),
        color: tint(dry, 0.82 + hash(gx, gz, 5) * 0.3),
      })
    }
  }
  return found
}

/** One geometry per kit model: its meshes merged, with materials' colours baked into the vertex colours. Normals are
 * bent upward so blades light like the ground they stand on rather than flickering edge-on. */
function bake(scene: Object3D) {
  scene.updateMatrixWorld(true)
  const parts: BufferGeometry[] = []
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const source = object.geometry as BufferGeometry
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', source.getAttribute('position').clone())
    geometry.setAttribute('normal', source.getAttribute('normal').clone())
    if (source.index) geometry.setIndex(source.index.clone())
    geometry.applyMatrix4(object.matrixWorld)
    const count = geometry.getAttribute('position').count
    const color = new Float32Array(count * 3)
    const base = ((object.material as Material & { color?: Color }).color ?? new Color(1, 1, 1))
    const vertexColors = source.getAttribute('color')
    for (let i = 0; i < count; i++) {
      color[i * 3] = base.r * (vertexColors ? vertexColors.getX(i) : 1)
      color[i * 3 + 1] = base.g * (vertexColors ? vertexColors.getY(i) : 1)
      color[i * 3 + 2] = base.b * (vertexColors ? vertexColors.getZ(i) : 1)
    }
    geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
    const normals = geometry.getAttribute('normal')
    for (let i = 0; i < count; i++) {
      const n = new Vector3(normals.getX(i), normals.getY(i), normals.getZ(i)).multiplyScalar(0.35)
      n.y += 1
      n.normalize()
      normals.setXYZ(i, n.x, n.y, n.z)
    }
    parts.push(geometry.index ? geometry.toNonIndexed() : geometry)
  })
  return parts.length ? mergeGeometries(parts) : undefined
}

export function createGrassTufts(maxPerKind = 2400) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide })
  const uniforms = { time: { value: 0 }, cameraPos: { value: new Vector3() }, radius: { value: 30 } }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time;\nuniform vec3 cameraPos;\nuniform float radius;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          // Shrink into the ground toward the edge of the patch so it never pops.
          float fade = 1.0 - smoothstep(radius * 0.65, radius, distance(root.xz, cameraPos.xz));
          transformed *= fade;
          float sway = sin(time * 1.7 + root.x * 0.35 + root.z * 0.27) * 0.05 + sin(time * 3.1 + root.z) * 0.015;
          transformed.xz += sway * transformed.y * 2.0;
        }`)
  }
  material.customProgramCacheKey = () => 'grass-pieces'

  const root = new Group()
  const meshes = new Map<Kind, InstancedMesh>()
  let pending = true
  for (const kind of kinds) {
    void downloadModel(kit + pieces[kind]).then((scene) => {
      const geometry = scene && bake(scene)
      if (!geometry) return
      const mesh = new InstancedMesh(geometry, material, maxPerKind)
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.name = `grass-${kind}`
      meshes.set(kind, mesh)
      root.add(mesh)
      pending = true
    })
  }

  const cache = new Map<string, Piece[]>()
  let seenPaved = pavedVersion()
  let centerX = Infinity
  let centerZ = Infinity
  let radius = 30
  const matrix = new Matrix4()
  const position = new Vector3()
  const rotation = new Quaternion()
  const up = new Vector3(0, 1, 0)
  const scale = new Vector3()
  const counts = new Map<Kind, number>()

  function rebuild(cellX: number, cellZ: number) {
    const reach = Math.ceil(radius / cellSize)
    let built = 0
    counts.clear()
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dz = -reach; dz <= reach; dz++) {
        if ((dx * dx + dz * dz) * cellSize * cellSize > (radius + cellSize) ** 2) continue
        const key = `${cellX + dx},${cellZ + dz}`
        let found = cache.get(key)
        if (!found) {
          // Spread the first-time work over frames: at most a handful of new cells per refill.
          if (built >= 16) { built++; continue }
          built++
          found = piecesFor(cellX + dx, cellZ + dz)
          cache.set(key, found)
        }
        for (const piece of found) {
          const mesh = meshes.get(piece.kind)
          if (!mesh) continue
          const index = counts.get(piece.kind) ?? 0
          if (index >= maxPerKind) continue
          position.set(piece.x, piece.y, piece.z)
          rotation.setFromAxisAngle(up, piece.yaw)
          scale.setScalar(piece.scale)
          mesh.setMatrixAt(index, matrix.compose(position, rotation, scale))
          mesh.setColorAt(index, piece.color)
          counts.set(piece.kind, index + 1)
        }
      }
    }
    for (const [kind, mesh] of meshes) {
      mesh.count = counts.get(kind) ?? 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
    return built > 16
  }

  return {
    root,
    update(camera: { position: Vector3 }, elapsed: number, lowPerformance: boolean) {
      radius = lowPerformance ? 18 : 30
      uniforms.radius.value = radius
      uniforms.time.value = elapsed
      uniforms.cameraPos.value.copy(camera.position)
      const cellX = Math.floor(camera.position.x / cellSize)
      const cellZ = Math.floor(camera.position.z / cellSize)
      // Houses pave their stoops when they are built near the player; work the grass out again around them.
      const paved = pavedVersion()
      if (paved !== seenPaved) {
        seenPaved = paved
        cache.clear()
        pending = true
      }
      if (!pending && cellX === centerX && cellZ === centerZ) return
      centerX = cellX
      centerZ = cellZ
      pending = rebuild(cellX, cellZ)
    },
    dispose() {
      for (const mesh of meshes.values()) mesh.geometry.dispose()
      material.dispose()
      cache.clear()
    },
  }
}
