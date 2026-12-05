import { BufferGeometry, Float32BufferAttribute } from 'three'
import { forEachTerrainTriangle } from './terrain'

type Point = number[]
type Vertex = [along: number, across: number, height: number, lift: number]
type DeckHeight = (x: number, z: number) => number

function clipEdge(polygon: Vertex[], distance: (vertex: Vertex) => number) {
  const clipped: Vertex[] = []
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    const from = distance(a)
    const to = distance(b)
    if (from >= 0) clipped.push(a)
    if ((from < 0 && to > 0) || (from > 0 && to < 0)) {
      const t = from / (from - to)
      clipped.push([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        a[3] + (b[3] - a[3]) * t,
      ])
    }
  }
  return clipped
}

function appendPolygon(polygon: Vertex[], vertices: number[], indices: number[], x = 0, z = 0, dx = 1, dz = 0) {
  if (polygon.length < 3) return
  const first = vertices.length / 3
  for (const [along, across, y] of polygon) {
    vertices.push(x + along * dx - across * dz, y, z + along * dz + across * dx)
  }
  for (let i = 1; i < polygon.length - 1; i++) {
    const [p, q, r] = [polygon[0], polygon[i], polygon[i + 1]]
    const area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    if (Math.abs(area) > 1e-6) indices.push(first, first + i, first + i + 1)
  }
}

function surfaceMesh(vertices: number[], indices: number[]) {
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  return mesh
}

// The convex outline follows clockwise order in world X/Z, as seen from above.
export function terrainPatch(outline: Point[], offset: number | ((x: number, z: number) => number), natural = false) {
  const xs = outline.map(([x]) => x)
  const zs = outline.map(([, z]) => z)
  const vertices: number[] = []
  const indices: number[] = []
  forEachTerrainTriangle(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (triangle) => {
    let polygon = triangle.map(([x, y, z]): Vertex => [x, z, y, 0])
    for (let i = 0; i < outline.length && polygon.length >= 3; i++) {
      const [x, z] = outline[i]
      const [nextX, nextZ] = outline[(i + 1) % outline.length]
      polygon = clipEdge(polygon, ([px, pz]) => (nextX - x) * (pz - z) - (nextZ - z) * (px - x))
    }
    for (const vertex of polygon) {
      vertex[2] += typeof offset === 'number' ? offset : offset(vertex[0], vertex[1])
    }
    appendPolygon(polygon, vertices, indices)
  }, natural)
  if (indices.length) return surfaceMesh(vertices, indices)
}

/**
 * `ragged`, when given, adds a `roadEdge` attribute: x is 0 on the centre line and 1 at either edge, y is how much
 * the road shader may crumble that edge (0 keeps it clean).
 */
export function roadRibbon(a: Point, b: Point, width: number, offset: number, deck?: DeckHeight,
  extend: number | [start: number, end: number] = 0, ragged?: number) {
  // A negative extend cuts the ribbon back from that end.
  const [extendStart, extendEnd] = typeof extend === 'number' ? [extend, extend] : extend
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const dx = (b[0] - a[0]) / length
  const dz = (b[1] - a[1]) / length
  const half = width / 2
  const reach = Math.max(0, extendStart, extendEnd)
  const reachX = Math.abs(dx) * reach + Math.abs(dz) * half
  const reachZ = Math.abs(dz) * reach + Math.abs(dx) * half
  const vertices: number[] = []
  const indices: number[] = []
  let raised = false

  // Cut the ribbon from the same triangles as the ground. Each emitted triangle
  // stays above that ground face, even where the grade changes under its edge.
  forEachTerrainTriangle(
    Math.min(a[0], b[0]) - reachX, Math.min(a[1], b[1]) - reachZ,
    Math.max(a[0], b[0]) + reachX, Math.max(a[1], b[1]) + reachZ,
    (triangle) => {
      let polygon = triangle.map(([x, y, z]): Vertex => {
        const u = x - a[0]
        const v = z - a[1]
        const lift = deck ? Math.max(0, deck(x, z) - y) : 0
        return [u * dx + v * dz, v * dx - u * dz, y + lift + offset, lift]
      })
      polygon = clipEdge(polygon, ([along]) => along + extendStart)
      polygon = clipEdge(polygon, ([along]) => length + extendEnd - along)
      polygon = clipEdge(polygon, ([, across]) => across + half)
      polygon = clipEdge(polygon, ([, across]) => half - across)
      if (polygon.length < 3) return
      if (!raised) raised = polygon.some((vertex) => vertex[3] > 0.025)
      appendPolygon(polygon, vertices, indices, a[0], a[1], dx, dz)
    },
  )

  if (!indices.length) return
  const mesh = surfaceMesh(vertices, indices)
  if (ragged !== undefined) {
    const edge = new Float32Array((vertices.length / 3) * 2)
    for (let i = 0; i < vertices.length / 3; i++) {
      const across = (vertices[i * 3 + 2] - a[1]) * dx - (vertices[i * 3] - a[0]) * dz
      edge[i * 2] = Math.min(1, Math.abs(across) / half)
      edge[i * 2 + 1] = ragged
    }
    mesh.setAttribute('roadEdge', new Float32BufferAttribute(edge, 2))
  }
  return { mesh, raised }
}
