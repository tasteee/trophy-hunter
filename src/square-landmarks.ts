import { BoxGeometry, CylinderGeometry, DodecahedronGeometry, Shape, ShapeGeometry } from 'three'
import type { Vector3Tuple } from 'three'
import { roadRibbon, terrainPatch } from './road-ribbon'
import { terrainHeight } from './terrain'
import { createVoxelAssemblies, textSign } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'

type Point = [number, number]
type Marker = { at: Point; yaw?: number; title: string; description: string; year?: string; local?: boolean; width?: number }
const iron = '#363c37'
const stone = '#b0aa97'
const path = '#b3a48e'

const markers: Marker[] = [
  { at: [-32.7, 19.55], title: 'Bicentennial Park', year: '1976',
    description: 'Dedicated on July 4, 1976. The park preserves historical markers and stone columns from the 1890s county courthouse.' },
  { at: [-22.8, 18.7], title: 'Old Cora Courthouse', year: '1986',
    description: 'The county’s first courthouse was a one-room log building in Cora. Comanche became the county seat in 1859. The log courthouse was later incorporated into a house and moved several times.' },
  { at: [-18.2, 18.7], title: 'Fleming Oak', year: '1965',
    description: 'According to local tradition, young Martin Fleming sheltered behind this oak in 1854. Years later, he intervened when a paving crew was about to cut it down.' },
  { at: [-15.1, 18.5], title: 'Indian Raid in Comanche', year: '1965',
    description: 'This marker recounts the May 1861 theft of horses in Comanche and the armed pursuit led by James Cunningham to Brown’s Creek.' },
  { at: [-12.45, 18.3], title: 'General Ashbel Smith', year: '1805–1886',
    description: 'A doctor and diplomat for the Republic of Texas, Smith served in the U.S. Army during the Mexican War and in the Confederate Army during the Civil War. He later chaired the University of Texas Board of Regents.' },
  { at: [-15.2, 13.25], yaw: Math.PI / 2, title: 'Calaboose and Rock with Irons', local: true,
    description: 'An early town jail, or calaboose, stood near the square. A stone fitted with irons was used to restrain prisoners. The stone was later brought to Fleming Oak.' },
  { at: [-29.4, -4.8], yaw: -Math.PI / 2, title: 'Preacher Hardin Family in Comanche', local: true, width: 0.63,
    description: 'The Hardin family included clergy, public officials and merchants. This marker traces the family’s ties to Comanche.' },
  { at: [-29.4, -7.0], yaw: -Math.PI / 2, title: 'John Wesley Hardin', local: true, width: 0.93,
    description: 'Hardin killed Brown County deputy Charles Webb in Comanche in 1874. He was convicted, served time in prison and later practiced law before his death in El Paso in 1895.' },
  { at: [-29.4, -9.2], yaw: -Math.PI / 2, title: 'J. O. G. Hardin and Company', local: true, width: 0.63,
    description: 'This marker records the Hardin company and the family’s business and civic ties in Comanche.' },
]

