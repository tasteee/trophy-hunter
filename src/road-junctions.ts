// How each road ribbon ends where it meets others, so no two ribbons lie in the same plane (which z-fights).
//
// At every junction one road goes through: the most nearly straight pair of legs, preferring the wider road; with no
// straight pair, the widest leg alone. Through legs reach just past the node to close the wedge of a slight bend.
// Every other leg is a side road: it is cut back to just inside the through road's edge and drawn a few centimetres
// lower, so the little overlap that remains (angled meetings) shows the through road on top.

type Point = number[]
export type JunctionRoad = { a: Point; b: Point; width: number }
/** `start` and `end` extend (positive) or cut back (negative) the ribbon at a and b. `drop` lowers its surface. */
export type RoadEnd = { start: number; end: number; drop: number }

type Leg = { road: number; atStart: boolean; dx: number; dz: number; half: number; length: number }

const straight = Math.cos((150 * Math.PI) / 180) // legs pointing apart by 150 degrees or more continue each other
const step = 0.035 // how much lower a side road sits than the road it meets
const lowest = 0.05 // never closer to the ground than this (terrain z-fighting)

export function planRoadEnds(roads: readonly JunctionRoad[], skip: (index: number) => boolean,
  defaultExtend: (road: JunctionRoad) => number, offsetOf: (index: number) => number): RoadEnd[] {
  const ends: RoadEnd[] = roads.map((road) => ({ start: defaultExtend(road), end: defaultExtend(road), drop: 0 }))
  const nodes = new Map<string, Leg[]>()
  roads.forEach((road, index) => {
    const length = Math.hypot(road.b[0] - road.a[0], road.b[1] - road.a[1])
    if (length < 0.05) return
    const dx = (road.b[0] - road.a[0]) / length, dz = (road.b[1] - road.a[1]) / length
    for (const atStart of [true, false]) {
      const key = (atStart ? road.a : road.b).join(',')
      const leg: Leg = { road: index, atStart, dx: atStart ? dx : -dx, dz: atStart ? dz : -dz, half: road.width / 2, length }
      const list = nodes.get(key)
      if (list) list.push(leg)
      else nodes.set(key, [leg])
    }
  })

  const set = (leg: Leg, value: number) => { if (leg.atStart) ends[leg.road].start = value; else ends[leg.road].end = value }
  const extendOf = (leg: Leg) => (leg.atStart ? ends[leg.road].start : ends[leg.road].end)
  /** Side road `side` must sit below the through road `through`. */
  const below: [number, number][] = []

  for (const legs of nodes.values()) {
    // Bridges and service lanes keep their hand-tuned ends; so does everything else at their junctions.
    if (legs.length < 2 || legs.some((leg) => skip(leg.road))) continue
    let pair: [Leg, Leg] | undefined
    let pairScore = -Infinity
    for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
      const dot = legs[i].dx * legs[j].dx + legs[i].dz * legs[j].dz
      if (dot > straight) continue
      // Wider roads win; among equals, the straighter pair.
      const score = Math.min(legs[i].half, legs[j].half) * 10 - dot
      if (score > pairScore) { pairScore = score; pair = [legs[i], legs[j]] }
    }
    const through = pair ?? [legs.reduce((wide, leg) => (leg.half > wide.half ? leg : wide))]
    const sides = legs.filter((leg) => !through.includes(leg))
    if (pair) {
      // Close the outer wedge of a slight bend and nothing more.
      const deflection = Math.acos(Math.max(-1, Math.min(1, -(pair[0].dx * pair[1].dx + pair[0].dz * pair[1].dz))))
      for (const leg of pair) set(leg, Math.min(2.2, leg.half * Math.tan(deflection / 2) + 0.05))
    } else if (sides.length) {
      // A lone through leg (a bend or a Y) runs on across the whole meeting.
      set(through[0], Math.min(6, Math.max(...sides.map((leg) => leg.half)) + 0.05))
    }
    for (const side of sides) {
      set(side, -cutBack(side, through, extendOf))
      for (const leg of through) below.push([side.road, leg.road])
    }
  }

  // Settle the heights: every side road a step below what it meets (a few passes cover chains of junctions).
  const offset = roads.map((_, index) => offsetOf(index))
  for (let pass = 0; pass < 4; pass++) {
    for (const [side, through] of below) offset[side] = Math.min(offset[side], Math.max(lowest, offset[through] - step))
  }
  offset.forEach((value, index) => { ends[index].drop = offsetOf(index) - value })
  return ends
}

/** How far back from the node a side leg can stop while its cut edge is still fully covered by the through road. */
function cutBack(side: Leg, through: Leg[], extendOf: (leg: Leg) => number) {
  const covered = (x: number, z: number) => through.some((leg) => {
    // Coordinates in the through leg's frame, measured from the node.
    const along = x * leg.dx + z * leg.dz
    const across = Math.abs(z * leg.dx - x * leg.dz)
    return across <= leg.half - 0.05 && along >= -extendOf(leg) && along <= leg.length
  })
  const limit = Math.min(side.length * 0.45, 11)
  let best = 0
  for (let t = 0; t <= limit; t += 0.1) {
    const cx = side.dx * t, cz = side.dz * t
    const px = -side.dz * side.half, pz = side.dx * side.half
    if (covered(cx + px, cz + pz) && covered(cx - px, cz - pz)) best = t
    else if (t > 0.5) break
  }
  return best
}
