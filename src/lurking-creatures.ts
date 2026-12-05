import { Box3, Group, MathUtils, Vector3 } from 'three'
import type { Object3D, PerspectiveCamera, Vector3Tuple } from 'three'
import { audioBank, type ActiveVoiceHandle, type SpatialEmitter } from './audio-bank'
import { AUDIO_MANIFEST, SPATIAL_PROFILES } from './audio-manifest'
import { characterJoint, createCharacterLoader } from './character-models'
import town from './downtown.json'
import { terrainHeight } from './terrain'

const minSpawnDistance = 26
const fleeDistance = 25
const approachSpookDistance = 42
const sightingRange = 64
const maxEscapeDistance = 66
// Prefer ducking sideways into alleys and around building corners to break sightlines naturally.
const escapeAngles = [1.18, -1.18, 1.57, -1.57, 0.72, -0.72, 2.02, -2.02, 0, Math.PI]
const roadSites = town.roads.filter(({ playable, width }) => playable && width >= 4).flatMap(({ a, b, width }) => {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const length = Math.hypot(dx, dz)
  if (length < 12) return []
  const samples = Math.max(1, Math.round(length / 15))
  return Array.from({ length: samples }, (_, i) => {
    const fraction = (i + 0.5) / samples
    return { x: a[0] + dx * fraction, z: a[1] + dz * fraction, nx: -dz / length, nz: dx / length, width }
  })
})

const creatures = [
  { name: 'crawler-rigged', scale: 0.76, legs: ['FrontLegL_Upper', 'FrontLegR_Upper', 'HindLegR_Thigh', 'HindLegL_Thigh'], arms: [] },
  { name: 'hollow-tall-rigged', scale: 0.84, legs: ['LegL_Thigh', 'LegR_Thigh'], arms: ['ArmL_Upper', 'ArmR_Upper'] },
  { name: 'nightmare-rigged', scale: 0.83, legs: ['LegL', 'LegR'], arms: ['ArmL', 'ArmR'] },
]

type Actor = { body: Group, limbs: { node: Object3D, rest: number, side: number }[], head?: Object3D }
export type LurkerRoof = {
  center: Vector3Tuple
  corners: readonly number[][]
  /** A pitched roof: `center` is on the ridge; the eave line height, ridge direction, rise over run, and hip ends. */
  pitched?: { eaveY: number, along: readonly [number, number], pitch: number, hip: boolean }
}
type Leg = { end: Vector3, surface: 'ground' | 'roof' | 'jump' }
type Route = Leg & { start: Vector3, time: number, duration: number }
type Sighting = {
  actor: Actor
  position: Vector3
  time: number
  wait: number
  path: Leg[]
  route?: Route
  running: boolean
  traveled: number
  hiddenTime: number
  retry: number
  lastPlayerDist: number
}
type ClearView = (origin: Vector3, x: number, y: number, z: number) => boolean

