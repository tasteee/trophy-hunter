import { BoxGeometry, CylinderGeometry, Shape, ShapeGeometry } from 'three'
import type { Vector3Tuple } from 'three'
import { roadRibbon } from './road-ribbon'
import { raisedWalk } from './raised-walk'
import { terrainHeight } from './terrain'
import { createVoxelAssemblies, textSign } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'
import { addDoublePair } from './shop-doors'

type Point = [number, number]
type Style = 'arch' | 'italian' | 'brick' | 'timber' | 'transom' | 'metal' | 'porch' | 'boarded'
type Bay = {
  span: [number, number]
  height: number
  color: string
  style: Style
  sign?: string
  trim?: string
  canopy?: string
  windows?: number
  balcony?: boolean
  upperFloor?: boolean
  archedGround?: boolean
  cornerEntry?: boolean
  emblem?: string
  depth?: number
}

const north: Bay[] = [
  { span: [-33.2, -19.3], height: 7.15, color: '#915b45', style: 'brick', canopy: '#bbb4a3', windows: 0 },
  { span: [-19.3, -9.4], height: 9.4, color: '#ddd9cd', style: 'italian', windows: 3, balcony: true },
  { span: [-9.4, 0.9], height: 5.1, color: '#c9bfae', style: 'transom', sign: 'KIRKLAND BARBER SHOP' },
  { span: [0.9, 15.8], height: 4.95, color: '#d6cdb8', style: 'transom', sign: 'WESTWARD' },
  { span: [15.8, 24.3], height: 5.8, color: '#d5ccb6', style: 'italian', windows: 0 },
  { span: [24.3, 36.2], height: 6.35, color: '#b9ad94', style: 'porch', canopy: '#875f44', emblem: '★' },
  { span: [36.2, 45.4], height: 6.25, color: '#d4c9b1', style: 'transom', sign: 'TEXAS RURAL LIVING' },
  { span: [45.4, 58.45], height: 10.2, color: '#a58c6d', style: 'italian', sign: 'JW HARDIN WINE COMPANY', trim: '#e1d1b1', windows: 5, depth: 16 },
]

const east: Bay[] = [
  { span: [-7.2, 7.23], height: 5.95, color: '#835c3d', style: 'timber', trim: '#c2ac84' },
  { span: [-26.2, -7.2], height: 6.05, color: '#a0a296', style: 'transom', sign: 'F110 FITNESS', canopy: '#77796e' },
  { span: [-36.2, -26.2], height: 5.25, color: '#bca482', style: 'porch', trim: '#a69171' },
  { span: [-46.8, -36.2], height: 8.25, color: '#a6604a', style: 'italian', trim: '#bfa78a', windows: 2, canopy: '#6d4d3b', emblem: '◆' },
  { span: [-55.2, -46.8], height: 5.05, color: '#a8895d', style: 'transom', trim: '#526758' },
  { span: [-69.68, -55.2], height: 5.8, color: '#687569', style: 'boarded', sign: 'STONE EAGLE BEER GARDEN', trim: '#889185', canopy: '#657367' },
]

const south: Bay[] = [
  { span: [-32.65, -21.4], height: 10.15, color: '#a25f51', style: 'arch', sign: 'STARBEAU’S', trim: '#b7a285', windows: 3, depth: 24, archedGround: true, cornerEntry: true },
  { span: [-21.4, -13.9], height: 7.45, color: '#9da591', style: 'transom', sign: 'INSURANCE', upperFloor: true, trim: '#c1c4b2' },
  { span: [-13.9, 1.7], height: 6.75, color: '#c8c1aa', style: 'transom', sign: 'COMANCHE EVENT CENTER', canopy: '#45565d' },
  { span: [1.7, 11.7], height: 8.12, color: '#b2a07f', style: 'italian', windows: 4, trim: '#ded0ad', canopy: '#8a806e' },
  { span: [11.7, 21.7], height: 7.6, color: '#e1ddd0', style: 'arch', windows: 3, trim: '#4a504e' },
  { span: [21.7, 30.3], height: 6.3, color: '#957358', style: 'brick', canopy: '#8c6147' },
  { span: [30.3, 37.9], height: 5.65, color: '#b6bab7', style: 'metal', sign: 'R & R ROOFING' },
  { span: [37.9, 47.5], height: 5.45, color: '#697256', style: 'metal' },
  { span: [47.5, 59.2], height: 12.7, color: '#ad9576', style: 'italian', trim: '#ccba9e', windows: 4, depth: 16 },
]

