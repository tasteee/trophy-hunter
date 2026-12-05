// Loads the GLB furniture that houses are furnished with, from the sibling `models` library.
// Each file is downloaded once; every house gets its own cheap clone that shares the geometry and materials.
import { Group, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { HouseModel } from './house-render'

/** Where the library is served from. The dev server maps this to the `models` folder next to this project. */
const base = import.meta.env.VITE_MODELS_URL || `${import.meta.env.BASE_URL}models/`
export const modelsUrl = base.endsWith('/') ? base : base + '/'

const loader = new GLTFLoader()
const downloads = new Map<string, Promise<Object3D | undefined>>()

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
  void downloadModel(item.model).then((scene) => {
    if (!scene || !group.parent) return
    group.add(scene.clone(true))
    if (group.visible && group.parent.visible) invalidate()
  })
  return group
}
