// Parked cars and pickups come from the models library (see scripts/build-library-cars.mjs for the list).
// A placement names the paint it wants; the closest library paint wins, and the seed picks among the vehicles
// that wear it so a row of cars is not all one make.
import { Color, type Vector3Tuple } from 'three'
import cars from './library-cars.json'

export type LibraryCar = { model: string; size: Vector3Tuple }
type Entry = { model: string; family: string; paint: string; size: number[] }

const paints = new Map<string, Color>()
const colorOf = (hex: string) => {
  let color = paints.get(hex)
  if (!color) paints.set(hex, (color = new Color(hex)))
  return color
}

/** Distance between two sRGB colours, weighted toward how the eye separates them. */
function paintDistance(a: Color, b: Color) {
  const r = (a.r + b.r) / 2
  return Math.sqrt((2 + r) * (a.r - b.r) ** 2 + 4 * (a.g - b.g) ** 2 + (3 - r) * (a.b - b.b) ** 2)
}

export function libraryCar(pickup: boolean, paint: string, seed: number): LibraryCar {
  const pool = (pickup ? cars.pickup : cars.car) as Entry[]
  const want = colorOf(paint)
  const ranked = pool.map((entry) => ({ entry, distance: paintDistance(want, colorOf(entry.paint)) }))
    .sort((a, b) => a.distance - b.distance)
  // Everything about as close as the best match is fair game.
  const close = ranked.filter(({ distance }) => distance <= ranked[0].distance + 0.12)
  const { entry } = close[Math.abs(Math.floor(seed)) % close.length]
  return { model: entry.model, size: entry.size as Vector3Tuple }
}

/** A stable small number from a position, for picking a car where no other seed is to hand. */
export function placeSeed(x: number, z: number) {
  return Math.abs(Math.round(x * 73.1) * 31 + Math.round(z * 41.7) * 17)
}
