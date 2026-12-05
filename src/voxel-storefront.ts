import {
  BoxGeometry, CanvasTexture, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3,
} from 'three'
import type { BufferGeometry, Vector3Tuple } from 'three'
import type { AuthoredTree } from './world-model-layout'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { downloadModel } from './kit/house-models'
import { isPavementColor, markPavedBox, markPavedGeometry } from './paved-ground'
import { roadRibbon } from './road-ribbon'
import { terrainHeight } from './terrain'
import { inchesToMeters } from './world-units'

export const diningChairSize: Vector3Tuple = [inchesToMeters(18), inchesToMeters(34), inchesToMeters(19)]

type VoxelBox = { from: Vector3Tuple; to: Vector3Tuple; color: string }
type Placement = { center: Vector3Tuple; size: Vector3Tuple; yaw: number }
export type VoxelModel = { dimensions: Vector3Tuple; boxes: VoxelBox[] }

const voxels = (dimensions: Vector3Tuple, ...boxes: VoxelBox[]): VoxelModel => ({ dimensions, boxes })
const part = (from: Vector3Tuple, to: Vector3Tuple, color: string): VoxelBox => ({ from, to, color })
const glass = 'glass'
const wall = '#bcb7ad'
const metal = '#656972'
const wood = '#987553'
const dark = '#292e35'
const red = '#ac343e'
const snackColors = ['#cf492d', '#e3bc51', '#729653', '#b66c88']
const snackShelfLevels = [5, 14, 23, 32]
const snackPacks = (y: number, row: number, z: number) => snackColors.map((_, col) => {
  const x = 2 + col * 7
  return part([x, y + 1, z], [x + 5, y + 5, z + 7], snackColors[(col + row) % snackColors.length])
})