function wrap(ctx: CanvasRenderingContext2D, value: string, max: number) {
  const lines: string[] = []
  let line = ''
  for (const word of value.split(' ')) {
    const next = line ? line + ' ' + word : word
    if (line && ctx.measureText(next).width > max) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

function historicMarker(scene: VoxelAssembly, marker: Marker) {
  const { at: [x, z], title, description, year, yaw = 0, local, width = 0.8 } = marker
  const y = terrainHeight(x, z) + 0.09
  const plate = 1.08
  const center = width < 0.7 ? 1.43 : 1.51
  const postHeight = center - plate / 2 + 0.12
  scene.box([x, y + postHeight / 2, z], [0.105, postHeight, 0.045], iron, true, yaw)
  scene.box([x, y + 0.12, z], [0.24, 0.22, 0.24], '#938977', true, yaw)
  scene.solid([x, y + center - 0.12, z], [width, plate - 0.24, 0.055], yaw)
  for (const side of [1, -1]) {
    scene.sign([x + side * Math.sin(yaw) * 0.035, y + center, z + side * Math.cos(yaw) * 0.035],
      [width, plate], yaw + (side < 0 ? Math.PI : 0), (ctx) => {
        ctx.beginPath()
        ctx.moveTo(9, 626)
        ctx.lineTo(9, 105)
        ctx.bezierCurveTo(134, 105, 151, 14, 240, 14)
        ctx.bezierCurveTo(329, 14, 346, 105, 471, 105)
        ctx.lineTo(471, 626)
        ctx.closePath()
        ctx.fillStyle = local ? '#3b3c36' : '#303939'
        ctx.fill()
        ctx.strokeStyle = '#c6c3aa'
        ctx.lineWidth = 8
        ctx.stroke()
        if (side < 0) return
        ctx.beginPath()
        ctx.arc(240, 107, 60, 0, Math.PI * 2)
        ctx.lineWidth = 4
        ctx.stroke()
        ctx.fillStyle = '#dedbc8'
        ctx.textAlign = 'center'
        ctx.font = 'bold 42px Georgia'
        ctx.fillText('★', 240, 108)
        ctx.font = 'bold 16px Georgia'
        ctx.fillText(local ? 'COMANCHE' : 'TEXAS', 240, 136)
        ctx.font = 'bold 29px Georgia'
        const heading = wrap(ctx, title.toUpperCase(), 414)
        heading.forEach((line, i) => ctx.fillText(line, 240, 206 + i * 36))
        const bodyY = 237 + heading.length * 36
        ctx.font = '25px Georgia'
        wrap(ctx, description, 390).forEach((line, i) => ctx.fillText(line, 240, bodyY + i * 33))
        if (year) {
          ctx.font = 'bold 22px Georgia'
          ctx.fillText(year, 240, 594)
        }
      }, [480, 640])
  }
}

function oak(scene: VoxelAssembly, x: number, z: number, size: number) {
  const y = terrainHeight(x, z)
  const trunk = new CylinderGeometry(0.45 * size, 0.75 * size, 3.9 * size, 8).translate(x, y + 1.85 * size, z)
  scene.surface(trunk, '#615338')
  scene.solid([x, y + size, z], [1.1 * size, 2 * size, size])
  const limbs = [[-1.2, 3.45, 0.16, -0.75], [1.14, 3.6, -0.12, 0.65], [0.2, 3.57, -0.65, 0.15]]
  for (const [dx, dy, dz, angle] of limbs) {
    const mesh = new CylinderGeometry(0.19 * size, 0.34 * size, 2.65 * size, 7)
      .rotateZ(-angle).translate(x + dx * size, y + dy * size, z + dz * size)
    scene.surface(mesh, '#615338')
  }
  const crowns = [[-2.4, 4.15, 0.25], [2.25, 4.6, -0.52], [-0.2, 5.3, -1.47], [0.5, 4.74, 1.93], [0.35, 5.94, 0.08]]
  for (const [i, [dx, dy, dz]] of crowns.entries()) {
    const leaves = new DodecahedronGeometry(size, 0).scale(2.25, 1.26, 1.9)
      .translate(x + dx * size, y + dy * size, z + dz * size)
    scene.surface(leaves, ['#54603b', '#657044', '#5d6941'][i % 3])
  }
}

function bicentennialPark(scene: VoxelAssembly) {
  const paving = terrainPatch([[-36.5, 4.4], [-24.6, 2.3], [-10.1, 9], [-8.3, 22.25], [-37.4, 22.25]], 0.107)
  if (paving) scene.surface(paving, path)
  oak(scene, -17, 15.8, 1.05)
  oak(scene, -34.5, -11.2, 0.7)
  for (const [x, z] of [[-34.1, 20.05], [-30.65, 21.3], [-24.9, 21.31], [-10, 20.4]]) {
    const y = terrainHeight(x, z) + 0.09
    scene.box([x, y + 0.11, z], [0.75, 0.22, 0.75], stone, true)
    scene.surface(new CylinderGeometry(0.225, 0.30, 1.45, 10).translate(x, y + 0.94, z), '#ad9f87')
    scene.box([x, y + 1.72, z], [0.59, 0.17, 0.57], '#b9ad97', true)
    scene.solid([x, y + 0.94, z], [0.49, 1.45, 0.49])
  }
  const wellX = -36.45
  const wellZ = 14.2
  const wellY = terrainHeight(wellX, wellZ)
  scene.surface(new CylinderGeometry(0.81, 0.89, 0.65, 12).translate(wellX, wellY + 0.33, wellZ), '#a39b87')
  scene.surface(new CylinderGeometry(0.68, 0.68, 0.024, 12).translate(wellX, wellY + 0.666, wellZ), iron)
  scene.solid([wellX, wellY + 0.33, wellZ], [1.43, 0.66, 1.43])
  const rockX = -13.78
  const rockZ = 12.5
  const rockY = terrainHeight(rockX, rockZ)
  scene.surface(new DodecahedronGeometry(0.6, 0).scale(1.4, 0.63, 0.92).translate(rockX, rockY + 0.31, rockZ), '#777063')
  scene.box([rockX, rockY + 0.63, rockZ], [0.48, 0.05, 0.07], iron, true)
  for (const x of [rockX - 0.23, rockX + 0.23]) {
    scene.box([x, rockY + 0.66, rockZ], [0.095, 0.09, 0.15], iron)
  }
  markers.forEach((marker) => historicMarker(scene, marker))
}

function veteransMonument(scene: VoxelAssembly) {
  const [x, z] = [29.4, -6.1]
  const y = terrainHeight(x, z)
  scene.box([x, y + 0.11, z], [1.6, 0.24, 0.79], '#aeab9d', true)
  scene.box([x, y + 0.3, z], [1.41, 0.16, 0.62], '#c1bdb0', true)
  scene.box([x, y + 1.15, z], [1.15, 1.53, 0.21], '#a7a79f', true)
  textSign(scene, [x, y + 1.43, z + 0.112], [1.03, 0.29], 0, 'Confederate Veterans', '#343630')
  textSign(scene, [x, y + 0.29, z + 0.316], [1.3, 0.15], 0, '1861                       1865', '#44453f')
  // Match the small painted emblems at the top of the photographed marker.
  scene.sign([x, y + 1.73, z + 0.114], [0.58, 0.31], 0, (ctx) => {
    for (const [offset, angle] of [[-38, -0.33], [32, 0.33]]) {
      ctx.save()
      ctx.translate(128 + offset, 60)
      ctx.rotate(angle)
      ctx.fillStyle = '#884b48'
      ctx.fillRect(-36, -26, 72, 45)
      ctx.strokeStyle = '#c8bdac'
      ctx.lineWidth = 9
      ctx.beginPath()
      ctx.moveTo(-33, -24)
      ctx.lineTo(33, 16)
      ctx.moveTo(-33, 16)
      ctx.lineTo(33, -24)
      ctx.stroke()
      ctx.restore()
    }
  }, [256, 128])
}

function streetLamp(scene: VoxelAssembly, x: number, z: number, heads = 1) {
  const y = terrainHeight(x, z) + 0.09
  scene.surface(new CylinderGeometry(0.07, 0.13, 2.6, 8).translate(x, y + 1.3, z), iron)
  scene.box([x, y + 0.13, z], [0.27, 0.26, 0.27], iron, true)
  const offsets = heads === 3 ? [-0.39, 0, 0.39] : [0]
  if (heads === 3) scene.box([x, y + 2.41, z], [0.82, 0.052, 0.056], iron)
  for (const offset of offsets) {
    const height = offset ? 2.56 : 2.73
    scene.surface(new CylinderGeometry(0.135, 0.087, 0.32, 6)
      .translate(x + offset, y + height, z), '#e0d7b2')
    scene.surface(new CylinderGeometry(0.057, 0.156, 0.12, 6)
      .translate(x + offset, y + height + 0.211, z), iron)
    scene.box([x + offset, y + height - 0.18, z], [0.192, 0.04, 0.19], iron)
  }
}

function southeastCorner(scene: VoxelAssembly) {
  const [x, z] = [57.25, 15.85]
  const y = terrainHeight(x, z) + 0.14
  const white = '#dcd9c9'
  const pine = '#425244'
  const plaza = terrainPatch([[50.8, 11.8], [63.6, 11.8], [63.6, 22.45], [50.4, 22.45]], 0.09)
  if (plaza) scene.surface(plaza, '#b4aa99')
  const part = (dx: number, dy: number, dz: number, w: number, h: number, d: number, color: string, solid = false) =>
    scene.box([x + dx, y + dy, z + dz], [w, h, d], color, solid)
  part(0, -0.16, 0, 4.34, 0.36, 2.94, '#a59a84', true)
  part(0, 1.24, 0, 4.18, 2.5, 2.64, white, true)
  for (const side of [-1, 1]) {
    for (let u = -2; u < 2.05; u += 0.24) part(u, 1.26, side * 1.329, 0.025, 2.51, 0.03, '#c4c4b8')
    for (let course = 0; course < 9; course++) {
      const across = (course + 0.45) * 0.174
      const roof = new BoxGeometry(4.55, 0.082, 0.242)
        .rotateX(side * 0.59).translate(x, y + 3.43 - across * 0.67, z + side * across)
      scene.surface(roof, course % 3 === 0 ? '#52604e' : pine)
    }
    const gable = new Shape().moveTo(-1.32, 0).lineTo(1.32, 0).lineTo(0, 0.93).closePath()
    scene.surface(new ShapeGeometry(gable).rotateY(side * Math.PI / 2).translate(x + side * 2.093, y + 2.49, z), white)
  }
  for (const dx of [-1.25, 0, 1.25]) {
    const lancet = new Shape().moveTo(-0.21, 0).lineTo(0.21, 0).lineTo(0.21, 0.87).lineTo(0, 1.18).lineTo(-0.21, 0.87).closePath()
    scene.surface(new ShapeGeometry(lancet).translate(x + dx, y + 0.53, z + 1.354), '#3f463c')
    part(dx, 1.08, 1.367, 0.026, 1.01, 0.035, white)
    part(dx, 0.5, 1.362, 0.5, 0.08, 0.082, white)
  }
  part(2.105, 1.02, 0, 0.077, 1.94, 0.84, '#9a7752')
  for (const offset of [-0.25, -0.08, 0.09, 0.26]) part(2.15, 1.02, offset, 0.018, 1.89, 0.024, '#775b40')
  part(2.36, 0.02, 0, 0.59, 0.21, 1.09, stone, true)
  part(1.34, 3.43, 0, 0.61, 0.72, 0.61, white)
  scene.surface(new CylinderGeometry(0, 0.42, 1.18, 4).rotateY(Math.PI / 4).translate(x + 1.34, y + 4.26, z), white)
  part(1.34, 5.0, 0, 0.045, 0.52, 0.045, '#9b9c92')
  part(1.34, 5.08, 0, 0.045, 0.045, 0.33, '#9b9c92')
  scene.sign([x + 2.158, y + 2.8, z], [0.49, 0.49], Math.PI / 2, (ctx) => {
    ctx.beginPath()
    ctx.arc(64, 64, 47, 0, Math.PI * 2)
    ctx.lineWidth = 27
    ctx.strokeStyle = '#73443a'
    ctx.stroke()
  }, [128, 128])

  const [bx, bz] = [60.45, 20.77]
  const by = terrainHeight(bx, bz) + 0.08
  for (const [dx, dy, w, h, d, color] of [
    [-0.37, 0.99, 0.98, 0.52, 0.45, '#65584a'],
    [0.32, 1.12, 0.77, 0.68, 0.49, '#4f443a'],
    [0.9, 0.87, 0.47, 0.43, 0.35, '#3d3931'],
    [1.2, 0.73, 0.26, 0.25, 0.27, '#34342f'],
  ] as const) {
    scene.surface(new DodecahedronGeometry(1, 1).scale(w, h, d).translate(bx + dx, by + dy, bz), color)
  }
  for (const dx of [-0.95, 0.55]) {
    for (const dz of [-0.31, 0.31]) {
      scene.box([bx + dx, by + 0.33, bz + dz], [0.18, 0.66, 0.16], '#463d35')
    }
  }
  for (const side of [-1, 1]) {
    const horn = new CylinderGeometry(0.012, 0.064, 0.24, 5)
      .rotateX(side * 0.66).translate(bx + 1.05, by + 1.16, bz + side * 0.34)
    scene.surface(horn, '#a69b84')
  }
  scene.solid([bx, by + 0.63, bz], [2.55, 1.26, 0.88])

  const signX = 47.2
  const signZ = 19.05
  const signY = terrainHeight(signX, signZ)
  scene.box([signX, signY + 1.04, signZ], [0.2, 2.08, 0.25], iron, true)
  scene.box([signX, signY + 2.64, signZ], [2.8, 1.36, 0.33], '#343b3a', true)
  textSign(scene, [signX, signY + 2.64, signZ + 0.17], [2.55, 0.98], 0, 'WELCOME TO COMANCHE', '#e2d4ab', '#485963')
  streetLamp(scene, 54.85, 19.85, 3)
}

export function buildSquareLandmarks() {
  const park = createVoxelAssemblies()
  bicentennialPark(park)
  const grounds = createVoxelAssemblies()
  veteransMonument(grounds)
  southeastCorner(grounds)
  for (const [x, z] of [
    [-50.65, -62], [-50.65, -39], [-50.65, -15], [-50.65, 11],
    [-29, -84.48], [-5.5, -84.48], [21.6, -84.48], [48.2, -84.48],
    [75.72, -64], [75.72, -43], [75.72, -20], [75.72, 4],
    [-25, 39.55], [-4.2, 39.55], [19.1, 39.55], [45, 39.55],
  ]) streetLamp(grounds, x, z)
  const southWalk = roadRibbon([-7.8, 5.0], [36.5, 5.0], 1.6, 0.09)
  if (southWalk) grounds.surface(southWalk.mesh, path)
  return [
    { center: [-23, 14], ...park.finish() },
    { center: [48, 15], ...grounds.finish() },
  ]
}
