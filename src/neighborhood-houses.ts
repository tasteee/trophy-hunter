import { frontage } from './east-central-kit'
import type { Frontage } from './east-central-kit'
import { mapTree } from './map-tree'
import type { VoxelAssembly } from './voxel-storefront'

const east = Math.PI / 2
const concrete = '#b4aa9b'

function siding(f: Frontage, u: number, v: number, width: number, depth: number,
  height: number, color: string, seam: string) {
  f.wall(u, v, width, depth, height, color)
  for (let y = 0.28; y < height; y += 0.21) {
    f.part(u, y, v - depth / 2, width + 0.02, 0.017, depth + 0.02, seam)
  }
}

function entry(f: Frontage, u: number, v: number, width: number, color: string) {
  f.part(u, 0.14, v + 0.65, width, 0.28, 1.38, concrete, true)
  f.part(u, 1.26, v + 0.02, 0.99, 1.98, 0.09, color)
  f.glazing(u, 1.6, v + 0.07, 0.69, 0.87, '#e0dbd0', 2)
  f.part(u + 0.35, 1.13, v + 0.085, 0.05, 0.09, 0.036, '#817254')
}

function page903(scene: VoxelAssembly) {
  const f = frontage(scene, -426.1, -805.15, east)
  const yellow = '#c7b190'
  const seam = '#b6a083'
  const tin = '#9d9a8d'
  siding(f, -1.7, 0, 11.9, 13.6, 2.8, yellow, seam)
  f.gable(-1.7, 0.08, 12.25, 13.8, 2.77, 1.3, tin, yellow)
  siding(f, -5.05, 0.61, 4.95, 4.6, 2.79, yellow, seam)
  f.frontGable(-5.05, 0.72, 5.17, 5.2, 2.78, 1.16, tin, yellow)
  siding(f, 5.05, -2.24, 4.1, 8.6, 2.65, yellow, seam)
  f.gable(5.05, -2.08, 4.38, 8.85, 2.62, 1.02, tin, yellow)
  f.rollUpDoor(5.05, -2.24, 3.1, 2.17, '#c3bfb3', '#aaa394')
  f.glazing(-5.05, 1.63, 0.61, 1.96, 1.21, '#79594e', 2)
  f.glazing(0.64, 1.63, 0, 2.28, 1.21, '#79594e', 2)
  entry(f, -2.1, 0, 1.6, '#786e60')
  f.patch(2.85, 7.3, -2.24, 11.2, concrete)
  f.patch(-2.63, -1.57, 0.85, 8.05, concrete)
  f.patch(-2.63, 2.85, 7.1, 8.05, concrete)
  for (let v = -10.5; v < 5.4; v += 0.22) {
    const ground = f.grade(8.4, v)
    f.part(8.4, ground + 0.77, v, 0.075, 1.54, 0.204, v % 0.44 < 0.2 ? '#89704d' : '#a1845d')
  }
  f.parkedCar(5.05, 2.18, false, '#4e5151')
  mapTree(scene, -420.7, -794.9, 1.28, false, 0.3)
  mapTree(scene, -445.4, -809.6, 1.42, true, 1.4)
}

function page907(scene: VoxelAssembly) {
  const f = frontage(scene, -430.7, -839.9, east)
  const white = '#d8d7cf'
  const roof = '#8a7760'
  siding(f, 0, 0, 23.8, 11.4, 2.72, white, '#c7c6bb')
  f.gable(0, 0.1, 24.2, 11.6, 2.7, 1.31, roof, white)
  siding(f, 9.7, 0.82, 10.3, 5.4, 2.74, white, '#c7c6bb')
  f.frontGable(10.8, 1.01, 5.95, 5.8, 2.75, 1.2, roof, white)
  f.part(10.8, 3.69, 1.19, 2.65, 0.13, 0.2, '#555e60')
  for (const u of [-2.8, 1.04, 9.07, 11.27]) f.glazing(u, 1.53, u > 4 ? 0.82 : 0, 1.34, 1.25, '#77776e', 2)
  f.rollUpDoor(-7.72, 0, 4.15, 2.13, '#d1d1c8', '#b9b8af')
  f.slope(0.6, 0.02, 8.3, -0.2, 1.85, 2.72, 2.42, roof)
  for (const u of [-3.5, 4.7, 13.47]) f.part(u, 1.18, u > 5 ? 1.4 : 1.78, 0.16, 2.36, 0.16, white, true)
  entry(f, 2.83, 0, 1.65, '#816150')
  entry(f, 13, 0.82, 1.35, '#665b50')
  // The Wrights Avenue angle shows the same corner house's white side wall.
  const side = frontage(scene, -434.1, -854.75, true)
  siding(side, 0.8, 0, 15.45, 3.25, 2.74, white, '#c7c6bb')
  side.frontGable(2.2, 0.13, 12.6, 6.4, 2.74, 1.61, roof, '#b7b6ae')
  for (const u of [-4.28, -0.67, 6.25]) side.glazing(u, 1.55, 0, 0.86, 1.35, '#b1b0a3')
  for (const [u, height] of [[-5.1, 1.83], [1.6, 1.38], [3.3, 1.92], [6.35, 0.72]]) {
    side.cylinder(u, height / 2, 0.78, 0.48, 0.72, height, '#596044', false, 7)
  }
  f.patch(-10.8, -5.0, 0, 15.5, concrete)
  f.patch(12.5, 13.55, 1.6, 15.55, concrete)
  f.parkedCar(-7.75, 5.25, true, '#424445')
  mapTree(scene, -440.6, -860.4, 1.45, false, 0.87)
  mapTree(scene, -417.4, -856.7, 1.12, true, 0.51)
}

function pine405(scene: VoxelAssembly) {
  const f = frontage(scene, 257.35, -320.4, east)
  const white = '#d4d3c5'
  const roof = '#888573'
  siding(f, 0, 0, 23.25, 10.2, 2.59, white, '#c2c1b4')
  f.gable(0, 0.23, 23.6, 10.58, 2.57, 1.23, roof, white)
  f.frontGable(3.25, 1.35, 5.6, 5.1, 2.47, 0.99, roof, white)
  for (const u of [0.64, 5.87]) f.part(u, 1.21, 1.19, 0.15, 2.42, 0.16, '#ddd9c9', true)
  for (const u of [-8.85, -5.0, -1.55, 7.95, 10.1]) f.glazing(u, 1.51, 0, 1.18, 1.21, '#88816e', 2)
  entry(f, 3.25, 0, 2.35, '#716453')
  f.patch(-17.5, -12.2, -9.5, 13.0, '#aaa293')
  f.patch(-12.25, 4.4, 1.65, 2.91, '#b3a99b')
  for (let u = -10.3; u <= 10.3; u += 0.68) {
    if (u > 1.85 && u < 4.65) continue
    f.cylinder(u, 0.38, 1.23, 0.42, 0.48, 0.73, u < 0 ? '#535b3d' : '#626b46', false, 6)
  }
  for (let v = -13; v < 5; v += 0.22) {
    f.part(-18.2, f.grade(-18.2, v) + 0.72, v, 0.08, 1.45, 0.21, '#817665')
  }
  f.parkedCar(-14.45, -1.35, false, '#d5d3c9')
  mapTree(scene, 264, -323.8, 1.25, false, 0.48)
  mapTree(scene, 261.2, -298.5, 1.48, false, 0.3)
}

export const neighborhoodHouseModels = [
  ['1107206759', page903, '903 North Page Street'],
  ['1107206758', page907, '907 North Page Street'],
  ['1107207993', pine405, '405 North Pine Street'],
] as const
