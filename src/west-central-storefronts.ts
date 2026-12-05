import map from './downtown.json'
import { frontage } from './east-central-kit'
import { mapTree } from './map-tree'
import { storefrontKit } from './voxel-storefront'
import type { VoxelAssembly } from './voxel-storefront'

const concrete = '#afa79a'
const asphalt = '#736f68'
const cream = '#d0c5aa'
const blue = '#23538b'

function bayer(scene: VoxelAssembly) {
  const f = frontage(scene, -1102.4, -40.4, 0.005)
  f.patch(-85, 85, -0.2, 30, concrete)
  f.wall(0, 0, 172, 18.4, 5.8, '#c4c5c4')
  f.part(0, 5.83, -9.2, 172.3, 0.17, 18.65, '#a4a8a8')
  for (let u = -84; u < 86; u += 3.25) f.part(u, 4.43, 0.018, 0.023, 2.76, 0.025, '#9ea2a2')
  f.part(13, 2.71, 0.16, 143, 0.22, 0.43, blue)
  for (const [u, width, panes] of [[-40, 24, 12], [-16, 23, 11], [32, 24, 12], [66, 34, 16]]) {
    f.glazing(u, 1.61, 0, width, 2.16, '#a0a9ab', panes)
  }
  for (const u of [-79, -72, -65, -58]) f.rollUpDoor(u, 0, 5.4, 3.18, '#858988', '#b4b8b7', true)
  f.sign(-68, 4.55, 0.06, 20, 0.76, 'Certified Service', '#234b68')
  f.sign(-31, 4.04, 0.06, 11, 0.85, 'BAYER', '#24485c')
  f.part(5.5, 3.75, 0.56, 19.6, 7.5, 1.22, '#2778be', true)
  f.part(5.5, 2.82, 1.195, 12.45, 4.8, 0.16, '#dedbd1')
  f.glazing(5.5, 1.72, 1.28, 11.75, 2.65, '#aab6b8', 6)
  f.sign(5.5, 6.16, 1.22, 16.4, 0.95, 'CHEVROLET', '#eee9d7')
  f.sign(72, 4.12, 0.06, 12.2, 0.75, 'BUICK   GMC', '#6a3d3b')
  const vehicles = ['#b0b2b0', '#383e43', '#e1ded5', '#614548', '#797e82']
  for (const v of [9.4, 17.2, 24.8]) {
    for (let u = -75; u <= 81; u += 5.05) {
      if ((u > -63 && u < -49) || (u > -2 && u < 13) || (u > 21.5 && u < 28)) continue
      const i = Math.round((u + 75) / 5.05 + v)
      f.parkedCar(u, v, i % 3 !== 0, vehicles[i % vehicles.length], i % 2 ? 0.12 : Math.PI)
    }
  }
  for (const u of [-72, -33, 25, 65]) f.lightPole(u, 21, 7.4)
  for (const u of [74, 77]) f.part(u, f.grade(u, 29) + 4.05, 29, 0.27, 8.1, 0.27, '#4b4c46', true)
  f.signDouble(75.5, f.grade(75.5, 29) + 7.35, 29, 5.4, 2.48, 0.4, 'CHEVROLET / BUICK / GMC', '#252724', '#d6d3ca')
}

function stripesStore(scene: VoxelAssembly) {
  const f = frontage(scene, -884.4, -36.8, -0.595)
  f.patch(-34, 25, -12, 32, concrete)
  f.wall(0, 8.1, 27.5, 15.5, 4.65, '#d9d6d0')
  f.part(0, 0.39, 8.14, 27.5, 0.78, 0.12, '#a63c39')
  f.part(0, 4.37, 8.43, 27.72, 0.75, 0.88, blue)
  f.part(0, 3.92, 8.89, 27.7, 0.15, 0.09, '#d4a246')
  f.glazing(-2.2, 1.67, 8.1, 18.4, 2.54, '#a39a8a', 9)
  f.sign(1.3, 4.36, 8.89, 10.8, 0.62, 'STRIPES', '#f5eee2')
  f.part(13.77, 0.39, 0.35, 0.11, 0.78, 15.48, '#a63c39')
  f.parkedCar(9.5, 11.8, true, '#454647')
  f.parkedCar(-9, 12, false, '#d2d1cc')
  f.part(19, 3.15, 17.8, 0.23, 6.3, 0.23, '#a6a6a0', true)
  f.signDouble(19, 5.65, 17.8, 3.2, 1.3, 0.26, 'SUNOCO', '#f7d970', blue)
  f.signDouble(19, 4.2, 17.8, 2.65, 1.35, 0.22, 'UNLEADED / DIESEL', '#ddd8c9', '#313732')
}

