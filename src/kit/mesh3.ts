import { BufferGeometry, Float32BufferAttribute } from 'three'

export type P3 = [number, number, number]

/** A pattern for one face: which cell of the pattern array, how big one repeat is in metres, and the two world
 * directions (unit vectors) the pattern runs along. `origin` keeps the numbers small. */
export type FaceTex = { cell: number; size: [number, number]; u: P3; v: P3; origin: P3 }

export class Mesh3 {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  idx: number[] = []
  /** Pattern coordinates in tile units and the pattern cell, read by the building shader (see materials.ts). */
  uv: number[] = []
  cell: number[] = []
  // a, b, c, d are world corners; `out` is the intended outward normal. Winding is fixed to match it.
  quad(a: P3, b: P3, c: P3, d: P3, out: P3, color: number[], tex?: FaceTex) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0
    const base = this.pos.length / 3
    for (const p of [a, b, c, d]) {
      this.pos.push(...p); this.nor.push(...out); this.col.push(...color)
      if (tex) {
        const x = p[0] - tex.origin[0], y = p[1] - tex.origin[1], z = p[2] - tex.origin[2]
        this.uv.push((x * tex.u[0] + y * tex.u[1] + z * tex.u[2]) / tex.size[0], (x * tex.v[0] + y * tex.v[1] + z * tex.v[2]) / tex.size[1])
        this.cell.push(tex.cell)
      } else { this.uv.push(0, 0); this.cell.push(0) }
    }
    this.idx.push(...(flip ? [base, base + 2, base + 1, base, base + 3, base + 2] : [base, base + 1, base + 2, base, base + 2, base + 3]))
  }
  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3))
    g.setAttribute('aUv', new Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aCell', new Float32BufferAttribute(this.cell, 1))
    g.setIndex(this.idx)
    return g
  }
}

