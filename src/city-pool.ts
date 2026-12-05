import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, Vector2 } from 'three'
import type { Vector3Tuple } from 'three'
import { poolBasin, poolDeck, poolDeckHeight, poolMapCenter, poolRings, poolWorld, poolYaw } from './city-pool-layout'
import { terrainPatch } from './road-ribbon'
import { terrainHeight } from './terrain'
import { createVoxelAssemblies, textSign } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'

type Point = [number, number]
type Rect = [number, number, number, number]
const concrete = '#cfc8b7'
const coping = '#eee5d1'
const steel = '#899b9d'
const stallPaint = '#e5e2d3'
const waterLevel = -0.16
const shallowBottom = -1.22
const deepBottom = -2.72

function at(x: number, y: number, z: number): Vector3Tuple {
  const [wx, wz] = poolWorld(x, z)
  return [wx, poolDeckHeight + y, wz]
}

function slab(scene: VoxelAssembly, [left, back, right, front]: Rect, bottom: number, top: number,
  color: string, collides = true) {
  scene.box(at((left + right) / 2, (bottom + top) / 2, (back + front) / 2),
    [right - left, top - bottom, front - back], color, collides, poolYaw)
}

function beam(scene: VoxelAssembly, from: Vector3Tuple, to: Vector3Tuple,
  width: number, color: string, collides = false) {
  const [x, y, z] = at(...from)
  const [ex, ey, ez] = at(...to)
  const dx = ex - x
  const dy = ey - y
  const dz = ez - z
  const run = Math.hypot(dx, dz)
  const size: Vector3Tuple = [width, width, Math.hypot(run, dy)]
  const center: Vector3Tuple = [(x + ex) / 2, (y + ey) / 2, (z + ez) / 2]
  const yaw = Math.atan2(dx, dz)
  const pitch = Math.atan2(-dy, run)
  if (dy === 0) {
    scene.box(center, size, color, collides, yaw)
  } else {
    // Rails and wire are tilted along the segment rather than stepped.
    const mesh = new CylinderGeometry(width / 2, width / 2, size[2], 6)
      .rotateX(Math.PI / 2 + pitch).rotateY(yaw).translate(...center)
    scene.surface(mesh, color, collides)
  }
}

function gradeSurface(scene: VoxelAssembly, outline: Point[], color: string, offset: number, collides = false) {
  const mesh = terrainPatch(outline.map(([x, z]) => poolWorld(x, z)), offset, true)
  if (mesh) scene.surface(mesh, color, collides)
}

function parkingLot(scene: VoxelAssembly, asphalt: string) {
  const aprons: Point[][] = [
    [[-2.0, -40.75], [32.4, -40.75], [36.7, 0], [-8.8, 0]],
    [[-8.8, 0], [-7.02, 0], [-7.02, 38.51], [-9.25, 38.51], [-12.8, 34.9], [-12.8, 13.4]],
    [[29.63, 0], [36.7, 0], [40.8, 39.2], [29.63, 39.2]],
    [[-9.25, 38.49], [29.63, 38.49], [40.8, 39.2], [26.5, 43.0], [-3.1, 43.7], [-9.25, 41.15]],
  ]
  for (const apron of aprons) gradeSurface(scene, apron, asphalt, 0.13, true)

  const row = (left: number, back: number, front: number, count: number) => {
    const stall = 2.58
    for (let i = 0; i <= count; i++) {
      const x = left + i * stall
      gradeSurface(scene, [[x, back], [x + 0.085, back], [x + 0.085, front], [x, front]], stallPaint, 0.144)
    }
  }
  row(1.15, -39.0, -34.25, 11)
  row(0.5, -30.3, -25.2, 12)
  row(-0.7, -17.7, -12.58, 12)
  row(-0.7, -12.58, -7.72, 3)
  row(14, -12.58, -7.72, 6)
  for (let z = -7.48; z > -12.33; z -= 0.62) {
    gradeSurface(scene, [[9.05, z], [11.95, z], [11.95, z + 0.23], [9.05, z + 0.23]], stallPaint, 0.146)
  }
}