function sunocoCanopy(scene: VoxelAssembly) {
  const f = frontage(scene, -903.3, -14.84, -0.615)
  f.part(0, 4.91, 0, 51.25, 0.87, 7.4, '#dedbd2', true)
  f.part(0, 4.93, 0, 51.42, 0.62, 7.53, blue)
  for (const u of [-22, 22]) {
    f.part(u, 4.93, 3.8, 5.2, 0.62, 0.085, '#a94234')
    f.sign(u, 4.94, 3.86, 5.0, 0.55, 'SUNOCO', '#f3d271')
  }
  for (const u of [-18, -9, 0, 9, 18]) {
    f.part(u, 0.15, 0, 3.8, 0.24, 1.35, '#beb9b0')
    f.part(u + 1.57, 2.33, 0, 0.36, 4.66, 0.36, '#c8c5bb', true)
    scene.model(storefrontKit.pump, f.at(u, 0.24, 0), [0.92, 1.68, 0.68], f.yaw,
      { '#ac343e': '#d7a843', '#d7d8ce': blue })
    f.part(u, 1.02, 0, 0.85, 1.6, 0.62, blue, true)
  }
}

function countryComfort(scene: VoxelAssembly) {
  const f = frontage(scene, -855.25, 55.0, true)
  f.patch(-20.7, 21.7, -42, 10, asphalt)
  f.wall(0, -30, 42.7, 10.9, 2.85, '#c6bda7')
  f.gable(0, -30, 43.1, 11.2, 2.85, 1.1, '#7a766a', '#c6bda7')
  for (const [u, v, width, depth, side] of [[15.7, 0, 11.2, 30.0, -1], [-15.6, -9.65, 11.5, 20.35, 1]] as const) {
    f.wall(u, v, width, depth, 2.82, '#c6bda7')
    f.frontGable(u, v, width + 0.46, depth + 0.2, 2.8, 1.2, '#8b8170', '#c6bda7')
    f.glazing(u, 1.36, v, 2.5, 1.25, '#665b4c', 3)
    const edge = u + side * width / 2
    f.part(edge + side * 0.9, 2.67, v - depth / 2, 2.1, 0.15, depth, '#a8a092')
    for (let z = v - 3; z > v - depth + 1; z -= 4.4) {
      f.glazingSide(edge, 1.42, z, 1.6, 1.35, '#7b6d59', 2, side)
      f.part(edge + side * 0.07, 1.0, z - 1.45, 0.12, 2.0, 0.8, '#77584d')
      f.part(edge + side * 1.82, 1.31, z, 0.11, 2.62, 0.11, '#ded7c5', true)
    }
  }
  f.signDouble(-14.6, 4.25, 7.5, 4.55, 1.9, 0.23, 'COUNTRY COMFORT INN', '#ece5b7', '#45593b')
  f.part(-14.6, 2.15, 7.5, 0.19, 4.3, 0.19, '#8b8471', true)
}

type Shop = {
  wall: string
  roof: string
  facade?: 'gable' | 'flat' | 'garage' | 'porch'
  label?: string
  trim?: string
  height?: number
  apron?: number
}