// Keep the surveyed outlines behind the modeled street walls. The east block
// already includes Stone Eagle, whose individual outline overlaps the block.
const rearCuts: { center: Point; axis: 0 | 1; boundary: number; sign: number }[] = [
  { center: [19.34, -103.12], axis: 1, boundary: -95.4, sign: -1 },
  { center: [102.09, -28.93], axis: 0, boundary: 86.65, sign: 1 },
  { center: [11.69, 72.78], axis: 1, boundary: 50.75, sign: 1 },
  { center: [-63.5, -98.95], axis: 1, boundary: -95.05, sign: -1 },
]
const near = ([x, z]: number[], [cx, cz]: Point) => Math.hypot(x - cx, z - cz) < 0.15
export const hasModeledFrontage = (center: number[]) => rearCuts.some((cut) => near(center, cut.center))

export function frontageFootprint(rings: number[][][], center: number[]) {
  if (near(center, [97.43, -57.6])) return []
  const cut = rearCuts.find((item) => near(center, item.center))
  if (!cut) return rings
  const { axis, boundary, sign } = cut
  return rings.flatMap((ring) => {
    const rear: number[][] = []
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1]
      const b = ring[i]
      const from = sign * (a[axis] - boundary)
      const to = sign * (b[axis] - boundary)
      if (from >= 0) rear.push(a)
      if (from * to < 0) rear.push(a.map((value, j) => value + (b[j] - value) * from / (from - to)))
    }
    return rear.length >= 3 ? [[...rear, rear[0]]] : []
  })
}

