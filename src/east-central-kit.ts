import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute } from 'three'
import type { Vector3Tuple } from 'three'
import { libraryCar, placeSeed } from './library-cars'
import { raisedWalk } from './raised-walk'
import { terrainPatch } from './road-ribbon'
import { terrainHeight } from './terrain'
import { storefrontKit as kit, textSign } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'

type Point = [number, number]

export const palette = {
  red: '#a94137',
  brightRed: '#b9342c',
  maroon: '#6d3030',
  cream: '#c3b59a',
  warmTan: '#c5ad7a',
  yellowBuilding: '#cbb16a',
  pavement: '#969084',
  asphalt: '#6a6864',
  gravel: '#ada695',
  concrete: '#b4aca0',
  parkingStripe: '#cfc5a9',
  glass: '#344044',
  dark: '#3e3934',
  charcoal: '#2f3235',
  white: '#d7d5cc',
  lightGray: '#babab2',
  stone: '#bfb39b',
  brick: '#975d46',
  greenTrim: '#2d5c3f',
  blueSign: '#2c4f8a',
  steel: '#8c9194',
  roofShingle: '#7e6c56',
  roofMetal: '#a9aaa3',
} as const

export function frontage(scene: VoxelAssembly, x: number, front: number, facing: boolean | number) {
  const yaw = typeof facing === 'number' ? facing : facing ? Math.PI : 0
  const cosine = Math.cos(yaw)
  const sine = Math.sin(yaw)
  const y = terrainHeight(x, front) + 0.08
  const point = (u: number, v: number): Point => [x + u * cosine + v * sine, front - u * sine + v * cosine]
  const at = (u: number, h: number, v: number): Vector3Tuple => {
    const [worldX, worldZ] = point(u, v)
    return [worldX, y + h, worldZ]
  }
  const grade = (u: number, v: number) => terrainHeight(...point(u, v)) - y

  const part = (
    u: number, h: number, v: number, w: number, height: number, depth: number,
    color: string, solid = false, yawOffset = 0,
  ) => scene.box(at(u, h, v), [w, height, depth], color, solid, yaw + yawOffset)

  const wall = (u: number, v: number, w: number, depth: number, height: number, color: string) =>
    part(u, (height - 1.35) / 2, v - depth / 2, w, height + 1.35, depth, color, true)

  function glazing(u: number, h: number, v: number, w: number, height: number, frame: string, panes = 1) {
    part(u, h, v + 0.035, w, height, 0.09, frame)
    for (let i = 0; i < panes; i++) {
      part(u + ((i + 0.5) / panes - 0.5) * w, h, v + 0.085, w / panes - 0.075, height - 0.12, 0.025, palette.glass)
    }
  }

  function glazingSide(
    u: number, h: number, v: number, span: number, height: number, frame: string, panes = 1, side: -1 | 1 = 1,
  ) {
    part(u + side * 0.035, h, v, 0.09, height, span, frame)
    for (let i = 0; i < panes; i++) {
      part(u + side * 0.085, h, v + ((i + 0.5) / panes - 0.5) * span, 0.025, height - 0.12, span / panes - 0.075, palette.glass)
    }
  }

  function rollUpDoor(
    u: number, v: number, width: number, height: number, color = '#d5d4cb',
    ribColor = '#a7a69c', windows = false, facing: 'front' | 'left' | 'right' = 'front',
  ) {
    if (facing === 'front') {
      part(u, height / 2, v + 0.03, width, height, 0.09, color)
      for (let ry = 0.35; ry < height - 0.15; ry += 0.36) {
        part(u, ry, v + 0.08, width - 0.06, 0.025, 0.02, ribColor)
      }
      if (windows) {
        const count = Math.max(2, Math.round(width / 0.85))
        for (let i = 0; i < count; i++) {
          part(u + ((i + 0.5) / count - 0.5) * (width - 0.3), height - 0.42, v + 0.085, 0.44, 0.28, 0.025, palette.glass)
        }
      }
    } else {
      const side = facing === 'right' ? 1 : -1
      part(u + side * 0.03, height / 2, v, 0.09, height, width, color)
      for (let ry = 0.35; ry < height - 0.15; ry += 0.36) {
        part(u + side * 0.08, ry, v, 0.02, 0.025, width - 0.06, ribColor)
      }
    }
  }

  function slope(
    u: number, v: number, width: number, back: number, outside: number,
    backHeight: number, outsideHeight: number, color: string,
  ) {
    const angle = Math.atan2(backHeight - outsideHeight, outside - back)
    const roof = new BoxGeometry(width, 0.085, Math.hypot(outside - back, backHeight - outsideHeight))
    roof.rotateX(angle).rotateY(yaw).translate(...at(u, (backHeight + outsideHeight) / 2, v + (back + outside) / 2))
    scene.surface(roof, color)
  }

  function sideSlope(
    u: number, v: number, depth: number, innerU: number, outerU: number,
    innerHeight: number, outerHeight: number, color: string,
  ) {
    const leftU = Math.min(innerU, outerU)
    const rightU = Math.max(innerU, outerU)
    const leftH = innerU <= outerU ? innerHeight : outerHeight
    const rightH = innerU <= outerU ? outerHeight : innerHeight
    const angle = Math.atan2(rightH - leftH, rightU - leftU)
    const roof = new BoxGeometry(Math.hypot(rightU - leftU, rightH - leftH), 0.085, depth)
    roof.rotateZ(angle).rotateY(yaw).translate(...at(u + (leftU + rightU) / 2, (leftH + rightH) / 2, v))
    scene.surface(roof, color)
  }

  function triangleSurface(a: Vector3Tuple, b: Vector3Tuple, c: Vector3Tuple, color: string) {
    const geo = new BufferGeometry()
    const vertices = [...at(...a), ...at(...b), ...at(...c)]
    geo.setAttribute('position', new Float32BufferAttribute([...vertices, ...vertices], 3))
    geo.setIndex([0, 1, 2, 3, 5, 4])
    geo.computeVertexNormals()
    scene.surface(geo, color)
  }

  // Ridge runs left-to-right (parallel to road)
  function gable(u: number, v: number, w: number, depth: number, eave: number, rise: number, color: string, wallColor?: string) {
    const ridge = -depth / 2
    slope(u, v, w, -depth - 0.16, ridge, eave, eave + rise, color)
    slope(u, v, w, ridge, 0.16, eave + rise, eave, color)
    if (wallColor) {
      for (const side of [-1, 1]) {
        const edge = u + side * (w / 2 - 0.12)
        triangleSurface([edge, eave, v], [edge, eave, v - depth], [edge, eave + rise, v + ridge], wallColor)
      }
    }
  }

  // Ridge runs front-to-back (perpendicular to road, triangle faces road)
  function frontGable(u: number, v: number, w: number, depth: number, eave: number, rise: number, roofColor: string, wallColor?: string) {
    const centerV = v - depth / 2
    sideSlope(u, centerV, depth + 0.32, 0, -w / 2 - 0.2, eave + rise, eave, roofColor)
    sideSlope(u, centerV, depth + 0.32, 0, w / 2 + 0.2, eave + rise, eave, roofColor)
    if (wallColor) {
      const half = w / 2
      triangleSurface([u - half, eave, v], [u + half, eave, v], [u, eave + rise, v], wallColor)
      triangleSurface([u - half, eave, v - depth], [u + half, eave, v - depth], [u, eave + rise, v - depth], wallColor)
    }
  }

  function cylinder(
    u: number, h: number, v: number, radiusTop: number, radiusBottom: number,
    height: number, color: string, solid = false, segments = 12,
  ) {
    const geo = new CylinderGeometry(radiusTop, radiusBottom, height, segments)
    geo.translate(...at(u, h, v))
    scene.surface(geo, color, solid)
  }

  function patch(left: number, right: number, back: number, outside: number, color: string, offset = 0.066) {
    const mesh = terrainPatch([point(left, back), point(right, back), point(right, outside), point(left, outside)], offset)
    if (mesh) scene.surface(mesh, color)
  }

  const curb = (left: number, right: number, v: number, width = 0.32) =>
    raisedWalk(scene, point(left, v), point(right, v), point(left, v - width), point(right, v - width),
      '#b5aa94', { base: 0.07, top: 0.21, ramp: 0.85 })

  function sign(
    u: number, h: number, v: number, width: number, height: number,
    label: string, ink: string, background?: string, yawOffset = 0,
  ) {
    textSign(scene, at(u, h, v), [width, height], yaw + yawOffset, label, ink, background)
  }

  function signDouble(
    u: number, h: number, v: number, width: number, height: number, thickness: number,
    label: string, ink: string, background: string, yawOffset = 0,
  ) {
    const angle = yaw + yawOffset
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    const [cx, cy, cz] = at(u, h, v)
    const offset = thickness / 2 + 0.02
    textSign(scene, [cx + sin * offset, cy, cz + cos * offset], [width, height], angle, label, ink, background)
    textSign(scene, [cx - sin * offset, cy, cz - cos * offset], [width, height], angle + Math.PI, label, ink, background)
  }

  function silo(u: number, v: number, radius: number, bodyHeight: number, legHeight: number) {
    const hopper = radius * 0.9
    const legTop = legHeight + hopper
    const bodyBase = legTop
    const roofH = radius * 0.55
    for (const dx of [-radius * 0.72, radius * 0.72]) {
      for (const dz of [-radius * 0.72, radius * 0.72]) {
        part(u + dx, legTop / 2, v + dz, 0.14, legTop, 0.14, '#7c8184', true)
      }
    }
    part(u, legHeight * 0.55, v + radius * 0.72, radius * 1.45, 0.1, 0.1, '#7c8184')
    part(u, legHeight * 0.55, v - radius * 0.72, radius * 1.45, 0.1, 0.1, '#7c8184')
    part(u + radius * 0.72, legHeight * 0.55, v, 0.1, 0.1, radius * 1.45, '#7c8184')
    part(u - radius * 0.72, legHeight * 0.55, v, 0.1, 0.1, radius * 1.45, '#7c8184')
    cylinder(u, legHeight + hopper / 2, v, radius, 0.28, hopper, '#adb0a9', false, 12)
    cylinder(u, bodyBase + bodyHeight / 2, v, radius, radius, bodyHeight, '#c4c6be', true, 12)
    cylinder(u, bodyBase + bodyHeight + roofH / 2, v, 0.18, radius + 0.08, roofH, '#9ea29c', false, 12)
  }

  function lightPole(u: number, v: number, height = 7.8, bollard = false) {
    const g = grade(u, v)
    if (bollard) part(u, g + 0.45, v, 0.48, 0.9, 0.48, '#d4b349', true)
    part(u, g + height / 2, v, 0.16, height, 0.16, '#3b3c39', true)
    part(u, g + height, v, 0.95, 0.14, 0.24, '#3b3c39')
    for (const side of [-0.42, 0.42]) part(u + side, g + height - 0.05, v, 0.26, 0.08, 0.28, '#e8e0c7')
  }

  function fence(u1: number, v1: number, u2: number, v2: number, height = 1.65) {
    const length = Math.hypot(u2 - u1, v2 - v1)
    const angle = Math.atan2(v1 - v2, u2 - u1)
    const count = Math.max(2, Math.round(length / 3.2))
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const pu = u1 + (u2 - u1) * t
      const pv = v1 + (v2 - v1) * t
      const g = grade(pu, pv)
      part(pu, g + height / 2, pv, 0.08, height, 0.08, '#7a7d79', true)
    }
    const midU = (u1 + u2) / 2
    const midV = (v1 + v2) / 2
    const g = grade(midU, midV)
    part(midU, g + height - 0.05, midV, length, 0.06, 0.06, '#8c908b', false, angle)
    part(midU, g + height * 0.5, midV, length, 0.04, 0.04, '#8c908b', false, angle)
  }

  function tractor(u: number, v: number, bodyColor = '#3a7a3e', yawOffset = 0) {
    const g = grade(u, v)
    part(u, g + 0.85, v, 1.45, 0.9, 2.35, bodyColor, true, yawOffset)
    part(u, g + 1.55, v - 0.35, 1.15, 0.95, 1.05, '#3b4245', false, yawOffset)
    part(u, g + 2.08, v - 0.35, 1.22, 0.1, 1.15, bodyColor, false, yawOffset)
    part(u, g + 0.35, v + 1.55, 1.75, 0.58, 0.72, bodyColor, false, yawOffset)
    for (const side of [-0.72, 0.72]) {
      part(u + side, g + 0.52, v - 0.55, 0.32, 1.04, 1.04, '#2d2e2d', false, yawOffset)
      part(u + side, g + 0.36, v + 0.75, 0.24, 0.72, 0.72, '#2d2e2d', false, yawOffset)
    }
  }

  /** A library car or pickup in the paint closest to `color`, parked on the lot surface, with a solid body. */
  function parkedCar(u: number, v: number, pickup: boolean, color: string, yawOffset = 0) {
    const g = grade(u, v) + 0.067
    const base = at(u, g, v)
    const car = libraryCar(pickup, color, placeSeed(base[0], base[2]))
    scene.libraryModel(car.model, base, yaw + yawOffset)
    scene.solid(at(u, g + car.size[1] / 2, v), car.size, yaw + yawOffset)
  }

  return {
    at, point, grade, part, wall, glazing, glazingSide, rollUpDoor, slope, sideSlope,
    gable, frontGable, cylinder, patch, curb, sign, signDouble, silo, lightPole,
    fence, tractor, parkedCar, yaw,
  }
}

export type Frontage = ReturnType<typeof frontage>