function lobby(scene: VoxelAssembly) {
  const brick = '#c8bca2'
  const base = '#8b8171'
  const teal = '#3b6564'
  const lobbyBack = -7.33
  const buildingWidth = 22.78
  const wall = 0.21
  const ceiling = 2.96
  const entranceCenter = 10.5

  slab(scene, [0, lobbyBack, buildingWidth, 0], -1.05, 0, base)
  slab(scene, [-0.12, lobbyBack - 0.12, buildingWidth + 0.12, 0.13], ceiling, ceiling + 0.19, '#6a716a')
  for (const side of [0, buildingWidth - wall]) slab(scene, [side, lobbyBack, side + wall, 0], 0, ceiling, brick)
  for (const [z, gap] of [[lobbyBack, 3.45], [-wall, 2.42]]) {
    const left = entranceCenter - gap / 2
    const right = entranceCenter + gap / 2
    slab(scene, [0, z, left, z + wall], 0, ceiling, brick)
    slab(scene, [right, z, buildingWidth, z + wall], 0, ceiling, brick)
    slab(scene, [left, z, right, z + wall], 2.36, ceiling, brick)
    for (const x of [left - 0.07, right]) slab(scene, [x, z - 0.02, x + 0.07, z + wall + 0.02], 0, 2.4, teal, false)
    slab(scene, [left - 0.07, z - 0.02, right + 0.07, z + wall + 0.02], 2.35, 2.43, teal, false)
  }
  // The double doors are folded back into the lobby, leaving the center clear.
  for (const x of [8.81, 12.19]) {
    slab(scene, [x - 0.035, -7.2, x + 0.035, -5.51], 0.03, 2.31, teal, false)
    slab(scene, [x - 0.042, -6.99, x + 0.042, -5.73], 0.78, 2.14, '#6b8c8a', false)
  }
  for (const [left, right] of [[0, 8.74], [12.27, buildingWidth]]) {
    for (let y = 0.3; y < ceiling; y += 0.27) {
      slab(scene, [left, lobbyBack - 0.012, right, lobbyBack], y, y + 0.017, '#ad9f88', false)
    }
  }
  textSign(scene, at(10.5, 2.69, lobbyBack - 0.031), [9, 0.38], poolYaw + Math.PI,
    'COMANCHE MUNICIPAL POOL', '#f2eddb', teal)
  for (const d of [-5.6, -3.7, -1.8]) slab(scene, [10.17, d - 0.29, 10.83, d + 0.29],
    ceiling - 0.045, ceiling, '#fff1d5', false)

  const approach = -10.45
  const approachY = terrainHeight(...poolWorld(entranceCenter, approach), true) + 0.135 - poolDeckHeight
  const ramp = new BufferGeometry()
  ramp.setAttribute('position', new Float32BufferAttribute([
    ...at(8.6, approachY, approach), ...at(12.4, approachY, approach),
    ...at(8.6, 0, lobbyBack), ...at(12.4, 0, lobbyBack),
  ], 3))
  ramp.setIndex([0, 2, 1, 1, 2, 3])
  ramp.computeVertexNormals()
  scene.surface(ramp, '#bdb5a4', true)
}

function picnicShelter(scene: VoxelAssembly) {
  const canopy = '#567b77'
  const timber = '#a27954'
  const legs = '#5b6360'
  const [left, right, back, front] = [13.45, 25.5, 0.55, 6.22]
  slab(scene, [left, back, right, front], 2.62, 2.79, canopy)
  slab(scene, [left, front - 0.24, right, front], 2.47, 2.74, '#668e87', false)
  for (const x of [left + 0.2, 19.42, right - 0.2]) {
    for (const z of [back + 0.18, front - 0.18]) {
      slab(scene, [x - 0.075, z - 0.075, x + 0.075, z + 0.075], 0, 2.64, legs)
    }
  }
  for (const x of [15.6, 19.42, 23.24]) {
    slab(scene, [x - 0.42, 2.1, x + 0.42, 4.28], 0.72, 0.81, timber)
    for (const side of [-1, 1]) {
      const bench = x + 0.72 * side
      slab(scene, [bench - 0.16, 2.1, bench + 0.16, 4.28], 0.42, 0.50, timber)
      for (const z of [2.34, 4.02]) {
        beam(scene, [x + side * 0.26, 0.73, z], [x + side * 0.83, 0.04, z], 0.085, legs)
        slab(scene, [x - 0.84, z - 0.054, x + 0.84, z + 0.054], 0.37, 0.45, legs, false)
      }
    }
  }
}