function streetFront(scene: VoxelAssembly, edge: number, yaw: number, bays: Bay[], curb?: 'parking' | 'rail' | 'parallel') {
  const cos = Math.round(Math.cos(yaw))
  const sin = Math.round(Math.sin(yaw))
  const world = (along: number, out: number): Point => sin ? [edge + out * sin, along] : [along, edge + out * cos]
  const all = bays.flatMap(({ span }) => span)
  const start = Math.min(...all)
  const end = Math.max(...all)
  const walkWidth = curb === 'rail' ? 4.4 : 2.9
  raisedWalk(scene, world(start, walkWidth), world(end, walkWidth), world(start, 0), world(end, 0), '#b9ad96')
  for (let p = start + 1.5; p < end - 1.4; p += 3.1) {
    const joint = roadRibbon(world(p, 0.15), world(p, walkWidth - 0.15), 0.025, 0.227)
    if (joint) scene.surface(joint.mesh, '#918776')
  }
  if (curb === 'parking') {
    const parking = roadRibbon(world(start + 0.4, 5.1), world(end - 0.5, 5.1), 4.41, 0.065)
    if (parking) scene.surface(parking.mesh, '#66645e')
    for (let p = start + 3.5; p < end - 1.5; p += 3.4) {
      const stripe = roadRibbon(world(p, 3.14), world(p - 1.72, 7.17), 0.085, 0.082)
      if (stripe) scene.surface(stripe.mesh, '#d5cdba')
    }
  }
  if (curb === 'parallel') {
    const curbLane = roadRibbon(world(start + 0.25, 4.75), world(end - 0.25, 4.75), 3.75, 0.066)
    if (curbLane) scene.surface(curbLane.mesh, '#66645e')
  }
  if (curb === 'rail') {
    for (let p = start + 2.5; p + 6.5 < end - 1.5; p += 9.4) {
      const z = edge - 2.62
      const rail = new BoxGeometry(6.5, 0.045, 0.045)
      const rise = terrainHeight(p + 6.5, z) - terrainHeight(p, z)
      rail.rotateZ(Math.atan2(rise, 6.5)).translate(p + 3.25, terrainHeight(p, z) + rise / 2 + 0.89, z)
      scene.surface(rail, '#41443d')
      for (let i = 0; i <= 25; i++) {
        const x = p + i * 0.26
        scene.box([x, terrainHeight(x, z) + 0.51, z], [0.032, 0.75, 0.035], '#41443d')
      }
      const pitch = Math.atan2(rise, 6.5)
      scene.solid([p + 3.25, terrainHeight(p, z) + rise / 2 + 0.49, z], [0.065, 0.91, 6.5], Math.PI / 2, -pitch)
    }
  }

  for (const bay of bays) {
    const [left, right] = bay.span
    const mid = (left + right) / 2
    const width = right - left
    const { height, color, style, sign, trim = '#b6a58d', canopy = '#4e4c40', depth = 8.1 } = bay
    const y = terrainHeight(...world(mid, 0)) + 0.11
    const base = Math.min(...[left, mid, right].flatMap((a) =>
      [0, -depth].map((out) => terrainHeight(...world(a, out))))) - 0.12
    const at = (u: number, up: number, out: number): Vector3Tuple => {
      const [x, z] = world(mid + u * (sin ? -sin : cos), out)
      return [x, y + up, z]
    }
    const part = (u: number, up: number, out: number, w: number, h: number, d: number, tint: string, solid = false) =>
      scene.box(at(u, up, out), [w, h, d], tint, solid, yaw)
    const windowGlass = '#3f4846'
    const frame = style === 'boarded' ? '#624b35' : style === 'metal' ? '#b0afa4' : '#5e5347'
    const floorLevels = height > 10.5 ? [5.35, 8.65] : height > 7.05 ? [5.35] : []
    const ornate = style === 'arch' || style === 'italian'

    function archWindow(u: number, up: number, w: number, h: number) {
      for (const [extra, out, tone] of [[0.24, 0.071, trim], [0, 0.096, windowGlass]] as const) {
        const half = (w + extra) / 2
        const shape = new Shape().moveTo(-half, 0).lineTo(half, 0).lineTo(half, h - w / 2)
          .absarc(0, h - w / 2, half, 0, Math.PI, false).closePath()
        const arch = new ShapeGeometry(shape, 7).rotateY(yaw)
        arch.translate(...at(u, up, out))
        scene.surface(arch, tone)
      }
      part(u, up + h * 0.45, 0.112, w, 0.052, 0.027, frame)
    }

    part(0, (height + base - y) / 2, -depth / 2 - 0.025, width - 0.02, height + y - base, depth, color, true)
    part(0, height - 0.12, 0, width, 0.24, 0.42, trim)
    part(0, height - 0.02, -depth / 2, width - 0.32, 0.11, depth - 0.3, '#655f57')
    if (ornate) {
      part(0, height - 0.52, 0.04, width - 0.05, 0.16, 0.25, trim)
      part(0, 3.99, 0.04, width - 0.05, 0.16, 0.25, trim)
      for (let u = -width / 2 + 0.23; u < width / 2 - 0.17; u += 0.36) {
        part(u, height - 0.34, 0.11, 0.12, 0.2, 0.24, trim)
      }
    }
    if (style === 'brick' || style === 'italian' || style === 'timber' || style === 'arch') {
      const spacing = style === 'timber' ? 0.16 : 0.29
      for (let up = 3.4; up < height - 0.28; up += spacing) {
        part(0, up, 0, width - 0.24, 0.012, 0.032, style === 'timber' ? '#6d4b32' : '#9b826b')
      }
    }
    if (style === 'metal') {
      for (let u = -width / 2 + 0.12; u < width / 2; u += 0.18) {
        part(u, (height + 3.2) / 2, 0, 0.035, height - 3.35, 0.06, trim)
      }
    }
    if (style === 'porch' || style === 'boarded') {
      const posts = Math.ceil(width / 3)
      for (let i = 0; i <= posts; i++) part((width - 0.46) * (i / posts - 0.5), 1.58, 1.68, 0.13, 3.13, 0.13, frame, true)
    }
    if (bay.balcony) {
      part(0, 3.51, 0.95, width, 0.18, 2, '#534e44')
      for (const up of [3.77, 4.02, 4.29]) part(0, up, 1.91, width, 0.04, 0.06, '#373a35')
      for (let u = -width / 2 + 0.1; u < width / 2; u += 0.6) {
        part(u, 3.91, 1.91, 0.045, 0.8, 0.05, '#373a35')
      }
    } else if (style !== 'arch') {
      const awning = new BoxGeometry(width - 0.035, 0.15, 1.92).rotateX(0.12).rotateY(yaw)
      awning.translate(...at(0, 3.16, 0.96))
      scene.surface(awning, canopy)
    }

    const doors = bay.archedGround ? 0 : Math.max(1, Math.round(width / 8))
    if (bay.archedGround) {
      const count = bay.windows ?? 3
      for (let i = 0; i < count; i++) {
        const u = ((i + 0.5) / count - 0.5) * (width - 0.55)
        const entry = bay.cornerEntry && i === count - 1
        archWindow(u, entry ? 0.22 : 0.73, entry ? 1.47 : 1.17, entry ? 2.82 : 2.17)
        if (!entry) continue
        part(u, 3.23, 0.5, 2.5, 0.34, 1.28, trim)
        part(u, 0.015, 0.55, 2.75, 0.31, 1.25, trim, true)
        for (const offset of [-0.89, 0.89]) {
          const pillar = new CylinderGeometry(0.15, 0.19, 2.8, 8).translate(...at(u + offset, 1.57, 0.98))
          scene.surface(pillar, trim)
          part(u + offset, 0.26, 0.98, 0.39, 0.19, 0.38, trim, true)
          part(u + offset, 2.99, 0.98, 0.39, 0.19, 0.39, trim)
        }
      }
    }
    const span = width / Math.max(doors, 1)
    for (let i = 0; i < doors; i++) {
      const u = (i + 0.5) * span - width / 2
      const display = style === 'boarded' ? '#875737' : windowGlass
      const doorWidth = 1.48
      part(u, 1.59, 0.035, span - 0.32, 2.92, 0.11, frame)
      // The door itself is a pair of library leaves (shop-doors.ts), not a drawn slab.
      const [dx, dy, dz] = at(u, 0.1, 0.08)
      addDoublePair([dx, dy, dz], sin ? [0, -sin] : [cos, 0], [sin, cos], doorWidth, 2.1, style !== 'boarded', i + Math.round(edge))
      for (const side of [-1, 1]) {
        const pane = (span - doorWidth - 0.58) / 2
        const x = u + side * (doorWidth + pane + 0.16) / 2
        part(x, 1.6, 0.107, pane, 1.78, 0.055, display)
        part(x, 0.51, 0.12, pane, 0.39, 0.07, trim)
        part(x, 1.59, 0.15, 0.048, 1.78, 0.04, frame)
      }
      if (style === 'boarded') {
        for (let offset = -span / 2 + 0.33; offset < span / 2 - 0.24; offset += 0.23) {
          part(u + offset, 1.55, 0.144, 0.026, 2.24, 0.055, '#694b34')
        }
      } else {
        part(u, 2.82, 0.11, span - 0.52, 0.35, 0.045, windowGlass)
        for (let offset = -span / 2 + 0.54; offset < span / 2 - 0.26; offset += 0.47) {
          part(u + offset, 2.82, 0.147, 0.045, 0.36, 0.04, trim)
        }
      }
    }

    const levels = bay.upperFloor || style === 'transom' && height > 5.8 ? [4.47, ...floorLevels] : floorLevels
    for (const up of levels) {
      const count = bay.windows ?? Math.max(2, Math.round(width / 2.15))
      for (let i = 0; i < count; i++) {
        const u = ((i + 0.5) / count - 0.5) * (width - 0.55)
        const h = style === 'transom' && !bay.upperFloor ? 0.94 : 2.04
        const w = Math.min(width / count - 0.23, style === 'transom' ? 2.7 : 1.24)
        if (style === 'arch') {
          archWindow(u, up - 0.3, w, h)
        } else {
          part(u, up, 0.092, w + 0.16, h + 0.17, 0.095, trim)
          part(u, up, 0.151, w, h, 0.055, windowGlass)
          if (ornate) {
            part(u, up + h / 2 + 0.15, 0.15, w + 0.25, 0.15, 0.21, trim)
            part(u, up - h / 2, 0.18, w + 0.24, 0.09, 0.24, trim)
          }
        }
        if (style !== 'arch') part(u, up - 0.05, 0.191, w, 0.052, 0.044, frame)
      }
    }
    if (sign) {
      const signY = style === 'arch' ? 3.45 : bay.upperFloor ? 3.63 : style === 'transom' && height > 5.8 ? height - 0.79 : 3.89
      const signWidth = Math.min(width - 0.7, sign.length * 0.28 + 1.3)
      textSign(scene, at(0, signY, 0.215), [signWidth, 0.61], yaw, sign,
        '#eee8d9', style === 'boarded' ? '#464b44' : '#4b443a')
    }
    if (bay.emblem) textSign(scene, at(0, height - 0.83, 0.125), [1.15, 0.85], yaw, bay.emblem, '#4b4438')
  }
}

