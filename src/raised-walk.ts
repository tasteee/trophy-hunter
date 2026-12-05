import { terrainPatch } from './road-ribbon'
import type { VoxelAssembly } from './voxel-storefront'

type Point = [x: number, z: number]

export function raisedWalk(
  scene: VoxelAssembly, start: Point, end: Point, innerStart: Point, innerEnd: Point, color: string,
  { base = 0.075, top = 0.22, ramp = 1.25 } = {},
) {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1])
  const rampFraction = Math.min(ramp / length, 0.5)
  const bevel = 0.075 / Math.hypot(innerStart[0] - start[0], innerStart[1] - start[1])
  const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const at = (along: number, across: number) => mix(mix(start, end, along), mix(innerStart, innerEnd, along), across)
  const runs = [[0, rampFraction, base, top], [rampFraction, 1 - rampFraction, top, top], [1 - rampFraction, 1, top, base]]
  const strips = [[0, bevel, false, true], [bevel, 1 - bevel, true, true], [1 - bevel, 1, true, false]] as const
  for (const [from, to, low, high] of runs) {
    if (from === to) continue
    for (const [left, right, leftTop, rightTop] of strips) {
      const a = at(from, left)
      const b = at(to, left)
      const c = at(to, right)
      const d = at(from, right)
      // Split into planar sections so each clipped ground face retains the ramp and curb profile.
      const triangles = [
        { points: [a, b, d], heights: [leftTop ? low : base, leftTop ? high : base, rightTop ? low : base] },
        { points: [b, c, d], heights: [leftTop ? high : base, rightTop ? high : base, rightTop ? low : base] },
      ]
      for (const { points, heights } of triangles) {
        const [[x, z], [bx, bz], [cx, cz]] = points
        const cross = (bx - x) * (cz - z) - (bz - z) * (cx - x)
        if (cross < 0) points.reverse()
        const mesh = terrainPatch(points, (px, pz) => {
          const u = ((px - x) * (cz - z) - (pz - z) * (cx - x)) / cross
          const v = ((bx - x) * (pz - z) - (bz - z) * (px - x)) / cross
          return heights[0] + (heights[1] - heights[0]) * u + (heights[2] - heights[0]) * v
        })
        if (mesh) scene.surface(mesh, leftTop && rightTop ? color : '#a29782', true, 'curb')
      }
    }
  }
}