export const storefrontKit = {
  solid: voxels([64, 64, 1], part([0, 0, 0], [64, 64, 1], wall)),
  window: voxels([64, 64, 1],
    part([0, 0, 0], [64, 16, 1], wall),
    part([0, 16, 0], [64, 64, 1], glass)),
  frame: voxels([64, 64, 1],
    part([0, 0, 0], [17, 64, 1], wall), part([47, 0, 0], [64, 64, 1], wall),
    part([17, 58, 0], [47, 64, 1], wall),
    part([17, 0, 0], [18, 57, 1], metal), part([46, 0, 0], [47, 57, 1], metal),
    part([17, 57, 0], [47, 58, 1], metal)),
  glassDoor: voxels([28, 57, 2],
    part([0, 0, 0], [28, 4, 2], metal), part([0, 55, 0], [28, 57, 2], metal),
    part([0, 4, 0], [2, 55, 2], metal), part([26, 4, 0], [28, 55, 2], metal),
    part([2, 4, 1], [26, 55, 2], glass), part([19, 25, 0], [27, 27, 1], dark)),
  booth: voxels([48, 32, 20],
    part([2, 0, 1], [46, 12, 19], dark), part([0, 12, 0], [48, 16, 20], red),
    part([0, 16, 15], [48, 32, 20], red)),
  chair: voxels([16, 30, 16],
    ...([0, 13].flatMap((x) => [0, 13].map((z) => part([x, 0, z], [x + 3, 16, z + 3], dark)))),
    part([0, 15, 0], [16, 18, 16], wood), part([0, 18, 13], [3, 30, 16], dark),
    part([13, 18, 13], [16, 30, 16], dark), part([3, 22, 13], [13, 29, 16], wood)),
  table: voxels([32, 22, 28],
    part([0, 19, 0], [32, 22, 28], '#dec9ad'), part([14, 2, 12], [18, 19, 16], dark),
    part([7, 0, 11], [25, 2, 17], dark), part([13, 0, 5], [19, 2, 23], dark)),
  counter: voxels([48, 32, 24],
    part([1, 0, 1], [47, 29, 23], '#d6cebf'), part([0, 29, 0], [48, 32, 24], '#a67d66')),
  register: voxels([20, 14, 10],
    part([5, 0, 2], [15, 2, 8], dark), part([8, 2, 4], [12, 8, 7], dark),
    part([0, 7, 3], [20, 14, 7], dark), part([2, 8, 7], [18, 13, 8], '#719694')),
  screen: voxels([32, 18, 3],
    part([0, 0, 0], [32, 18, 2], dark), part([1, 1, 2], [31, 17, 3], '#e3dfd3')),
  pendant: voxels([10, 20, 10],
    part([4, 7, 4], [6, 20, 6], dark), part([2, 4, 2], [8, 8, 8], red),
    part([0, 0, 0], [10, 4, 10], red), part([2, 0, 2], [8, 1, 8], '#fff0c6')),
  pump: voxels([32, 48, 24],
    part([2, 0, 2], [30, 5, 22], dark), part([4, 5, 4], [28, 44, 20], '#d7d8ce'),
    part([4, 37, 3], [28, 48, 21], red), part([8, 25, 20], [24, 36, 22], dark),
    part([10, 28, 22], [22, 34, 23], '#93aba1'),
    part([25, 12, 20], [28, 30, 22], dark), part([5, 8, 20], [27, 12, 22], dark)),
  bollard: voxels([4, 20, 4],
    part([0, 0, 0], [4, 19, 4], '#d89f2f'), part([0, 19, 0], [4, 20, 4], '#ebbc58')),
  // Vehicle parts meet edge to edge so their exterior faces never compete for depth.
  sedan: voxels([19, 15, 45],
    part([0, 3, 1], [19, 8, 44], '#ad4547'),
    part([1, 3, 0], [18, 5, 1], metal), part([1, 3, 44], [18, 5, 45], metal),
    part([2, 8, 12], [17, 12, 22], '#45525c'), part([2, 8, 23], [17, 12, 33], '#45525c'),
    part([3, 8, 22], [16, 12, 23], '#45525c'),
    part([3, 12, 15], [16, 14, 30], '#ad4547'),
    part([2, 8, 22], [3, 12, 23], '#ad4547'), part([16, 8, 22], [17, 12, 23], '#ad4547'),
    part([1, 6, 0], [5, 8, 1], '#eddfbb'), part([14, 6, 0], [18, 8, 1], '#eddfbb'),
    part([1, 6, 44], [5, 8, 45], red), part([14, 6, 44], [18, 8, 45], red),
    ...[6, 33].flatMap((z) => [0, 16].map((x) => part([x, 0, z], [x + 3, 3, z + 6], dark)))),
  pickup: voxels([20, 18, 52],
    part([0, 3, 1], [20, 8, 51], '#e0d5bd'),
    part([1, 3, 0], [19, 5, 1], metal), part([1, 3, 51], [19, 5, 52], metal),
    part([1, 8, 11], [19, 12, 28], '#45525c'),
    part([2, 12, 12], [18, 17, 27], '#45525c'), part([2, 17, 14], [18, 18, 27], '#e0d5bd'),
    part([0, 8, 28], [3, 11, 50], '#e0d5bd'), part([17, 8, 28], [20, 11, 50], '#e0d5bd'),
    part([3, 8, 29], [17, 9, 50], dark),
    part([0, 8, 50], [20, 11, 51], '#e0d5bd'), part([0, 10, 51], [20, 11, 52], '#e0d5bd'),
    part([3, 8, 51], [17, 10, 52], '#e0d5bd'),
    part([0, 7, 0], [5, 9, 1], '#eddfbb'), part([15, 7, 0], [20, 9, 1], '#eddfbb'),
    part([0, 6, 51], [3, 10, 52], red), part([17, 6, 51], [20, 10, 52], red),
    ...[7, 37].flatMap((z) => [0, 17].map((x) => part([x, 0, z], [x + 3, 3, z + 7], dark)))),
  cooler: voxels([32, 52, 22],
    part([0, 0, 0], [32, 52, 4], dark),
    part([0, 0, 4], [32, 6, 22], dark), part([0, 46, 4], [32, 52, 22], dark),
    part([0, 6, 4], [2, 46, 22], metal), part([30, 6, 4], [32, 46, 22], metal),
    ...[7, 16, 25, 34].flatMap((y, row) => [
      part([2, y, 4], [30, y + 1, 20], metal),
      ...['#c97e46', '#ad3d42', '#5e8c75', '#c9bfad', '#6490b1'].map((color, col) => {
        const x = 4 + col * 5
        return part([x, y + 1, 10], [x + 3, y + 7, 18], row % 2 ? color : '#729694')
      }),
    ]),
    part([2, 6, 20], [30, 46, 21], glass), part([26, 21, 21], [28, 34, 22], metal)),
  snackRack: voxels([32, 37, 22],
    part([0, 0, 0], [32, 4, 22], dark), part([0, 4, 10], [32, 37, 12], metal),
    ...snackShelfLevels.flatMap((y, row) => [
      part([0, y, 0], [32, y + 1, 22], '#d8cebf'),
      ...snackPacks(y, row, 2), ...snackPacks(y, row, 13),
    ])),
  wallSnackRack: voxels([32, 37, 11],
    part([0, 0, 0], [32, 4, 11], dark), part([0, 4, 10], [32, 37, 11], metal),
    ...snackShelfLevels.flatMap((y, row) => [
      part([0, y, 0], [32, y + 1, 11], '#d8cebf'),
      ...snackPacks(y, row, 2),
    ])),
  chipRack: voxels([32, 40, 14],
    part([0, 0, 0], [32, 4, 14], dark), part([0, 4, 0], [32, 40, 2], metal),
    part([0, 4, 2], [2, 40, 13], dark), part([30, 4, 2], [32, 40, 13], dark),
    ...[5, 13, 21, 29].flatMap((y, row) => [
      part([2, y, 2], [30, y + 1, 14], metal),
      part([2, y + 1, 13], [30, y + 2, 14], '#aeb2ac'),
      ...[4, 13, 22].flatMap((x, column) => {
        const bag = ['#c94332', '#d9ab39', '#39786a', '#375e89'][(column + row) % 4]
        return [
          part([x + 1, y + 1, 6], [x + 6, y + 7, 11], bag),
          part([x, y + 2, 5], [x + 7, y + 6, 12], bag),
          part([x + 1, y + 7, 8], [x + 6, y + 8, 10], bag),
          part([x + 1, y + 3, 12], [x + 6, y + 5, 13], '#eedabc'),
        ]
      }),
    ])),
  sodaDispenser: voxels([32, 27, 19],
    part([0, 0, 0], [32, 2, 19], metal), part([0, 2, 0], [32, 27, 7], dark),
    part([0, 16, 7], [32, 27, 16], dark),
    ...['#af4139', '#557b49', '#788da6', '#bf7355', '#6f566b'].flatMap((color, col) => {
      const x = 3 + col * 5
      return [part([x, 21, 16], [x + 4, 25, 17], color), part([x + 1, 14, 13], [x + 3, 16, 15], metal)]
    })),
  sandwichDisplay: voxels([48, 23, 24],
    part([0, 0, 0], [48, 3, 24], metal), part([0, 3, 17], [48, 22, 18], glass),
    part([0, 3, 17], [2, 23, 19], metal), part([46, 3, 17], [48, 23, 19], metal),
    part([0, 21, 4], [48, 22, 18], glass),
    ...['#7e9e55', '#b96c51', '#dcb47e', '#8c9852', '#ab7946', '#c39b77'].map((color, col) => {
      const x = 2 + col * 8
      return part([x, 3, 5], [x + 5, 5, 14], color)
    })),
  blizzardMixer: voxels([20, 37, 22],
    part([0, 0, 0], [20, 4, 22], metal), part([2, 4, 1], [18, 31, 8], '#b1b4b2'),
    part([0, 28, 1], [20, 37, 20], red), part([13, 30, 20], [17, 34, 21], dark),
    part([9, 10, 14], [11, 28, 16], metal), part([6, 4, 11], [14, 6, 20], '#eee2d0')),
  toppingRack: voxels([56, 15, 16],
    part([0, 0, 0], [56, 2, 16], metal), part([0, 2, 0], [56, 15, 2], dark),
    part([0, 2, 14], [56, 9, 16], metal),
    ...['#755141', '#c6976c', '#a04d47', '#c8b77b', '#645450', '#b97754', '#d1bca0'].map((color, col) => {
      const x = 1 + col * 8
      return part([x, 3, 3], [x + 6, 9, 13], color)
    })),
}

