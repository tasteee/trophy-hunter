import { Group, Mesh } from 'three'
import type { Object3D, Vector3Tuple } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import compactSedanUrl from './assets/models/compact-sedan-silver.glb?url'
import { applyAppearance, assetZones, normalizeAppearance } from './appearance'
import type { Appearance } from './appearance'
import { loadSave, writeSave } from './save'
import { terrainHeight } from './terrain'
import type { VoxelAssembly } from './voxel-storefront'

/** Library vehicles the game can place. Keys are the stable library asset IDs; the GLB is shared by every placement. */
const vehicleAssets: Record<string, { url: string; size: Vector3Tuple }> = {
  // Compact Sedan (models/cars). One GLB for every paint job; paint is per placement.
  '5eadcfd6-ed77-509a-b898-fcee3c70578a': { url: compactSedanUrl, size: [1.809, 1.419, 4.881] },
}
export const compactSedan = '5eadcfd6-ed77-509a-b898-fcee3c70578a'

/** A placed vehicle. `appearance` is the authored look; a saved look for the same `instanceId` replaces it. */
export type VehiclePlacement = {
  instanceId: string
  assetId: string
  position: Vector3Tuple
  yaw: number
  pitch: number
  appearance?: Appearance
}

export type VehiclePlacements = VehiclePlacement[]

export function placeVehicle(scene: VoxelAssembly, list: VehiclePlacements,
  placement: Omit<VehiclePlacement, 'pitch'> & { pitch?: number }) {
  const { size } = vehicleAssets[placement.assetId]
  const pitch = placement.pitch ?? 0
  const [x, y, z] = placement.position
  const rise = size[1] / 2 * Math.cos(pitch)
  const forward = size[1] / 2 * Math.sin(pitch)
  scene.solid([x + forward * Math.sin(placement.yaw), y + rise, z + forward * Math.cos(placement.yaw)], size, placement.yaw, pitch)
  list.push({ ...placement, pitch })
}

/** Parks a vehicle on the ground at x, z, tilted to match the terrain under its wheels. */
export function parkVehicle(scene: VoxelAssembly, list: VehiclePlacements, instanceId: string, assetId: string,
  x: number, z: number, pavementLift: number, appearance?: Appearance) {
  const half = vehicleAssets[assetId].size[2] * 0.32
  const frontY = terrainHeight(x, z + half)
  const rearY = terrainHeight(x, z - half)
  const pitch = Math.atan2(rearY - frontY, 2 * half)
  placeVehicle(scene, list, { instanceId, assetId, position: [x, (frontY + rearY) / 2 + pavementLift, z], yaw: 0, pitch, appearance })
}

/** The look a placement shows now: the saved look if there is one, else the authored one. */
export function lookFor(placement: VehiclePlacement): Appearance | undefined {
  const saved = loadSave().vehicleAppearance[placement.instanceId]
  return saved ? normalizeAppearance(saved, assetZones[placement.assetId]) : normalizeAppearance(placement.appearance, assetZones[placement.assetId])
}

const live = new Map<string, { object: Object3D; assetId: string }>()

/**
 * Edits one placed car, live, and saves it. `undefined` resets: the saved look is removed, which restores the
 * placement's authored look. Pass `{ zones: {} }` for the model's factory paint. Only that instance changes;
 * the GLB is not reloaded and placement, collision and pivots are untouched.
 */
export function setVehicleAppearance(instanceId: string, appearance: Appearance | undefined) {
  const save = loadSave()
  if (appearance) save.vehicleAppearance[instanceId] = appearance
  else delete save.vehicleAppearance[instanceId]
  writeSave(save, true)
  const car = live.get(instanceId)
  if (car) applyAppearance(car.object, car.assetId, appearance && normalizeAppearance(appearance, assetZones[car.assetId]))
}

export function loadVehicles(sites: { root: Group; vehicles: VehiclePlacements }[]) {
  const loader = new GLTFLoader()
  let disposed = false
  const cleanups: (() => void)[] = []

  for (const [assetId, { url }] of Object.entries(vehicleAssets)) {
    loader.load(url, ({ scene }) => {
      const groups: Group[] = []
      const owned: Object3D[] = []
      const ids: string[] = []
      const release = () => {
        ids.forEach((id) => live.delete(id))
        owned.forEach((object) => applyAppearance(object, assetId, undefined))
        groups.forEach((group) => group.removeFromParent())
        scene.traverse((object) => {
          if (!(object instanceof Mesh)) return
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach((material) => material.dispose())
        })
      }
      if (disposed) return release()
      cleanups.push(release)
      for (const { root, vehicles } of sites) {
        const group = new Group()
        for (const placement of vehicles.filter((v) => v.assetId === assetId)) {
          const car = scene.clone()
          car.name = placement.instanceId
          car.position.set(...placement.position)
          car.rotation.set(placement.pitch, placement.yaw, 0, 'YXZ')
          const report = applyAppearance(car, assetId, lookFor(placement))
          for (const { zone, reason } of report.skipped) console.warn(`${placement.instanceId}: skipped ${zone} (${reason})`)
          live.set(placement.instanceId, { object: car, assetId })
          ids.push(placement.instanceId)
          owned.push(car)
          group.add(car)
        }
        groups.push(group)
        root.add(group)
      }
    }, undefined, (error) => console.error(`Could not load vehicle ${assetId}`, error))
  }
  return () => {
    disposed = true
    cleanups.splice(0).forEach((release) => release())
  }
}