function shop(id: string, northFacing: boolean, style: Shop) {
  return (scene: VoxelAssembly) => {
    const building = map.buildings.find(({ buildingId }) => buildingId === id)!
    const ring = building.rings[0]
    const xs = ring.map(([x]) => x)
    const zs = ring.map(([, z]) => z)
    const width = Math.max(...xs) - Math.min(...xs)
    const depth = Math.max(...zs) - Math.min(...zs)
    const f = frontage(scene, Math.min(...xs) + width / 2, northFacing ? Math.min(...zs) : Math.max(...zs), northFacing)
    const height = style.height ?? 3.05
    const trim = style.trim ?? '#a39985'
    const apron = style.apron ?? 2
    f.patch(-width / 2, width / 2, -0.2, apron, concrete)
    f.wall(0, 0, width, depth, height, style.wall)
    if (style.facade === 'flat' || style.facade === 'garage') {
      f.part(0, height, -depth / 2, width + 0.28, 0.2, depth + 0.25, style.roof)
    } else {
      f.gable(0, 0, width + 0.36, depth, height - 0.035, Math.min(1.48, depth * 0.1), style.roof, style.wall)
    }

    if (style.facade === 'garage') {
      for (const u of [-width / 4, width / 4]) f.rollUpDoor(u, 0, width * 0.37, height - 0.58, trim, '#a5a293', true)
    } else {
      f.part(0, 0.32, 0.04, width, 0.64, 0.12, '#9d8b75')
      f.glazing(0, 1.09, 0.07, 1.06, 2.14, trim)
      for (const u of [-width * 0.29, width * 0.29]) f.glazing(u, 1.44, 0.07, width * 0.23, 1.24, trim, 2)
    }
    if (style.facade === 'porch') {
      const reach = Math.min(2.1, apron)
      f.slope(0, 0, width + 0.22, -0.05, reach, height + 0.64, height - 0.61, trim)
      for (const u of [-width / 2 + 0.3, -width / 4, width / 4, width / 2 - 0.3]) {
        f.part(u, (height - 0.61) / 2, reach - 0.08, 0.13, height - 0.61, 0.14, '#80705b', true)
      }
    }
    if (style.label) {
      f.sign(0, height - 0.25, style.facade === 'porch' ? Math.min(2.1, apron) + 0.09 : 0.08,
        width * 0.66, 0.66, style.label, '#f1e7d3', '#554b3c')
    }
  }
}

function aceHardware(scene: VoxelAssembly) {
  const f = frontage(scene, -636.2, 83.05, true)
  f.patch(-24.5, 27.5, -39, 38, concrete)
  f.wall(0.0, 0, 38.5, 39.2, 4.5, '#bfb097')
  f.gable(0, 0, 39, 39.2, 4.48, 1.22, '#a9a08b', '#bfb097')
  f.slope(0, 0, 39, -0.25, 3.05, 4.53, 3.35, '#a99b83')
  f.part(0, 3.35, 3.08, 39.05, 0.32, 0.18, '#d4c4a6')
  f.part(1.5, 4.45, 0.93, 10.8, 2.0, 0.28, '#c4b89d')
  f.sign(1.5, 4.48, 1.105, 9.8, 1.55, 'ACE', '#a93631', '#c4b89d')
  f.glazing(0, 1.29, 0, 18, 2.4, '#666451', 9)
  for (const u of [-18.6, -11.5, -4.4, 4.4, 11.5, 18.6]) {
    f.part(u, 1.62, 3, 0.2, 3.24, 0.2, '#928570', true)
  }
  for (const u of [-16, -12.8, 9.2, 11.2, 13.2, 15.2]) {
    const y = f.grade(u, 1.9)
    f.part(u, y + 0.47, 1.9, 1.1, 0.9, 1.23, u < 0 ? '#767c43' : '#8b7653', true)
  }
  for (const u of [-16, -12.5, -9, -5.5, -2, 1.5, 5, 8.5, 12, 15.5, 19]) {
    f.patch(u, u + 0.085, 10.03, 15.62, '#d9d0b9', 0.085)
  }
  f.parkedCar(-12, 12.8, true, '#494b48')
  f.parkedCar(9, 27.1, false, '#aeb1af')
  f.lightPole(-10, 21)
}

function coveredCarLot(scene: VoxelAssembly) {
  const f = frontage(scene, -781.7, 1.0, false)
  f.patch(-27, 28, -13, 15.5, '#a59b85')
  f.wall(7.15, -8.6, 31.6, 11.65, 3.15, '#c4c1b7')
  for (const u of [-2.7, 6, 14.7]) f.rollUpDoor(u, -8.6, 3.8, 2.65)
  f.slope(-9.8, 0, 19.6, -10.9, 0.8, 3.48, 2.78, '#91918b')
  for (const u of [-19, -13, -7, -1]) f.part(u, 1.39, 0.7, 0.11, 2.78, 0.11, '#777a76', true)
  for (let u = -22; u <= 18; u += 4) {
    f.parkedCar(u, 5.0, u % 3 === 0, u < 0 ? '#c8c8c0' : '#44494b', 0.7)
  }
  f.fence(-27, 12.2, -1.2, 12.2, 1.24)
  f.fence(6, 12.2, 28, 12.2, 1.24)
  f.part(23, 2.95, 9, 0.18, 5.9, 0.18, '#4d4c45', true)
  f.signDouble(23, 5.45, 9, 4.1, 0.96, 0.19, 'USED CARS', '#e3dfcd', '#434742')
  f.signDouble(23, 4.34, 9, 4.1, 0.89, 0.19, 'YOUR AD HERE', '#953e36', '#d4c9b6')
  mapTree(scene, -752, 8.8, 1.25, false, 0.5)
}

