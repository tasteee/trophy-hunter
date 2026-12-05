import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { orientedBox, splitFootprint } from './kit/house-fit'
import { hipRoofFor, roofPitchFor } from './kit/procedural-house'

// Pitched roofs for the far-away stand-in boxes, so a house seen across town has the same roof it gets up close.
// The rules mirror the kit (house-fit.ts, procedural-house.ts): the same footprint split into wings, the same
// house-size cutoff, and the same seeded pitch and hip-or-gable choice.

type Ring = [number, number][]

/** One rectangular roof: centre, unit vector along the ridge, half-lengths along and across it, pitch, and hip. */
export type RoofPart = {
  center: [number, number]
  along: [number, number]
  halfAlong: number
  halfAcross: number
  pitch: number
  hip: boolean
}

const OVERHANG = 0.3

function area(ring: Ring) {
  let a = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1, z1] = ring[i]
    const [x2, z2] = ring[(i + 1) % ring.length]
    a += x1 * z2 - x2 * z1
  }
  return Math.abs(a / 2)
}

function partFor(ring: Ring, seed: number, shape?: string): RoofPart | undefined {
  const box = orientedBox(ring)
  const lu = box.u1 - box.u0
  const lv = box.v1 - box.v0
  if (Math.min(lu, lv) < 2.4) return undefined
  const c = Math.cos(box.ang)
  const s = Math.sin(box.ang)
  const cu = (box.u0 + box.u1) / 2
  const cv = (box.v0 + box.v1) / 2
  const alongU = lu >= lv
  return {
    center: [cu * c - cv * s, cu * s + cv * c],
    along: alongU ? [c, s] : [-s, c],
    halfAlong: (alongU ? lu : lv) / 2,
    halfAcross: (alongU ? lv : lu) / 2,
    pitch: roofPitchFor(seed),
    hip: hipRoofFor(seed, shape),
  }
}

/** The roof parts a building gets, or none when it keeps a flat roof. */
export function pitchedRoofParts(rawRing: number[][], seed: number, shape?: string): RoofPart[] {
  if (shape === 'flat' || shape === 'parapet') return []
  const ring = rawRing.map(([x, z]) => [x, z] as [number, number])
  if (ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1]) ring.pop()
  if (ring.length < 3) return []
  const total = area(ring)
  if (total < 12) return []
  const box = orientedBox(ring)
  if (total / box.area > 0.88) {
    if (total >= 450 && !shape) return []
    const part = partFor(ring, seed, shape)
    return part ? [part] : []
  }
  // Odd shapes: each wing is its own house with its own roof, as the kit builds them.
  return splitFootprint(ring).flatMap((wing, i) => {
    if (area(wing) >= 450 && !shape) return []
    const part = partFor(wing, seed + i * 7919, shape)
    return part ? [part] : []
  })
}

/** Height of the ridge above the eave line for a part. */
export const ridgeRise = (part: RoofPart) => part.halfAcross * part.pitch

/** Roof surfaces for the parts, resting on walls whose tops are at `eaveY`. Non-indexed, with vertex colours. */
export function roofGeometry(parts: RoofPart[], eaveY: number, roof: Color, wall: Color) {
  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const triangle = (a: number[], b: number[], c: number[], color: Color, outward: number[]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const length = Math.hypot(nx, ny, nz) || 1
    nx /= length; ny /= length; nz /= length
    const flip = nx * outward[0] + ny * outward[1] + nz * outward[2] < 0
    const points = flip ? [a, c, b] : [a, b, c]
    const sign = flip ? -1 : 1
    for (const p of points) {
      positions.push(p[0], p[1], p[2])
      normals.push(nx * sign, ny * sign, nz * sign)
      colors.push(color.r, color.g, color.b)
    }
  }
  const quad = (a: number[], b: number[], c: number[], d: number[], color: Color, outward: number[]) => {
    triangle(a, b, c, color, outward)
    triangle(a, c, d, color, outward)
  }
  for (const part of parts) {
    const [ax, az] = part.along
    const bx = -az, bz = ax
    const rise = ridgeRise(part)
    const top = eaveY + rise
    const low = eaveY - OVERHANG * part.pitch
    // a: along the ridge, b: across it.
    const pt = (a: number, b: number, y: number) => [part.center[0] + ax * a + bx * b, y, part.center[1] + az * a + bz * b]
    const A = part.halfAlong
    const B = part.halfAcross
    const ridgeEnd = part.hip ? Math.max(0, A - B) : A + 0.15
    const eaveA = part.hip ? A + OVERHANG : A + 0.15
    for (const side of [-1, 1]) {
      const bOut = side * (B + OVERHANG)
      const outward = [bx * side * part.pitch, 1, bz * side * part.pitch]
      quad(pt(-eaveA, bOut, low), pt(eaveA, bOut, low), pt(ridgeEnd, 0, top), pt(-ridgeEnd, 0, top), roof, outward)
    }
    for (const end of [-1, 1]) {
      if (part.hip) {
        const outward = [ax * end * part.pitch, 1, az * end * part.pitch]
        triangle(pt(end * eaveA, -B - OVERHANG, low), pt(end * eaveA, B + OVERHANG, low), pt(end * ridgeEnd, 0, top), roof, outward)
      } else {
        // Gable end: a triangle of wall up to the ridge.
        const outward = [ax * end, 0, az * end]
        triangle(pt(end * A, -B, eaveY), pt(end * A, B, eaveY), pt(end * A, 0, top), wall, outward)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}
