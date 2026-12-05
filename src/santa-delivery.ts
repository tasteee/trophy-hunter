import { CubicBezierCurve3, MathUtils, Ray, Sphere, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'
import { audioBank, type SpatialEmitter } from './audio-bank'
import { SPATIAL_PROFILES } from './audio-manifest'
import { createSantaModels, reindeerCount, rudolphIndex } from './santa-models'
import type { SantaRoof } from './santa-roofs'
import type { EnemyRayHit } from './weapon-system'

const approachTime = 22
const visitTime = 180
const cruiseTime = 10
const spiralTime = 25
const seatedZ = -3.48
const approachRadius = 640
type Phase = 'approach' | 'visit' | 'cruise' | 'spiral' | 'away'
const phaseDurations = { approach: approachTime, cruise: cruiseTime, spiral: spiralTime }
const smooth = (t: number) => MathUtils.smoothstep(t, 0, 1)
const huntSaveKey = 'reindeer-trophy-hunter:reindeer-losses'

function loadLosses(): Set<number> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(huntSaveKey) ?? '[]')
    if (Array.isArray(ids)) {
      return new Set(ids.filter((id): id is number => Number.isInteger(id) && id >= 0 && id < reindeerCount))
    }
  } catch {
    // Progress stays in this session if browser storage is unavailable.
  }
  return new Set()
}