function antiques(scene: VoxelAssembly) {
  const f = frontage(scene, -785.35, 50.6, true)
  const red = '#ad4137'
  const posts = '#887254'
  f.patch(-16, 14.5, -17.5, 7.4, '#9f9583')
  f.wall(0, 0, 12.65, 15.5, 2.69, '#bcb5a4')
  f.gable(0, 0, 12.95, 15.6, 2.67, 1.04, red, '#bcb5a4')
  f.slope(0, 0, 13.0, -1.12, 0.28, 3.64, 2.66, red)
  for (let u = -6.25; u < 6.4; u += 0.22) f.slope(u, 0, 0.026, -1.1, 0.29, 3.65, 2.68, '#9b3832')
  f.slope(0, 0, 13.45, 0.15, 2.65, 2.69, 2.38, '#a64338')
  f.part(0, 2.37, 2.65, 13.42, 0.12, 0.14, '#cfc0a9')
  for (const u of [-6.42, -3.32, 0, 3.32, 6.42]) f.part(u, 1.18, 2.56, 0.13, 2.36, 0.17, posts, true)
  f.glazing(0, 1.11, 0, 1.05, 2.14, '#6e5c47')
  for (const side of [-1, 1]) {
    f.glazing(side * 3.45, 1.53, 0, 3.88, 1.36, '#6e5c47', 3)
    f.part(side * 3.65, 0.88, 2.63, 5.54, 0.09, 0.09, posts)
    for (let u = 1.07; u < 6.4; u += 0.33) f.part(u * side, 0.48, 2.63, 0.06, 0.89, 0.07, posts)
  }
  f.sign(4.65, 2.17, 2.74, 2.18, 0.37, 'ANTIQUES', '#453b31', '#ccbea4')
  f.part(-10.1, 1.34, -8.4, 2.22, 2.31, 4.6, red, true)
  for (const u of [-11.25, -8.95]) f.part(u, 0.4, -8.34, 0.17, 0.63, 0.6, '#393a35')
  f.parkedCar(-10.4, 1.98, false, '#775051', Math.PI / 2)
  mapTree(scene, -776.6, 56.8, 1.37, false, 0.6)
  mapTree(scene, -797.4, 63.1, 1.55, false, 1.16)
}

function valueInn(scene: VoxelAssembly) {
  const f = frontage(scene, -480.0, 58.0, true)
  f.patch(-18.5, 24.0, -57, 12.5, asphalt)
  for (const [u, v, depth, side] of [[18.8, 0.45, 58.4, -1], [-13.25, -7.1, 50.55, 1]] as const) {
    f.wall(u, v, 9.55, depth, 2.75, '#aab5ba')
    f.frontGable(u, v, 9.86, depth, 2.72, 1.25, '#77828a', '#aab5ba')
    const edge = u + side * 4.775
    f.part(edge + side * 0.74, 2.62, v - depth / 2, 1.8, 0.14, depth, '#b9c0bd')
    for (let z = v - 2.7; z > v - depth + 1; z -= 4.1) {
      f.part(edge + side * 0.05, 1.04, z, 0.12, 2.08, 0.84, blue)
      f.glazingSide(edge, 1.45, z - 1.48, 1.54, 1.28, '#ddd8cc', 2, side)
      f.part(edge + side * 1.55, 1.28, z + 1.44, 0.11, 2.56, 0.11, '#cdcac0', true)
    }
  }
  f.wall(8.0, 0.62, 12.0, 5.7, 2.79, '#aab5ba')
  f.frontGable(8, 0.72, 12.3, 6, 2.77, 1.4, '#77828a', '#aab5ba')
  f.glazing(7.5, 1.35, 0.63, 4.9, 1.48, '#d1cfc5', 3)
  for (const u of [-4, 3.2]) {
    for (const v of [0.4, -6.4]) f.part(u, 1.72, v, 0.22, 3.44, 0.22, '#d2d1c9', true)
  }
  f.frontGable(-0.4, 0.62, 7.8, 7.3, 3.46, 1.66, '#57758c', '#bac0bd')
  f.part(20, 2.94, 11.5, 1.85, 5.9, 0.27, '#383b3c', true)
  f.signDouble(20, 5.45, 11.5, 4.6, 2.57, 0.29, 'AMERICA’S BEST VALUE INN', '#f1e7cc', '#244c88')
  f.parkedCar(9.2, 4.2, true, '#d5d5cc')
}

