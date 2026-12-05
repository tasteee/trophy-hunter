import { Group, InstancedMesh, Matrix4, Mesh, Vector3, type BufferGeometry, type Material, type Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { downloadModel } from './kit/house-models'
import { planWorldModels, type AuthoredTree, type WorldModel } from './world-model-layout'

type Part = { geometry: BufferGeometry; material: Material | Material[] }
type Batch = { parts: Part[]; meshes: InstancedMesh[]; active: WorldModel[]; capacity: number }
const cellSize = 64
const visibilityRange = 220

function modelParts(scene: Object3D) {
  scene.updateMatrixWorld(true)
  const parts: Part[] = []
  const byMaterial = new Map<Material, BufferGeometry[]>()
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const geometry = object.geometry.clone().applyMatrix4(object.matrixWorld)
    if (Array.isArray(object.material)) {
      parts.push({ geometry, material: object.material })
      return
    }
    const group = byMaterial.get(object.material)
    if (group) group.push(geometry)
    else byMaterial.set(object.material, [geometry])
  })
  for (const [material, geometries] of byMaterial) {
    const merged = geometries.length > 1 ? mergeGeometries(geometries) : null
    if (merged) {
      geometries.forEach((geometry) => geometry.dispose())
      parts.push({ geometry: merged, material })
    } else {
      for (const geometry of geometries) parts.push({ geometry, material })
    }
  }
  return parts
}

export function buildWorldModels(authoredTrees: readonly AuthoredTree[], invalidate: () => void) {
  const root = new Group()
  root.name = 'Shared outdoor models'
  const cells = new Map<string, WorldModel[]>()
  for (const item of planWorldModels(authoredTrees)) {
    const [x, , z] = item.position
    const key = `${Math.floor(x / cellSize)},${Math.floor(z / cellSize)}`
    const cell = cells.get(key)
    if (cell) cell.push(item)
    else cells.set(key, [item])
  }
  const batches = new Map<string, Batch>()
  const matrix = new Matrix4()
  const scale = new Vector3()
  let disposed = false

  function updateBatch(model: string, batch: Batch) {
    const { active, parts } = batch
    if (!parts.length) return
    if (active.length > batch.capacity) {
      batch.meshes.forEach((mesh) => { mesh.removeFromParent(); mesh.dispose() })
      batch.capacity = 2 ** Math.ceil(Math.log2(active.length))
      batch.meshes = parts.map(({ geometry, material }) => {
        const mesh = new InstancedMesh(geometry, material, batch.capacity)
        mesh.name = model
        // The visible instances are picked by range before uploading their transforms.
        mesh.frustumCulled = false
        root.add(mesh)
        return mesh
      })
    }
    for (const mesh of batch.meshes) {
      mesh.count = active.length
      mesh.visible = active.length > 0
    }
    for (const [index, item] of active.entries()) {
      matrix.makeRotationY(item.yaw).scale(scale.setScalar(item.scale)).setPosition(...item.position)
      for (const mesh of batch.meshes) mesh.setMatrixAt(index, matrix)
    }
    for (const mesh of batch.meshes) mesh.instanceMatrix.needsUpdate = true
  }

  return {
    root,
    updateVisibility(x: number, z: number, lowPerformance: boolean) {
      for (const batch of batches.values()) batch.active.length = 0
      const radius = visibilityRange * (lowPerformance ? 0.59 : 1)
      for (let cx = Math.floor((x - radius) / cellSize); cx <= Math.floor((x + radius) / cellSize); cx++) {
        for (let cz = Math.floor((z - radius) / cellSize); cz <= Math.floor((z + radius) / cellSize); cz++) {
          const cell = cells.get(`${cx},${cz}`)
          if (!cell) continue
          for (const item of cell) {
            const dx = item.position[0] - x, dz = item.position[2] - z
            const range = Math.min(item.range, radius)
            if (dx * dx + dz * dz > range * range) continue
            let batch = batches.get(item.model)
            if (!batch) {
              const loading: Batch = { parts: [], meshes: [], active: [], capacity: 0 }
              batch = loading
              batches.set(item.model, batch)
              void downloadModel(item.model).then((scene) => {
                if (!scene || disposed) return
                loading.parts = modelParts(scene)
                updateBatch(item.model, loading)
                if (loading.active.length) invalidate()
              })
            }
            batch.active.push(item)
          }
        }
      }
      for (const [model, batch] of batches) updateBatch(model, batch)
    },
    dispose() {
      disposed = true
      root.removeFromParent()
      for (const { meshes, parts } of batches.values()) {
        meshes.forEach((mesh) => mesh.dispose())
        parts.forEach(({ geometry }) => geometry.dispose())
      }
      root.clear()
      batches.clear()
    },
  }
}