export function createSantaDelivery(roofs: readonly SantaRoof[]) {
  const models = createSantaModels()
  const { root, team, santa, sack } = models
  const defeated = loadLosses()
  const health = models.reindeer.map((_, index) => index === rudolphIndex ? 130 : 52)
  const shot = new Ray()
  const hitVolume = new Sphere()
  const hitPoint = new Vector3()
  models.setLosses(defeated)
  const roofPosition = new Vector3()
  const heading = new Vector3()
  const tangent = new Vector3()
  const listenerOffset = new Vector3()
  const yAxis = new Vector3(0, 1, 0)
  const visited = new Set<SantaRoof>()
  let previous: SantaRoof | undefined
  let phase: Phase = 'away'
  let time = 0
  let waitTime = 0
  let currentVisitTime = visitTime
  let hitThisVisit = false
  let curve: CubicBezierCurve3
  let spiralSide = 1
  let radius = 42
  let bellEmitter: SpatialEmitter | null = null
  let bellDelay = 0
  root.visible = false
  team.rotation.order = 'YXZ'

  function approach(listener: Vector3) {
    const choices = roofs.filter((roof) => roof !== previous)
    if (choices.length === 0) choices.push(roofs[0])
    const distance = ({ position: [x, , z] }: SantaRoof) => Math.hypot(x - listener.x, z - listener.z)
    const nearest = Math.min(...choices.map(distance))
    const nearby = choices.filter((roof) => distance(roof) <= Math.max(approachRadius, nearest + 120))
    const unvisited = nearby.filter((roof) => !visited.has(roof))
    if (!unvisited.length) nearby.forEach((roof) => visited.delete(roof))
    const candidates = unvisited.length ? unvisited : nearby
    const roof = candidates[Math.floor(Math.random() * candidates.length)]
    previous = roof
    visited.add(roof)
    roofPosition.set(...roof.position)
    heading.set(Math.sin(roof.yaw), 0, Math.cos(roof.yaw))
    const side = new Vector3(heading.z, 0, -heading.x)
    const sweep = MathUtils.randFloat(-130, 130)
    const point = (forward: number, height: number, sideways = 0) => roofPosition.clone()
      .addScaledVector(heading, forward).addScaledVector(side, sideways).add(new Vector3(0, height, 0))
    curve = new CubicBezierCurve3(point(-280, 164, sweep), point(-119, 111, sweep * 0.35),
      point(-34, 12), point(0, 0))
    phase = 'approach'
    bellDelay = 0
  }

  function updateSanta() {
    santa.visible = true
    sack.visible = false
    santa.position.set(0, 0.24, seatedZ)
    santa.rotation.y = 0
    models.animateSanta(-1.19, -1.19)
    if (phase !== 'visit') return

    const deliveryAnimationTime = 6
    const returning = time >= currentVisitTime - deliveryAnimationTime
    if (time >= deliveryAnimationTime && !returning) {
      santa.visible = false
      return
    }
    const step = returning ? currentVisitTime - time : time
    const hop = smooth(step / 1.4)
    const walk = smooth((step - 1.4) / 1.9)
    const descend = smooth((step - 3.3) / 2.3)
    santa.visible = descend < 0.97
    santa.position.set(1.25 * hop + 0.13 * walk,
      0.24 * (1 - hop) + Math.sin(Math.PI * hop) * 0.62 - 2.15 * descend,
      seatedZ + 2.68 * walk)
    const turn = smooth((step - 1.2) / 0.55)
    santa.rotation.y = Math.PI / 2 * hop * (1 - turn) + (returning ? Math.PI * smooth(step / 1.4) : 0)
    const stride = step > 1.4 && step < 3.3 ? Math.sin(step * 12) * 0.46 : 0
    models.animateSanta(-1.19 * (1 - hop) + stride, -1.19 * (1 - hop) - stride, stride)
    sack.visible = !returning && step > 0.5
  }

  function animateFlight() {
    if (phase === 'visit') {
      team.position.copy(roofPosition)
      team.rotation.set(0, previous!.yaw, 0)
      return
    }
    if (phase === 'spiral') {
      const t = time / spiralTime
      const angle = 5.4 * t + 5.6 * t ** 2
      const forward = radius * Math.sin(angle)
      const sideways = spiralSide * radius * (1 - Math.cos(angle))
      team.position.set(
        roofPosition.x + heading.x * (64 + forward) + heading.z * sideways,
        roofPosition.y + 15 + 7 * t + 333 * t ** 1.5,
        roofPosition.z + heading.z * (64 + forward) - heading.x * sideways,
      )
      team.rotation.set(-MathUtils.lerp(0.03, 0.65, smooth(t * 3)),
        previous!.yaw + spiralSide * angle, -spiralSide * 0.36 * smooth(t * 6))
      return
    }
    const landing = phase === 'approach'
    const progress = time / (landing ? approachTime : cruiseTime)
    const t = landing ? progress + progress ** 5 * (1 - progress) : progress
    curve.getPoint(t, team.position)
    curve.getTangent(t, tangent)
    const pitch = -Math.atan2(tangent.y, Math.hypot(tangent.x, tangent.z))
    const settle = landing ? 1 - smooth((t - 0.72) / 0.28) : smooth(t / 0.4)
    team.rotation.set(pitch * settle, Math.atan2(tangent.x, tangent.z), 0)
  }

  function advance(delta: number, listener: Vector3) {
    time += delta
    while (true) {
      const duration = phase === 'away' ? waitTime : phase === 'visit' ? currentVisitTime : phaseDurations[phase]
      if (time < duration) return
      time -= duration
      switch (phase) {
        case 'away':
          approach(listener)
          break
        case 'approach':
          phase = 'visit'
          currentVisitTime = visitTime
          hitThisVisit = false
          break
        case 'visit': {
          const point = (forward: number, height: number) => roofPosition.clone()
            .addScaledVector(heading, forward).add(new Vector3(0, height, 0))
          radius = MathUtils.randFloat(39, 45)
          spiralSide = Math.random() < 0.5 ? -1 : 1
          const joinSpeed = radius * 5.4 / spiralTime
          phase = 'cruise'
          curve = new CubicBezierCurve3(point(0, 0), point(7, 2),
            point(64 - joinSpeed * cruiseTime / 3, 14.07), point(64, 15))
          break
        }
        case 'cruise':
          phase = 'spiral'
          break
        case 'spiral':
          phase = 'away'
          waitTime = MathUtils.randFloat(60, 180) - approachTime
          break
      }
    }
  }

  function ensureBellEmitter(): SpatialEmitter | null {
    if (!bellEmitter) {
      bellEmitter = audioBank.createSpatialEmitter(
        'ambient',
        SPATIAL_PROFILES.santaSleigh,
        team.position,
        { preset: 'creepy', wet: 0.28, distanceWetBoost: 0.42 },
      )
    }
    return bellEmitter
  }

  function ringBells(distance: number) {
    const emitter = bellEmitter
    const ctx = audioBank.getContext()
    if (!emitter || !ctx || ctx.state !== 'running' || bellDelay > 0) return
    const range = phase === 'visit' ? 140 : SPATIAL_PROFILES.santaSleigh.maxDistance
    if (distance >= range) return
    bellDelay = phase === 'visit' ? MathUtils.randFloat(7, 12) : MathUtils.randFloat(1.35, 2.3)
    const volume = phase === 'visit' ? 0.042 : 0.085
    const start = ctx.currentTime
    for (const [index, frequency] of [1746, 2349, 1976].entries()) {
      const bell = ctx.createOscillator()
      const envelope = ctx.createGain()
      const onset = start + index * 0.11
      bell.type = 'sine'
      bell.frequency.value = frequency
      envelope.gain.setValueAtTime(0.0001, onset)
      envelope.gain.exponentialRampToValueAtTime(volume, onset + 0.012)
      envelope.gain.exponentialRampToValueAtTime(0.0001, onset + 0.34)
      bell.connect(envelope).connect(emitter.input)
      bell.start(onset)
      bell.stop(onset + 0.36)
      bell.onended = () => {
        try {
          bell.disconnect()
          envelope.disconnect()
        } catch {
          // Ignore cleanup errors.
        }
      }
    }
  }

  function raycastHit(origin: Vector3, direction: Vector3, maxDistance: number, damage: number): EnemyRayHit | null {
    if (phase !== 'visit' || hitThisVisit || !root.visible || defeated.size === reindeerCount) return null
    shot.set(origin, direction)
    let distance = maxDistance
    let target = -1
    let crit = false
    const test = (index: number, y: number, z: number, radius: number, head: boolean) => {
      hitVolume.radius = radius
      models.reindeer[index].localToWorld(hitVolume.center.set(0, y, z))
      if (!shot.intersectSphere(hitVolume, hitPoint)) return
      const candidate = hitPoint.distanceTo(origin)
      if (candidate >= distance) return
      distance = candidate
      target = index
      crit = head
    }
    models.reindeer.forEach((_, index) => {
      if (defeated.has(index)) return
      const rudolph = index === rudolphIndex
      test(index, rudolph ? 0.73 : 0.62, 0, rudolph ? 0.41 : 0.34, false)
      test(index, rudolph ? 1.22 : 1.03, rudolph ? 0.56 : 0.43, rudolph ? 0.30 : 0.24, true)
    })
    if (target < 0) return null
    health[target] -= crit ? damage * 2 : damage
    const killed = health[target] <= 0
    if (killed) {
      hitThisVisit = true
      defeated.add(target)
      models.setLosses(defeated)
      currentVisitTime = Math.min(currentVisitTime, Math.max(13, time + 7))
      try {
        localStorage.setItem(huntSaveKey, JSON.stringify([...defeated]))
      } catch {
        // The current session still reflects the result.
      }
    }
    return { point: shot.at(distance, new Vector3()), normal: direction.clone().negate(), distance, crit, killed }
  }

  return {
    root, raycastHit,
    unlockAudio() {
      audioBank.unlock()
      ensureBellEmitter()
    },
    update(delta: number, camera: PerspectiveCamera) {
      if (!roofs.length) return
      advance(delta, camera.position)
      root.visible = phase !== 'away'
      if (!root.visible) return
      animateFlight()
      listenerOffset.subVectors(team.position, camera.position)
      const distance = listenerOffset.length()
      root.visible = distance < 690
      if (root.visible) {
        models.animateTeam(time, phase !== 'visit')
        updateSanta()
        if (!bellEmitter && audioBank.getContext()?.state === 'running') ensureBellEmitter()
        bellEmitter?.setPosition(team.position)
        bellDelay -= delta
        ringBells(distance)
      }
    },
    dispose() {
      bellEmitter?.dispose()
      bellEmitter = null
      models.dispose()
    },
  }
}
