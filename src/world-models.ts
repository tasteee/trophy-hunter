import { Box3, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Sphere, Vector3, type BufferGeometry, type Material, type Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { downloadModel } from './kit/house-models'
import { modelLevels, switchDistances } from './model-lods'
import { flags, onFlagsChange } from './perf-flags'
import { planWorldModels, type AuthoredTree, type WorldModel } from './world-model-layout'

type Part = { geometry: BufferGeometry; material: Material | Material[] }
/** One LOD file of a model, drawn as one InstancedMesh per mesh and material for the instances standing in its distance band. */
type Level = {
  path: string; parts: Part[]; meshes: InstancedMesh[]; active: WorldModel[]; capacity: number; requested: boolean
  /** Model-space bounding radius. */
  radius: number
  /** Per active instance: how far it stands from the camera, less its own size. Ascending once sorted. */
  reach: number[]
  /** How many of the first `active` instances can cast into the shadow map. */
  shadowCount: number
}
type Batch = { levels: Level[]; size: number }
const cellSize = 64
const visibilityRange = 220
/** Half-width of the sun's shadow box (see atmosphere.ts); an instance farther than its diagonal can cast no shadow into it. */
const shadowExtent = (lowPerformance: boolean) => (lowPerformance ? 45 : 70)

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
  const maxScale = new Map<string, number>()
  for (const cell of cells.values()) for (const { model, scale: s } of cell) maxScale.set(model, Math.max(maxScale.get(model) ?? 0, s))
  const batches = new Map<string, Batch>()
  const matrix = new Matrix4()
  const scale = new Vector3()
  let disposed = false
  const stopFlags = onFlagsChange(() => { if (last) place(last.x, last.z, last.lowPerformance) })

  function updateLevel(model: string, level: Level) {
    const { parts } = level
    if (!parts.length) return
    let { active } = level
    level.shadowCount = active.length
    if (flags.shadowRange && active.length) {
      const order = active.map((_, i) => i).sort((a, b) => level.reach[a] - level.reach[b])
      active = level.active = order.map((i) => active[i])
      level.reach = order.map((i) => level.reach[i])
      const limit = shadowExtent(lastLow) * Math.SQRT2
      level.shadowCount = level.reach.findIndex((reach) => reach > limit)
      if (level.shadowCount < 0) level.shadowCount = active.length
    }
    if (active.length > level.capacity) {
      level.meshes.forEach((mesh) => { mesh.removeFromParent(); mesh.dispose() })
      level.capacity = 2 ** Math.ceil(Math.log2(active.length))
      level.meshes = parts.map(({ geometry, material }) => {
        const mesh = new InstancedMesh(geometry, material, level.capacity)
        mesh.name = model
        // The visible instances are picked by range before uploading their transforms.
        mesh.frustumCulled = false
        // The largest instance's size, for the shadow pass (see atmosphere.enableShadows).
        mesh.userData.shadowRadius = level.radius * (maxScale.get(model) ?? 1)
        // This file decides castShadow for its meshes each update (atmosphere.enableShadows leaves them alone).
        mesh.userData.shadowManaged = true
        const first = Array.isArray(material) ? material[0] : material
        mesh.userData.castable = Boolean(first) && !(first instanceof MeshBasicMaterial) && !first.transparent
        // The shadow pass draws only the instances that can reach the shadow map; the first `shadowCount` are the nearest.
        mesh.onBeforeShadow = () => { mesh.count = level.shadowCount }
        mesh.onAfterShadow = () => { mesh.count = level.active.length }
        root.add(mesh)
        return mesh
      })
    }
    for (const mesh of level.meshes) {
      mesh.count = active.length
      mesh.visible = active.length > 0
      // No draw at all in the shadow pass when the model is small, or none of its instances can reach the shadow map.
      mesh.castShadow = mesh.userData.castable && level.shadowCount > 0
        && !(flags.smallShadows && mesh.userData.shadowRadius < flags.smallRadius)
    }
    for (const [index, item] of active.entries()) {
      matrix.makeRotationY(item.yaw).scale(scale.setScalar(item.scale)).setPosition(...item.position)
      for (const mesh of level.meshes) mesh.setMatrixAt(index, matrix)
    }
    for (const mesh of level.meshes) mesh.instanceMatrix.needsUpdate = true
  }

  function requestLevel(model: string, level: Level) {
    if (level.requested) return
    level.requested = true
    void downloadModel(level.path).then((scene) => {
      if (!scene || disposed) return
      level.parts = modelParts(scene)
      level.radius = new Box3().setFromObject(scene).getBoundingSphere(new Sphere()).radius
      refresh()
      invalidate()
    })
  }

  function batchFor(model: string) {
    let batch = batches.get(model)
    if (!batch) {
      const found = modelLevels(model)
      const paths = found?.levels ?? [model]
      batch = { size: found?.size ?? 0, levels: paths.map((path) => ({ path, parts: [], meshes: [], active: [], capacity: 0, requested: false, radius: 0, reach: [], shadowCount: 0 })) }
      batches.set(model, batch)
    }
    return batch
  }

  let lastLow = false
  let last: { x: number; z: number; lowPerformance: boolean } | undefined
  let refreshQueued = false
  /** Re-sort the instances after a level's file arrives. */
  function refresh() {
    if (refreshQueued) return
    refreshQueued = true
    queueMicrotask(() => {
      refreshQueued = false
      if (last && !disposed) place(last.x, last.z, last.lowPerformance)
    })
  }

  function place(x: number, z: number, lowPerformance: boolean) {
    lastLow = lowPerformance
    for (const batch of batches.values()) for (const level of batch.levels) { level.active.length = 0; level.reach.length = 0 }
    const radius = visibilityRange * (lowPerformance ? 0.59 : 1)
    for (let cx = Math.floor((x - radius) / cellSize); cx <= Math.floor((x + radius) / cellSize); cx++) {
      for (let cz = Math.floor((z - radius) / cellSize); cz <= Math.floor((z + radius) / cellSize); cz++) {
        const cell = cells.get(`${cx},${cz}`)
        if (!cell) continue
        for (const item of cell) {
          const dx = item.position[0] - x, dz = item.position[2] - z
          const range = Math.min(item.range, radius)
          const distance2 = dx * dx + dz * dz
          if (distance2 > range * range) continue
          const batch = batchFor(item.model)
          const lowest = batch.levels.length - 1
          // The band this instance stands in, from its own size.
          let wanted = 0
          if (lowest > 0) {
            // With LODs off every instance takes the lowest-detail file, as before.
            const [lod1, lod2] = switchDistances(batch.size * item.scale)
            wanted = distance2 >= lod2 * lod2 ? 2 : distance2 >= lod1 * lod1 ? 1 : 0
            wanted = flags.lod ? Math.min(wanted, lowest) : lowest
          }
          requestLevel(item.model, batch.levels[wanted])
          requestLevel(item.model, batch.levels[lowest])
          // Until the wanted file has arrived, the nearest coarser one stands in, then any finer one.
          let use = batch.levels[wanted].parts.length ? wanted : -1
          for (let i = wanted + 1; use < 0 && i <= lowest; i++) if (batch.levels[i].parts.length) use = i
          for (let i = wanted - 1; use < 0 && i >= 0; i--) if (batch.levels[i].parts.length) use = i
          if (use >= 0) {
            const chosen = batch.levels[use]
            chosen.active.push(item)
            chosen.reach.push(Math.sqrt(distance2) - 2 * chosen.radius * item.scale)
          }
        }
      }
    }
    for (const [model, batch] of batches) for (const level of batch.levels) updateLevel(model, level)
  }

  return {
    root,
    updateVisibility(x: number, z: number, lowPerformance: boolean) {
      last = { x, z, lowPerformance }
      place(x, z, lowPerformance)
    },
    dispose() {
      disposed = true
      stopFlags()
      root.removeFromParent()
      for (const { levels } of batches.values()) {
        for (const { meshes, parts } of levels) {
          meshes.forEach((mesh) => mesh.dispose())
          parts.forEach(({ geometry }) => geometry.dispose())
        }
      }
      root.clear()
      batches.clear()
    },
  }
}