export function buildSquareFrontages() {
  const grand = createVoxelAssemblies()
  streetFront(grand, -87.48, 0, north, 'parking')
  streetFront(grand, -87.16, 0, [
    { span: [-78.72, -65.0], height: 7.4, color: '#ac9c7d', style: 'italian', sign: 'THE COMANCHE CHIEF', canopy: '#465d47' },
    { span: [-65.0, -52.85], height: 8.35, color: '#ad9b77', style: 'italian', sign: 'H&R BLOCK', canopy: '#41664a', depth: 14 },
  ])
  streetFront(grand, -52.83, Math.PI / 2, [
    { span: [-112.7, -88.25], height: 8.35, color: '#ad9b77', style: 'italian', sign: 'H&R BLOCK', canopy: '#41664a', windows: 8, depth: 0.28 },
  ])
  streetFront(grand, 58.31, Math.PI / 2, [
    { span: [-106.5, -88.55], height: 10.2, color: '#a58c6d', style: 'italian', windows: 5, depth: 0.32 },
  ])

  const austin = createVoxelAssemblies()
  streetFront(austin, 78.69, -Math.PI / 2, east, 'parallel')

  const central = createVoxelAssemblies()
  streetFront(central, 42.9, Math.PI, south, 'rail')
  streetFront(central, -32.68, -Math.PI / 2, [
    { span: [43.3, 64.0], height: 10.15, color: '#a25f51', style: 'arch', trim: '#b7a285', windows: 7, depth: 0.32, archedGround: true },
    { span: [64.0, 78.5], height: 8.05, color: '#a99170', style: 'italian', windows: 6, depth: 0.32 },
  ])
  streetFront(central, 59.12, Math.PI / 2, [
    { span: [43.3, 68], height: 12.7, color: '#ad9576', style: 'italian', trim: '#ccba9e', windows: 9, depth: 0.32 },
  ])
  return [
    { center: [13, -90], ...grand.finish() },
    { center: [80, -30], ...austin.finish() },
    { center: [12, 46], ...central.finish() },
  ]
}
