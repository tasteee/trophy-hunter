import { Mesh } from 'three'
import type { Group, Material, Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const urls = import.meta.glob('./assets/characters/*.glb', {
  eager: true,
  import: 'default',
  query: '?url',
}) as Record<string, string>

export function createCharacterLoader() {
  const loader = new GLTFLoader()
  const sources: Group[] = []
  let disposed = false
  return {
    load(name: string, attach: (scene: Group) => void) {
      if (typeof window === 'undefined') return
      const url = urls[`./assets/characters/${name}.glb`]
      if (!url) return
      loader.load(url, ({ scene }) => {
        if (disposed) {
          disposeModel(scene)
          return
        }
        sources.push(scene)
        attach(scene)
      }, undefined, (error) => console.warn(`Could not load ${name}`, error))
    },
    dispose() {
      disposed = true
      sources.forEach(disposeModel)
    },
  }
}

function disposeModel(root: Group) {
  const geometries = new Set<Mesh['geometry']>()
  const materials = new Set<Material>()
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    geometries.add(object.geometry)
    for (const material of [object.material].flat()) materials.add(material)
  })
  geometries.forEach((geometry) => geometry.dispose())
  materials.forEach((material) => material.dispose())
}

export function characterJoint(scene: Group, suffix: string): Object3D | undefined {
  let joint: Object3D | undefined
  scene.traverse((object) => {
    if (object.name.endsWith(`_${suffix}`)) joint = object
  })
  return joint
}