function indianCarWash(scene: VoxelAssembly) {
  const f = frontage(scene, -389.8, 15.83, false)
  const brick = '#87725a'
  f.patch(-12, 11.8, -6.0, 6, concrete)
  f.wall(0, -5.46, 22.8, 0.45, 2.9, brick)
  f.wall(8.8, 0, 5.2, 5.8, 2.9, brick)
  f.glazing(8.7, 1.44, 0.04, 2.26, 1.41, '#b1a083', 2)
  for (const u of [-11.25, -5.4, 0.5, 6.15]) {
    f.wall(u, 0, 0.28, 5.6, 2.87, brick)
    f.part(u, 1.46, 0.22, 0.42, 2.92, 0.38, '#705e49', true)
  }
  f.part(0, 2.99, -2.9, 23.1, 0.28, 6.25, '#8b4a3a')
  f.part(0, 3.12, -2.9, 22.9, 0.11, 6.13, '#a89782')
  f.sign(4.15, 3.93, -0.35, 5.35, 1.22, 'INDIAN CAR WASH', '#645d4c', '#dad1be')
}

export const westCentralModels = [
  ['734276268', bayer, 'Bayer Chevrolet'],
  ['734276269', stripesStore, 'Stripes'],
  ['1107204675', sunocoCanopy, 'Sunoco canopy'],
  ['734276267', countryComfort, 'Country Comfort Inn'],
  ['1107204678', coveredCarLot, 'Covered car lot near 9th'],
  ['1107204533', antiques, 'Red-awning antique shop'],
  ['1107204504', shop('1107204504', true, { wall: '#c3c0b4', roof: '#a4a8a4', trim: '#d1cbba', facade: 'porch', apron: 5, label: 'COFFEE' }), 'Coffee shop west of Elm'],
  ['1107204680', shop('1107204680', false, { wall: '#b9a17a', roof: '#55805a', trim: '#4d7851', facade: 'porch', apron: 9 }), 'Green-awning shop'],
  ['1107204485', aceHardware, 'Stroebel Ace Hardware'],
  ['1107204493', shop('1107204493', false, { wall: '#a58866', roof: '#87775e', trim: '#806c56', apron: 8 }), 'Tan storefront east of Elm'],
  ['1107204491', shop('1107204491', false, { wall: '#c9c4b7', roof: '#9e9d92', trim: '#803e35', facade: 'flat', apron: 6 }), 'White storefront at Ross'],
  ['1107204492', shop('1107204492', false, { wall: '#c1a68f', roof: '#a64a42', trim: '#86463a', apron: 6 }), 'Red-roof frontage east of Ross'],
  ['1107204490', shop('1107204490', false, { wall: '#cbc9be', roof: '#97725d', trim: '#c9c3b4', apron: 5 }), 'White cottage east of Ross'],
  ['1107204488', shop('1107204488', false, { wall: '#9f7955', roof: '#7e6d58', trim: '#886b4a', facade: 'porch', apron: 4 }), 'Stone frontage near Travis'],
  ['1107204486', shop('1107204486', true, { wall: '#c2beb0', roof: '#81796e', apron: 5 }), 'Cottage across from Ross'],
  ['1107204487', shop('1107204487', true, { wall: '#c9c7bd', roof: '#858279', apron: 5 }), 'Cottage near Travis'],
  ['1107204489', shop('1107204489', false, { wall: '#bfc3b6', roof: '#a6aba4', trim: '#c9cec5', facade: 'garage', apron: 6, height: 3.7 }), 'Metal shop east of Travis'],
  ['1107204188', shop('1107204188', false, { wall: '#d4d1c6', roof: '#838170', trim: '#9c9b90', facade: 'porch', apron: 4 }), 'White frontage at North Page'],
  ['734276194', valueInn, 'America’s Best Value Inn'],
  ['734276192', shop('734276192', true, { wall: cream, roof: '#a9a38d', trim: '#bdb39a', facade: 'porch', label: 'COMANCHE CLEANERS & LAUNDRY', apron: 16 }), 'Comanche Cleaners & Laundry'],
  ['1107204187', indianCarWash, 'Indian Car Wash'],
] as const
