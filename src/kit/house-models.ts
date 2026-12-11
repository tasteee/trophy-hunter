// Loads the GLB furniture that houses are furnished with, from the sibling `models` library.
// Each file is downloaded once; every house gets its own cheap clone that shares the geometry and materials.
import { Box3, Group, LOD, Sphere, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { modelLevels, switchDistances } from '../model-lods'
import { flags, onFlagsChange } from '../perf-flags'
import type { DoorLeaf, HouseModel } from './house-render'

/** Where the library is served from. The dev server maps this to the `models` folder next to this project. */
const base = import.meta.env.VITE_MODELS_URL || `${import.meta.env.BASE_URL}models/`
export const modelsUrl = base.endsWith('/') ? base : base + '/'

const loader = new GLTFLoader()
const downloads = new Map<string, Promise<Object3D | undefined>>()

const bounds = new Box3()
const boundsSphere = new Sphere()
/** Records the prop's size on its group so the shadow pass can leave out the small ones (see atmosphere.enableShadows). */
function recordSize(group: Group, scene: Object3D) {
  if (group.userData.shadowRadius !== undefined) return
  group.userData.shadowRadius = bounds.setFromObject(scene).getBoundingSphere(boundsSphere).radius
}

export function downloadModel(path: string) {
  let found = downloads.get(path)
  if (!found) {
    found = loader.loadAsync(modelsUrl + path).then((gltf) => gltf.scene).catch(() => undefined)
    downloads.set(path, found)
  }
  return found
}

/** A group standing where the model belongs; the model fills it in once its file arrives. A missing file leaves it empty. */
export function placeHouseModel(item: HouseModel, invalidate: () => void): Group {
  const group = new Group()
  group.position.set(...item.position)
  group.rotation.y = item.yaw
  const levels = modelLevels(item.model)
  if (levels) {
    // The library has lod-1 and lod-2 for this model: a THREE.LOD swaps them by distance. Lowest detail loads first so
    // something shows at once; a level that has not arrived yet is covered by the next one down.
    const lod = new LOD()
    const distances = [0, ...switchDistances(levels.size)]
    group.add(lod)
    // With LODs off, lod-1 shows at every distance, which is what the game drew before LODs (lod-0 sits at -1 so it sorts first and loses).
    const unleveled = [-1, 0, 1e9]
    const apply = () => {
      const want = flags.lod ? distances : unleveled
      lod.levels.forEach((level, i) => { level.distance = want[levelIndex.get(level.object) ?? i] })
    }
    const levelIndex = new Map<Object3D, number>()
    if (import.meta.env.DEV) onFlagsChange(apply)
    for (const level of [...levels.levels.keys()].reverse()) {
      void downloadModel(levels.levels[level]).then((scene) => {
        if (!scene || !group.parent) return
        recordSize(group, scene)
        const object = scene.clone(true)
        levelIndex.set(object, level)
        lod.addLevel(object, flags.lod ? distances[level] : unleveled[level], 0.1)
        if (group.visible && group.parent.visible) invalidate()
      })
    }
    return group
  }
  void downloadModel(item.model).then((scene) => {
    if (!scene || !group.parent) return
    recordSize(group, scene)
    group.add(scene.clone(true))
    if (group.visible && group.parent.visible) invalidate()
  })
  return group
}

/** Library door leaves for houses and shops. Each is 36 x 82 in with its hinge axis at the origin (see models/door-leaves). */
const doorLeaves = [
  'six-panel', 'craftsman', 'farmhouse', 'modern-flush', 'modern-slot', 'nine-lite', 'plank-cottage', 'arched-lite', 'mid-century', 'dutch',
].map((name) => `door-leaves/door-leaf-${name}.glb`)
const glassLeaf = 'door-leaves/door-leaf-french-full-lite.glb'
const leafSize = { width: 0.9144, height: 2.0796 }

/**
 * A group that turns and stretches a library leaf onto a door: the leaf's hinge sits at the group's origin and the leaf
 * runs along `dir` (unit x/z) with its face out along `normal`. The library leaf has its hinge on -x and its face on +z;
 * where the wall's outside is the other way round it is mirrored.
 */
function leafFrame(dir: [number, number], normal: [number, number], width: number, height: number) {
  const [dx, dz] = dir, [nx, nz] = normal
  // Turned about Y by t, the model's +x lands on (cos t, -sin t) and its +z on (sin t, cos t).
  const plain = -dz * nx + dx * nz > 0
  const frame = new Group()
  if (plain) frame.rotation.y = Math.atan2(-dz, dx)
  else {
    frame.rotation.y = Math.atan2(dz, -dx)
    frame.scale.x = -1
  }
  frame.scale.set(frame.scale.x * width / leafSize.width, height / leafSize.height, 1)
  // The model's origin is on its interior face; the swing axis passes through the middle of the drawn slab.
  frame.position.set(-nx * 0.02, 0, -nz * 0.02)
  return frame
}

/**
 * Swaps a swinging door's drawn slab for a leaf from the model library. `group` has its origin on the hinge; the slab
 * stays until the GLB arrives (or for good if it never does), so a door is never invisible.
 */
export function attachDoorLeaf(group: Group, slab: Object3D, leaf: DoorLeaf, seed: number, invalidate: () => void) {
  const path = leaf.double ? glassLeaf : doorLeaves[Math.abs(Math.floor(seed)) % doorLeaves.length]
  void downloadModel(path).then((scene) => {
    if (!scene || !group.parent) return
    const frame = leafFrame(leaf.dir, leaf.normal, leaf.width, leaf.height)
    frame.add(scene.clone(true))
    group.add(frame)
    group.remove(slab)
    if (group.visible) invalidate()
  })
}

/** A door that does not swing (shop fronts drawn by hand): one library leaf standing shut with its hinge at `position`. */
export type StaticDoor = {
  position: [number, number, number]; dir: [number, number]; normal: [number, number]; width: number; height: number
  /** Glass shop-door leaf instead of a house one. */
  glass?: boolean; seed?: number
}

/** Library leaves for hand-built shop fronts, shown only near the player. */
export function buildStaticDoors(doors: readonly StaticDoor[], invalidate: () => void) {
  const root = new Group()
  root.name = 'Shop doors'
  const groups = doors.map((door) => {
    const group = new Group()
    group.position.set(...door.position)
    group.visible = false
    root.add(group)
    return { group, door, loaded: false }
  })
  return {
    root,
    update(x: number, z: number) {
      for (const entry of groups) {
        const near = Math.hypot(entry.door.position[0] - x, entry.door.position[2] - z) < 110
        if (near !== entry.group.visible) { entry.group.visible = near; invalidate() }
        if (!near || entry.loaded) continue
        entry.loaded = true
        const { door } = entry
        const path = door.glass ? glassLeaf : doorLeaves[Math.abs(Math.floor(door.seed ?? 0)) % doorLeaves.length]
        void downloadModel(path).then((scene) => {
          if (!scene) return
          const frame = leafFrame(door.dir, door.normal, door.width, door.height)
          frame.add(scene.clone(true))
          entry.group.add(frame)
          if (entry.group.visible) invalidate()
        })
      }
    },
  }
}