export function createLurkingCreatures(roofs: readonly LurkerRoof[], groundHeight: (x: number, z: number) => number,
  hasClearView: ClearView,
) {
  const root = new Group()
  root.name = 'Lurking creatures'
  root.visible = false
  const loader = createCharacterLoader()
  const actors: Actor[] = []
  for (const { name, scale, legs, arms } of creatures) {
    loader.load(name, (model) => {
      const body = new Group()
      body.name = name
      model.scale.setScalar(scale)
      model.position.y = -new Box3().setFromObject(model).min.y
      body.add(model)
      body.visible = false
      root.add(body)
      const limbs = [...legs, ...arms].flatMap((name, index) => {
        const node = characterJoint(model, name)
        if (!node) return []
        const side = (index % 2 ? -1 : 1) * (index >= legs.length ? -1 : 1)
        return [{ node, rest: node.rotation.x, side }]
      })
      actors.push({ body, limbs, head: characterJoint(model, 'Head') })
    })
  }

  const view = new Vector3()
  const probe = new Vector3()
  const ground = (x: number, z: number) => new Vector3(x, groundHeight(x, z), z)
  let nextSighting = 4
  let sighting: Sighting | undefined
  let voiceEmitter: SpatialEmitter | null = null
  let activeVoice: ActiveVoiceHandle | null = null

  function creatureVoicePos(pos: Vector3) {
    return { x: pos.x, y: pos.y + 1.15, z: pos.z }
  }

  function ensureVoiceEmitter(pos: Vector3): SpatialEmitter | null {
    const voicePos = creatureVoicePos(pos)
    if (!voiceEmitter) {
      voiceEmitter = audioBank.createSpatialEmitter(
        'ambient',
        SPATIAL_PROFILES.creature,
        voicePos,
        AUDIO_MANIFEST['creatures.lurk'].reverb,
      )
    } else {
      voiceEmitter.setPosition(voicePos, true)
    }
    return voiceEmitter
  }

  function legClear(start: Vector3, end: Vector3) {
    const span = Math.hypot(end.x - start.x, end.z - start.z)
    if (span < 0.01) return false
    const sideX = (end.z - start.z) / span * 0.36
    const sideZ = (start.x - end.x) / span * 0.36
    for (const side of [-1, 1]) {
      probe.set(start.x + sideX * side, start.y + 0.8, start.z + sideZ * side)
      if (!hasClearView(probe, end.x + sideX * side, end.y + 0.8, end.z + sideZ * side)) return false
    }
    return true
  }

  function groundRoute(start: Vector3, end: Vector3) {
    const mid = ground((start.x + end.x) / 2, (start.z + end.z) / 2)
    return Math.abs(mid.y - start.y) < 3 && Math.abs(end.y - mid.y) < 3 &&
      legClear(start, mid) && legClear(mid, end)
  }

  function jumpHeight(startY: number, endY: number, t: number) {
    return startY + (endY - startY) * t * t + Math.sin(Math.PI * t) * 1.4
  }

  function roofRoute(roof: LurkerRoof, start: Vector3, player: Vector3): Leg[] | undefined {
    const [x, y, z] = roof.center
    const exits = roof.corners.map(([ax, az], index) => {
      const [bx, bz] = roof.corners[(index + 1) % roof.corners.length]
      const mx = (ax + bx) / 2
      const mz = (az + bz) / 2
      const span = Math.hypot(bx - ax, bz - az)
      const nx = (bz - az) / span
      const nz = (ax - bx) / span
      const outward = Math.sign((mx - x) * nx + (mz - z) * nz)
      const dx = nx * outward
      const dz = nz * outward
      return { mx, mz, dx, dz, score: (x - player.x) * dx + (z - player.z) * dz }
    }).sort((a, b) => b.score - a.score)
    for (const { mx, mz, dx, dz } of exits) {
      // On a pitched roof the walk to the edge runs down the slope, except off a gable end, which stays at the ridge.
      let edgeY = y
      if (roof.pitched) {
        const { eaveY, along, pitch, hip } = roof.pitched
        const endward = Math.abs(dx * along[0] + dz * along[1]) > 0.7
        edgeY = endward && !hip ? y : eaveY + 0.75 * pitch
      }
      const edge = new Vector3(mx - dx * 0.75, edgeY, mz - dz * 0.75)
      const landing = ground(mx + dx * 3.65, mz + dz * 3.65)
      if (edgeY - landing.y < 1 || edgeY - landing.y > 9 || !legClear(start, edge)) continue
      const samples = [0.25, 0.5, 0.75].map((t) => new Vector3(
        MathUtils.lerp(edge.x, landing.x, t), jumpHeight(edgeY, landing.y, t), MathUtils.lerp(edge.z, landing.z, t),
      ))
      const jump = [edge, ...samples, landing]
      if (jump.slice(1).every((point, index) => legClear(jump[index], point))) {
        return [{ end: edge, surface: 'roof' }, { end: landing, surface: 'jump' }]
      }
    }
  }

  function runAway(start: Vector3, player: Vector3): Leg | undefined {
    const away = Math.atan2(start.z - player.z, start.x - player.x)
    let openRoute: Leg | undefined
    // First try longer corner-ducking legs (20m, then 13m) that immediately break line-of-sight behind buildings.
    for (const stepDist of [20, 13]) {
      for (const angle of escapeAngles) {
        const dx = Math.cos(away + angle)
        const dz = Math.sin(away + angle)
        const end = ground(start.x + dx * stepDist, start.z + dz * stepDist)
        if (!groundRoute(start, end)) continue
        const route: Leg = { end, surface: 'ground' }
        if (!hasClearView(player, end.x, end.y + 1.75, end.z)) return route
        if (!openRoute && Math.abs(angle) <= 1.25) openRoute = route
      }
    }
    if (openRoute) return openRoute
    for (const angle of escapeAngles) {
      const end = ground(start.x + Math.cos(away + angle) * 6, start.z + Math.sin(away + angle) * 6)
      if (groundRoute(start, end)) return { end, surface: 'ground' }
    }
  }

  function observe(camera: PerspectiveCamera): Sighting | undefined {
    if (!actors.length) return
    camera.getWorldDirection(view)
    const { x: px, y: py, z: pz } = camera.position
    const actor = actors[Math.floor(Math.random() * actors.length)]
    const roll = Math.random()
    const style = roll < 0.24 ? 'roof' : roll < 0.54 ? 'cross' : 'lurk'
    const candidates: { x: number, z: number, cross?: [number, number], roof?: LurkerRoof }[] = []
    function consider(x: number, z: number, cross?: [number, number], roof?: LurkerRoof) {
      const dx = x - px
      const dz = z - pz
      const distance = Math.hypot(dx, dz)
      if (distance < minSpawnDistance || distance > sightingRange) return
      const dy = (roof?.center[1] ?? terrainHeight(x, z)) - py
      if ((dx * view.x + (dy + 1.25) * view.y + dz * view.z) / Math.hypot(distance, dy + 1.25) < 0.7) return
      candidates.push({ x, z, cross, roof })
    }
    if (style === 'roof') {
      for (const roof of roofs) {
        consider(roof.center[0], roof.center[2], undefined, roof)
      }
    } else {
      for (const { x, z, nx, nz, width } of roadSites) {
        const edge = width / 2 + 0.9
        for (const side of [-1, 1]) {
          const dx = nx * edge * side
          const dz = nz * edge * side
          consider(x + dx, z + dz, style === 'cross' ? [x - dx, z - dz] : undefined)
        }
      }
    }
    for (let attempt = 0; attempt < 12 && candidates.length; attempt++) {
      const [{ x, z, cross, roof }] = candidates.splice(Math.floor(Math.random() * candidates.length), 1)
      const position = roof ? new Vector3(...roof.center) : ground(x, z)
      if (!hasClearView(camera.position, x, position.y + 1.25, z)) continue
      const path = roof ? roofRoute(roof, position, camera.position) : []
      if (!path) continue
      if (cross) {
        const end = ground(...cross)
        if (!groundRoute(position, end) || end.distanceTo(camera.position) < fleeDistance) continue
        path.push({ end, surface: 'ground' })
      }
      const wait = style === 'cross'
        ? MathUtils.randFloat(0.25, 0.65)
        : style === 'roof'
          ? MathUtils.randFloat(3.0, 5.0)
          : MathUtils.randFloat(1.9, 3.6)
      actor.body.rotation.y = Math.atan2(x - px, z - pz)
      return {
        actor,
        position,
        path,
        wait,
        time: 0,
        running: false,
        traveled: 0,
        hiddenTime: 0,
        retry: 0,
        lastPlayerDist: position.distanceTo(camera.position),
      }
    }
  }

  function endSighting() {
    if (sighting) sighting.actor.body.visible = false
    activeVoice?.stop(0.65)
    activeVoice = null
    root.visible = false
    sighting = undefined
    nextSighting = MathUtils.randFloat(9, 19)
  }

  return {
    root,
    update(delta: number, camera: PerspectiveCamera) {
      let activeDelta = delta
      if (!sighting) {
        nextSighting -= delta
        if (nextSighting > 0) return
        activeDelta = -nextSighting
        sighting = observe(camera)
        if (!sighting) {
          nextSighting = MathUtils.randFloat(1.1, 2.5)
          return
        }
        const emitter = ensureVoiceEmitter(sighting.position)
        if (emitter) {
          activeVoice?.stop(0.2)
          activeVoice = audioBank.playOnEmitter(emitter, 'creatures.lurk')
        }
      }
      const event = sighting
      event.time += activeDelta
      const { actor, time, position } = event
      const player = camera.position
      const distToPlayer = position.distanceTo(player)
      const closingSpeed = activeDelta > 0.0001 ? (event.lastPlayerDist - distToPlayer) / activeDelta : 0
      event.lastPlayerDist = distToPlayer
      const close = distToPlayer < fleeDistance
      const approached = distToPlayer < approachSpookDistance && closingSpeed > 2.2
      const rushedFast = distToPlayer < 50 && closingSpeed > 11
      if (!event.running && (close || approached || rushedFast || time >= event.wait)) {
        event.running = true
        if ((close || approached || rushedFast) && event.path[0]?.surface === 'ground') event.path.length = 0
        const emitter = ensureVoiceEmitter(position)
        if (emitter) {
          activeVoice?.stop(0.25)
          activeVoice = audioBank.playOnEmitter(emitter, 'creatures.flee')
        }
      }
      if (event.running && !event.route && time >= event.retry) {
        const leg = event.path.shift() ?? runAway(position, player)
        if (leg) {
          const length = Math.hypot(leg.end.x - position.x, leg.end.z - position.z)
          // Keep movement eerie and natural (never cartoonishly fast) — distance + corner-ducking handle evasion.
          event.route = { ...leg, start: position.clone(), time: 0, duration: length / (close ? 11.4 : 10.2) }
        } else {
          event.retry = time + 0.25
        }
      }
      const route = event.route
      const running = Boolean(route)
      let facing = Math.atan2(position.x - player.x, position.z - player.z)
      if (route) {
        facing = Math.atan2(route.start.x - route.end.x, route.start.z - route.end.z)
        route.time = Math.min(route.time + activeDelta, route.duration)
        const progress = route.time / route.duration
        const oldX = position.x
        const oldZ = position.z
        position.lerpVectors(route.start, route.end, progress)
        if (route.surface === 'jump') position.y = jumpHeight(route.start.y, route.end.y, progress)
        if (route.surface === 'ground') position.y = groundHeight(position.x, position.z)
        event.traveled += Math.hypot(position.x - oldX, position.z - oldZ)
        if (route.time >= route.duration) event.route = undefined
      }
      if (event.traveled > 4.5) {
        const distance = position.distanceTo(player)
        camera.getWorldDirection(view)
        const offscreen = distance > 22 && view.dot(probe.subVectors(position, player)) < distance * 0.25
        const occluded = (
          !hasClearView(player, position.x, position.y + 0.55, position.z) &&
          !hasClearView(player, position.x, position.y + 1.95, position.z)
        )
        const outOfSight = offscreen || occluded || distance > maxEscapeDistance
        event.hiddenTime = outOfSight ? event.hiddenTime + activeDelta : 0
        if (event.hiddenTime >= (occluded ? 0.25 : 0.55)) {
          endSighting()
          return
        }
      }
      const stride = route?.surface === 'jump' ? 0.4 : running ? 0.9 : 0.045
      actor.body.position.copy(position)
      if (running && route?.surface !== 'jump') actor.body.position.y += Math.abs(Math.sin(time * 17)) * 0.11
      voiceEmitter?.setPosition(creatureVoicePos(actor.body.position))
      const yaw = actor.body.rotation.y
      const turn = Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw))
      actor.body.rotation.set(running ? -0.23 : Math.sin(time * 2) * 0.025,
        yaw + turn * (1 - Math.exp(-15 * activeDelta)), running ? Math.sin(time * 14) * 0.075 : 0)
      for (const { node, rest, side } of actor.limbs) {
        node.rotation.x = rest + side * Math.sin(time * (running ? 17 : 2)) * stride
      }
      if (actor.head) actor.head.rotation.z = running ? 0 : Math.sin(time * 1.4) * 0.12
      root.visible = actor.body.visible = true
    },
    dispose() {
      activeVoice?.stop(0.05)
      activeVoice = null
      voiceEmitter?.dispose()
      voiceEmitter = null
      loader.dispose()
    },
  }
}
