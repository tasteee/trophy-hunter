import { Group, Mesh } from 'three'
import type { Vector3Tuple } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import carUrl from './assets/roomie/car-01b387ed.glb?url'
import gasPumpUrl from './assets/roomie/gas-pump-2-56c7e993.glb?url'
import roomieCatalog from './assets/roomie/catalog.json'
import { terrainHeight } from './terrain'
import type { VoxelAssembly } from './voxel-storefront'

const pump = roomieCatalog.models['56c7e993cf530458c95c3a5c79fef4180efc806bed27a4a2eb2a285cd37018be']
const car = roomieCatalog.models['01b387edd7fdd1b54b178edd58ef8ea7f52dd877bb2ea60db1b0bcf011d76ec1']

type FuelProp = 'pump' | 'car'
type Placement = { position: Vector3Tuple; yaw: number; pitch: number }
export type FuelProps = Record<FuelProp, Placement[]>

export function placeFuelProp(scene: VoxelAssembly, props: FuelProps, kind: FuelProp, position: Vector3Tuple,
  yaw: number, pitch = 0) {
  const { width, height, depth } = (kind === 'pump' ? pump : car).dimensionsMeters
  const rise = height / 2 * Math.cos(pitch)
  const forward = height / 2 * Math.sin(pitch)
  scene.solid([position[0] + forward * Math.sin(yaw), position[1] + rise, position[2] + forward * Math.cos(yaw)],
    [width, height, depth], yaw, pitch)
  props[kind].push({ position, yaw, pitch })
}

export function parkFuelCar(scene: VoxelAssembly, props: FuelProps, x: number, z: number, pavementLift: number) {
  const halfWheelbase = car.dimensionsMeters.depth * 0.32
  const frontY = terrainHeight(x, z + halfWheelbase)
  const rearY = terrainHeight(x, z - halfWheelbase)
  const pitch = Math.atan2(rearY - frontY, 2 * halfWheelbase)
  placeFuelProp(scene, props, 'car', [x, (frontY + rearY) / 2 + pavementLift, z], 0, pitch)
}

export function loadFuelProps(sites: { root: Group; props: FuelProps }[]) {
  const loader = new GLTFLoader()
  const cleanups: (() => void)[] = []
  let disposed = false

  for (const [kind, url] of [['pump', gasPumpUrl], ['car', carUrl]] as const) {
    loader.load(url, ({ scene }) => {
      const groups: Group[] = []
      const release = () => {
        groups.forEach((group) => group.removeFromParent())
        scene.traverse((object) => {
          if (!(object instanceof Mesh)) return
          object.geometry.dispose()
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          materials.forEach((material) => material.dispose())
        })
      }
      if (disposed) {
        release()
        return
      }
      cleanups.push(release)
      for (const { root, props } of sites) {
        const group = new Group()
        for (const { position, yaw, pitch } of props[kind]) {
          const model = scene.clone()
          model.position.set(...position)
          model.rotation.set(pitch, yaw, 0, 'YXZ')
          group.add(model)
        }
        groups.push(group)
        root.add(group)
      }
    }, undefined, (error) => console.error(`Could not load the Roomie fuel station ${kind}`, error))
  }

  return () => {
    disposed = true
    cleanups.splice(0).forEach((release) => release())
  }
}