export function createVoxelAssemblies() {
  const root = new Group()
  const trees: AuthoredTree[] = []
  const hulls: BufferGeometry[] = []
  const curbHulls: BufferGeometry[] = []
  const geometry = new BoxGeometry()
  const placements = new Map<string, Placement[]>()
  const materials: (MeshBasicMaterial | MeshStandardMaterial)[] = []
  const textures: CanvasTexture[] = []
  const detailGeometries: BufferGeometry[] = []
  const surfaces = new Map<string, BufferGeometry[]>()
  const libraryModels: { model: string; position: Vector3Tuple; yaw: number; pitch: number }[] = []

  function matrixFor({ center, size, yaw }: Placement, pitch = 0) {
    const matrix = new Matrix4().makeRotationY(yaw)
    if (pitch) matrix.multiply(new Matrix4().makeRotationX(pitch))
    matrix.scale(new Vector3(...size))
    matrix.setPosition(...center)
    return matrix
  }

  function solid(center: Vector3Tuple, size: Vector3Tuple, yaw = 0, pitch = 0) {
    const hull = geometry.clone().applyMatrix4(matrixFor({ center, size, yaw }, pitch))
    hulls.push(hull)
  }

  function box(center: Vector3Tuple, size: Vector3Tuple, color: string, collides = false, yaw = 0) {
    const placement = { center, size, yaw }
    // A low gray slab on the ground (a sidewalk, pad or apron) is pavement: no grass or trees through it.
    if (size[1] < 0.6 && size[0] > 0.4 && size[2] > 0.4 && isPavementColor(color)) {
      const ground = terrainHeight(center[0], center[2])
      if (center[1] - size[1] / 2 < ground + 0.25) markPavedBox(center[0], center[2], size[0], size[2], yaw)
    }
    const existing = placements.get(color)
    if (existing) existing.push(placement)
    else placements.set(color, [placement])
    if (collides) solid(center, size, yaw)
  }

  function model(asset: VoxelModel, base: Vector3Tuple, size: Vector3Tuple, yaw = 0, colors: Record<string, string> = {}) {
    const scale = asset.dimensions.map((n, i) => size[i] / n)
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    for (const { from, to, color } of asset.boxes) {
      const x = ((from[0] + to[0]) / 2 - asset.dimensions[0] / 2) * scale[0]
      const z = ((from[2] + to[2]) / 2 - asset.dimensions[2] / 2) * scale[2]
      box([base[0] + x * cos + z * sin, base[1] + (from[1] + to[1]) / 2 * scale[1], base[2] - x * sin + z * cos],
        [(to[0] - from[0]) * scale[0], (to[1] - from[1]) * scale[1], (to[2] - from[2]) * scale[2]], colors[color] ?? color, false, yaw)
    }
  }

  /** A model from the shared models library (origin on the ground at its centre, facing +Z). Loaded when finished. */
  function libraryModel(model: string, position: Vector3Tuple, yaw = 0, pitch = 0) {
    libraryModels.push({ model, position, yaw, pitch })
  }

  function sign(center: Vector3Tuple, size: [number, number], yaw: number,
    paint: (ctx: CanvasRenderingContext2D) => void, resolution: [number, number] = [512, 128]) {
    const canvas = document.createElement('canvas')
    const [pixelWidth, pixelHeight] = resolution
    canvas.width = pixelWidth
    canvas.height = pixelHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    paint(ctx)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
    const plane = new PlaneGeometry(...size)
    const mesh = new Mesh(plane, material)
    mesh.position.set(...center)
    mesh.rotation.y = yaw
    root.add(mesh)
    detailGeometries.push(plane)
    materials.push(material)
    textures.push(texture)
  }

  function surface(meshGeometry: BufferGeometry, color: string, collides = false, kind: 'wall' | 'curb' = 'wall') {
    if (isPavementColor(color)) markPavedGeometry(meshGeometry)
    const existing = surfaces.get(color)
    if (existing) existing.push(meshGeometry)
    else surfaces.set(color, [meshGeometry])
    if (collides) (kind === 'curb' ? curbHulls : hulls).push(meshGeometry.clone())
  }

  function finish() {
    for (const { model, position, yaw, pitch } of libraryModels) {
      const group = new Group()
      group.position.set(...position)
      group.rotation.set(pitch, yaw, 0, 'YXZ')
      root.add(group)
      // Clones share the downloaded geometry and materials, which the library cache owns.
      void downloadModel(model).then((scene) => { if (scene) group.add(scene.clone(true)) })
    }
    const surfaceMeshes = new Map<string, Mesh>()
    for (const [color, geometries] of surfaces) {
      const merged = mergeGeometries(geometries)
      geometries.forEach((item) => item.dispose())
      const material = new MeshStandardMaterial({ color, roughness: 1 })
      const mesh = new Mesh(merged, material)
      root.add(mesh)
      surfaceMeshes.set(color, mesh)
      materials.push(material)
      detailGeometries.push(merged)
    }
    for (const [color, boxes] of placements) {
      const glazing = color === glass
      const material = new MeshStandardMaterial({
        color: new Color(glazing ? '#9ab5be' : color), roughness: glazing ? 0.22 : 0.85,
        transparent: glazing, opacity: glazing ? 0.23 : 1, depthWrite: !glazing,
      })
      materials.push(material)
      if (glazing) {
        // Keep the panes individually sortable as the camera crosses the facade.
        for (const placement of boxes) {
          const mesh = new Mesh(geometry, material)
          mesh.applyMatrix4(matrixFor(placement))
          root.add(mesh)
        }
      } else {
        const mesh = new InstancedMesh(geometry, material, boxes.length)
        boxes.forEach((placement, index) => mesh.setMatrixAt(index, matrixFor(placement)))
        mesh.computeBoundingSphere()
        root.add(mesh)
      }
    }
    function buildCollision(list: BufferGeometry[]) {
      if (!list.length) return undefined
      for (const item of list) {
        item.deleteAttribute('normal')
        item.deleteAttribute('uv')
      }
      const merged = mergeGeometries(list)
      list.forEach((item) => item.dispose())
      const result = {
        vertices: new Float32Array(merged.getAttribute('position').array),
        indices: new Uint32Array(merged.index!.array),
      }
      merged.dispose()
      return result
    }
    const collision = buildCollision(hulls) ?? { vertices: new Float32Array(), indices: new Uint32Array() }
    const curbCollision = buildCollision(curbHulls)
    return {
      root, collision, curbCollision, surfaceMeshes, trees,
      dispose() {
        root.removeFromParent()
        geometry.dispose()
        detailGeometries.forEach((item) => item.dispose())
        materials.forEach((material) => material.dispose())
        textures.forEach((texture) => texture.dispose())
      },
    }
  }

  return { box, model, libraryModel, sign, solid, surface, finish, trees }
}

export type VoxelAssembly = ReturnType<typeof createVoxelAssemblies>

export function textSign(scene: VoxelAssembly, center: Vector3Tuple, size: [number, number], yaw: number,
  text: string, color: string, background?: string) {
  scene.sign(center, size, yaw, (ctx) => {
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, 512, 128)
    }
    ctx.font = 'bold 76px Arial'
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 256, 67, 492)
  })
}

export function pavement(scene: VoxelAssembly, x1: number, x2: number, z1: number, z2: number, color: string, offset = 0.045) {
  const x = (x1 + x2) / 2
  const surface = roadRibbon([x, z1], [x, z2], x2 - x1, offset)
  if (surface) scene.surface(surface.mesh, color)
}