function chainLink(scene: VoxelAssembly, start: Point, end: Point) {
  const [x, z] = start
  const dx = end[0] - x
  const dz = end[1] - z
  const length = Math.hypot(dx, dz)
  const postCount = Math.ceil(length / 2.65)
  const u = dx / length
  const v = dz / length
  const height = 1.76
  const wire = '#93a09b'
  for (let i = 0; i <= postCount; i++) {
    const px = x + dx * i / postCount
    const pz = z + dz * i / postCount
    scene.box(at(px, height / 2, pz), [0.074, height + 0.11, 0.074], steel, true, poolYaw)
  }
  for (const y of [0.08, height]) beam(scene, [x, y, z], [end[0], y, end[1]], 0.043, steel)
  const mesh = new BufferGeometry()
  const positions: number[] = []
  const indices: number[] = []
  const normalX = -v * 0.006
  const normalZ = u * 0.006
  const heightSpan = height - 0.08
  for (const direction of [-1, 1]) {
    for (let a = -heightSpan; a <= length + heightSpan; a += 0.19) {
      // Clip the two diagonal wire families to the fence face.
      const low = Math.max(0, direction === 1 ? -a : a - length)
      const high = Math.min(heightSpan, direction === 1 ? length - a : a)
      if (high <= low) continue
      const index = positions.length / 3
      for (const t of [low, high]) {
        const run = a + direction * t
        const p = x + u * run
        const q = z + v * run
        positions.push(...at(p - normalX, 0.08 + t, q - normalZ), ...at(p + normalX, 0.09 + t, q + normalZ))
      }
      positions.push(...positions.slice(index * 3, index * 3 + 12))
      indices.push(index, index + 1, index + 2, index + 2, index + 1, index + 3,
        index + 6, index + 5, index + 4, index + 7, index + 5, index + 6)
    }
  }
  mesh.setAttribute('position', new Float32BufferAttribute(positions, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  scene.surface(mesh, wire)
  const centerX = (x + end[0]) / 2
  const centerZ = (z + end[1]) / 2
  const [mx, , mz] = at(centerX, 0, centerZ)
  const [wx, , wz] = at(end[0], 0, end[1])
  scene.solid(at(centerX, height / 2, centerZ), [0.055, height, length], Math.atan2(wx - mx, wz - mz))
}

function divingBoard(scene: VoxelAssembly, z: number, height: number) {
  const { west } = poolBasin
  const platform = west - 1.02
  const tread = height < 1 ? 0.61 : 0.57
  const risers = Math.ceil(height / (height < 1 ? 0.19 : 0.24))
  const rise = height / risers
  const start = platform - tread * risers
  // Keep the high board's access inside the fence by running its stairs
  // alongside the basin. Both boards point east over the deep end.
  if (height >= 1) {
    const stairX = -4.77
    const stairEnd = z + 0.64
    const stairStart = stairEnd + 0.57 * risers
    for (let i = 0; i < risers; i++) {
      const d = stairStart - i * 0.57
      slab(scene, [stairX - 0.59, d - 0.57, stairX + 0.59, d], i * rise - 0.14, (i + 1) * rise, '#e2ded2')
    }
    slab(scene, [stairX - 0.59, z - 0.65, platform + 0.2, stairEnd], height - 0.18, height, '#e2ded2')
    for (const x of [stairX - 0.59, stairX + 0.59]) {
      beam(scene, [x, 0.8, stairStart], [x, height + 0.79, stairEnd], 0.058, steel, true)
      for (let i = 0; i <= risers; i += 2) {
        const d = stairStart - i * 0.57
        slab(scene, [x - 0.032, d - 0.032, x + 0.032, d + 0.032], i * rise, i * rise + 0.79, steel, false)
      }
    }
    for (const x of [stairX, platform]) {
      slab(scene, [x - 0.11, z - 0.49, x + 0.11, z - 0.29], 0, height, steel)
      slab(scene, [x - 0.11, z + 0.29, x + 0.11, z + 0.49], 0, height, steel)
    }
    beam(scene, [stairX - 0.58, height + 0.8, z - 0.64], [platform, height + 0.8, z - 0.64], 0.058, steel, true)
  } else {
    for (let i = 0; i < risers; i++) {
      const x = start + i * tread
      slab(scene, [x, z - 0.54, x + tread, z + 0.54], 0, (i + 1) * rise, '#dfd9ca')
    }
    slab(scene, [platform - 0.18, z - 0.56, platform + 0.3, z + 0.56], 0, height, '#d9d2c3')
  }
  slab(scene, [platform, z - 0.32, west + (height >= 1 ? 2.7 : 1.8), z + 0.32],
    height - 0.115, height, '#c5e1df')
  slab(scene, [west + 0.4, z - 0.29, west + (height >= 1 ? 2.62 : 1.72), z + 0.29],
    height, height + 0.009, '#e7f2e8', false)
}

function lifeguard(scene: VoxelAssembly, x: number, z: number, color: string, yaw = 0) {
  const frame = '#efeee2'
  const sin = Math.sin(yaw)
  const cos = Math.cos(yaw)
  const local = (u: number, y: number, d: number): Vector3Tuple => [x + u * cos + d * sin, y, z - u * sin + d * cos]
  const part = ([left, back, right, front]: Rect, bottom: number, top: number, tone: string, collides = true) => {
    scene.box(at(...local((left + right) / 2, (bottom + top) / 2, (back + front) / 2)),
      [right - left, top - bottom, front - back], tone, collides, poolYaw + yaw)
  }
  for (const side of [-1, 1]) {
    beam(scene, local(side * 0.44, 0.03, 0.49), local(side * 0.34, 1.71, 0.02), 0.076, frame)
    beam(scene, local(side * 0.43, 0.02, -0.48), local(side * 0.34, 1.71, -0.18), 0.076, frame)
  }
  for (let i = 1; i <= 6; i++) {
    const h = i * 0.24
    const d = 0.49 - h * 0.275
    part([-0.39, d - 0.065, 0.39, d + 0.065], h - 0.045, h, frame, false)
  }
  part([-0.4, -0.39, 0.4, 0.36], 1.64, 1.75, frame)
  part([-0.37, 0.24, 0.37, 0.35], 1.75, 2.19, frame)
  part([0.39, 0.03, 0.43, 0.075], 0, 3.02, steel)
  const [umbrellaX, , umbrellaZ] = local(0.41, 0, 0.05)
  for (let segment = 0; segment < 8; segment++) {
    const first = segment * Math.PI / 4
    const second = (segment + 1) * Math.PI / 4
    const panel = new BufferGeometry()
    const triangle = [
      ...at(umbrellaX, 3.19, umbrellaZ),
      ...at(umbrellaX + Math.cos(first) * 1.06, 2.72, umbrellaZ + Math.sin(first) * 1.06),
      ...at(umbrellaX + Math.cos(second) * 1.06, 2.72, umbrellaZ + Math.sin(second) * 1.06),
    ]
    panel.setAttribute('position', new Float32BufferAttribute([...triangle, ...triangle], 3))
    panel.setIndex([0, 2, 1, 3, 4, 5])
    panel.computeVertexNormals()
    scene.surface(panel, segment % 2 ? color : '#f0ead4')
  }
  scene.solid(at(x, 0.83, z), [0.76, 1.66, 0.79], poolYaw + yaw)
}

function basin(scene: VoxelAssembly) {
  const { west, join, east, back, wing, front } = poolBasin
  const outer = poolDeck
  for (const rect of [
    [outer.west, outer.back, outer.east, back],
    [outer.west, back, join, wing], [outer.west, wing, west, front],
    [east, back, outer.east, front], [outer.west, front, outer.east, outer.front],
  ] satisfies Rect[]) slab(scene, rect, -0.31, 0, concrete)

  slab(scene, [join, back, east, front], shallowBottom - 0.22, shallowBottom, '#81c1cf')
  const slopeStart = join - 2.75
  slab(scene, [west, wing, slopeStart, front], deepBottom - 0.25, deepBottom, '#4993b0')
  const slope = new BufferGeometry()
  slope.setAttribute('position', new Float32BufferAttribute([
    ...at(slopeStart, deepBottom, wing), ...at(join, shallowBottom, wing),
    ...at(slopeStart, deepBottom, front), ...at(join, shallowBottom, front),
  ], 3))
  slope.setIndex([0, 2, 1, 1, 2, 3])
  slope.computeVertexNormals()
  scene.surface(slope, '#5aa6bb', true)

  // Coping and tile follow the six straight sides of the L.
  for (const bounds of [
    [join - 0.17, back - 0.23, east + 0.23, back],
    [east, back - 0.02, east + 0.22, front + 0.02],
    [west - 0.24, front, east + 0.23, front + 0.23],
    [west - 0.23, wing - 0.04, west, front + 0.04],
    [west - 0.02, wing - 0.23, join, wing],
    [join - 0.22, back, join, wing],
  ] satisfies Rect[]) {
    slab(scene, bounds, deepBottom - 0.14, 0.015, '#80bac4')
    slab(scene, bounds, -0.07, 0.045, coping, false)
  }

  for (const x of [13.15, 16.53, 19.91]) {
    slab(scene, [x - 0.078, 10.92, x + 0.078, 31.43], shallowBottom, shallowBottom + 0.012, '#285c79', false)
    for (const z of [10.92, 31.43]) {
      slab(scene, [x - 0.44, z - 0.068, x + 0.44, z + 0.068], shallowBottom + 0.012, shallowBottom + 0.019, '#285c79', false)
    }
  }
  for (let step = 1; step <= 6; step++) {
    const z = back + (step - 1) * 0.55
    slab(scene, [20.93, z, 22.94, z + 0.55], shallowBottom - 0.02, -step * 0.185, '#c0dae0')
    slab(scene, [20.93, z + 0.46, 22.94, z + 0.53], -step * 0.185, -step * 0.185 + 0.012, '#719fac', false)
  }
  beam(scene, [join, waterLevel + 0.014, wing], [join, waterLevel + 0.014, front], 0.027, '#e5e5cf')
  for (let i = 0, d = wing + 0.52; d < front - 0.35; i++, d += 0.63) {
    const buoy = new CylinderGeometry(0.128, 0.128, 0.28, 10).rotateX(Math.PI / 2).rotateY(poolYaw)
    buoy.translate(...at(join, waterLevel + 0.038, d))
    scene.surface(buoy, i % 3 === 0 ? '#d78343' : '#f0ebd4')
  }
}

export function buildCityPool(asphalt: string) {
  const scene = createVoxelAssemblies()
  parkingLot(scene, asphalt)
  lobby(scene)
  basin(scene)
  picnicShelter(scene)
  divingBoard(scene, 23.4, 0.74)
  divingBoard(scene, 29.9, 2.72)
  lifeguard(scene, 6.9, 17.65, '#ae5542', -Math.PI / 2)
  lifeguard(scene, 3.45, 36.23, '#447b81')
  lifeguard(scene, 26.12, 25.4, '#ae5542', Math.PI / 2)
  const { west, east, back, front } = poolDeck
  for (const [a, b] of [
    [[0, back], [west, back]], [[west, back], [west, front]], [[west, front], [east, front]],
    [[east, front], [east, back]], [[east, back], [22.78, back]],
  ] satisfies [Point, Point][]) chainLink(scene, a, b)

  const assembly = scene.finish()
  const pavement = assembly.surfaceMeshes.get(asphalt)
  pavement?.geometry.computeBoundingBox()
  const waterShape = new Shape(poolRings[0].map(([x, z]) => new Vector2(x, -z)))
  const waterGeometry = new ShapeGeometry(waterShape).rotateX(-Math.PI / 2)
  waterGeometry.translate(0, poolDeckHeight + waterLevel, 0)
  const waterMaterial = new MeshStandardMaterial({
    color: '#4daacb', roughness: 0.38, transparent: true, opacity: 0.43, depthWrite: false,
  })
  assembly.root.add(new Mesh(waterGeometry, waterMaterial))
  return {
    center: poolMapCenter, root: assembly.root, collision: assembly.collision, pavement,
    dispose() {
      assembly.dispose()
      waterGeometry.dispose()
      waterMaterial.dispose()
    },
  }
}
