import type Rapier from '@dimforge/rapier3d-compat'
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from 'three'
import { centralHouseApproach } from './central-avenue-house'
import {
  createEnemyAssetFactory,
  type SoldierBodyType,
  type SoldierLoadout,
  type SoldierRig,
} from './enemy-models'
import { metersPerSecondToMph } from './motorcycle'
import type { PlayerStance } from './player-audio'
import type { RacistSoundCategory } from './racist-audio'
import { dairyQueenEntrance } from './storefronts'
import { pickRoadSite } from './enemy-road-spawns'
import type { CombatTargetSolver, EnemyRayHit, MeleeSweepOptions } from './weapon-system'
import { WEAPON_SPECS, type WeaponId } from './weapons'

export type EnemyMapMarker = {
  x: number
  z: number
  engaged: boolean
}

export type CombatHudSnapshot = {
  inCombat: boolean
  evading: boolean
  evadeRemaining: number
  evadeRequired: number
  activeEnemies: number
  reinforcementsInbound: boolean
  alertedCount: number
  maxSuspicion: number
  reinforcementTime: number
  reinforcementMax: number
  reinforcementWave: number
  kills: number
  playerHp: number
  playerMaxHp: number
  damageFlash: number
  banner: { text: string; tone: 'alert' | 'clear' | 'danger' } | null
}

type SoldierAwareness = 'idle' | 'reacting' | 'alerted' | 'engaged'
type RunnerState = 'none' | 'fleeing' | 'returning'
type PlayerVisibility = 'hidden' | 'partial' | 'obvious'

type AcrobatMove =
  | 'idle'
  | 'react'
  | 'alert_scan'
  | 'flee'
  | 'strafe'
  | 'cartwheel'
  | 'matrix_lean'
  | 'lunge'
  | 'katana_slash'
  | 'throw_grenade'
  | 'backflip'
  | 'roll_forward'
  | 'roll_backward'
  | 'roll_left'
  | 'roll_right'
  | 'bugle'
  | 'stagger'
  | 'knocked_out'
  | 'dead'

type SoldierEntity = {
  id: number
  squadId: string
  bodyType: SoldierBodyType
  loadout: SoldierLoadout
  rig: SoldierRig
  x: number
  y: number
  z: number
  yaw: number
  vx: number
  vz: number
  hp: number
  maxHp: number
  speedMult: number
  awareness: SoldierAwareness
  engaged: boolean
  reactionTimer: number
  reactionSilent: boolean
  alertTimer: number
  spotProgress: number
  lastKnownX: number
  lastKnownZ: number
  scanPhase: number
  runnerState: RunnerState
  runnerTimer: number
  bikeHitCooldown: number
  move: AcrobatMove
  moveTime: number
  moveDuration: number
  moveDir: number
  strafeSign: number
  strafeSwapTimer: number
  strafePauseTimer: number
  strafePaused: boolean
  flankAngle: number
  flankTimer: number
  fireCooldown: number
  grenadeCooldown: number
  grenadeThrownInMove: boolean
  dodgeCooldown: number
  lungeCooldown: number
  meleeHitApplied: boolean
  muzzleFlashTimer: number
  damagedSoundCooldown: number
  engagingSoundCooldown: number
  lastEngagingClip: number
  idleSoundCooldown: number
  lastIdleClip: number
  koLastSecond: number
  deadTimer: number
  idlePhase: number
  homeX: number
  homeZ: number
  homeYaw: number
  isReinforcement: boolean
}

type EnemyTracer = {
  line: Line
  positions: Float32Array
  material: LineBasicMaterial
  age: number
  life: number
}

type ShockRing = {
  mesh: Mesh
  material: { opacity: number }
  age: number
  life: number
}

type EnemyThrownGrenade = {
  mesh: Group
  ledMaterial: MeshBasicMaterial
  warnRing: Mesh
  warnRingMat: MeshBasicMaterial
  pos: Vector3
  vel: Vector3
  spin: Vector3
  fuse: number
  blastRadius: number
}

type EnemyExplosion = {
  group: Group
  core: Mesh
  coreMat: MeshBasicMaterial
  ring: Mesh
  ringMat: MeshBasicMaterial
  age: number
  life: number
  radius: number
}

type SoundPosition = { x: number; y: number; z: number }

type EnemyAudio = {
  playEnemyShot(distance: number, position?: SoundPosition): void
  playAcrobatSwoosh(distance: number, position?: SoundPosition): void
  playBugleCall(position?: SoundPosition): void
  playPlayerHit(): void
  playBounce(speed: number, position?: SoundPosition): void
  playExplosion(distance: number, position?: SoundPosition): void
  playCritHit(): void
}

type RacistVoiceAudio = {
  play(
    category: RacistSoundCategory,
    distance: number,
    options?: { excludeIndex?: number; delaySeconds?: number; volumeScale?: number; position?: SoundPosition },
  ): number
}

const [dqX, dqZ] = dairyQueenEntrance

type SoldierSpawn = {
  squadId: string
  x: number
  z: number
  yaw: number
  bodyType: SoldierBodyType
  loadout: SoldierLoadout
}

// Every group is 2 to 5 racists (never solo!), mixing short/standard/tall/heavy sizes & musket/katana/grenadier loadouts.
const INITIAL_SPAWNS: SoldierSpawn[] = [
  // Dairy Queen / Central Ave (group of 3 right across the lot for immediate varied action!)
  { squadId: 'dq-squad', x: dqX + 13.0, z: dqZ + 17.5, yaw: -2.4, bodyType: 'standard', loadout: 'musket' },
  { squadId: 'dq-squad', x: dqX + 16.5, z: dqZ + 16.2, yaw: -2.5, bodyType: 'tall', loadout: 'katana' },
  { squadId: 'dq-squad', x: dqX + 19.5, z: dqZ + 18.0, yaw: -2.6, bodyType: 'heavy', loadout: 'grenadier' },

  // Subway / West Central (group of 2)
  { squadId: 'subway-squad', x: -340.5, z: 20.5, yaw: 0.4, bodyType: 'short', loadout: 'katana' },
  { squadId: 'subway-squad', x: -344.2, z: 21.8, yaw: 0.2, bodyType: 'heavy', loadout: 'musket' },

  // Courthouse Square West (group of 4)
  { squadId: 'square-west', x: -27.5, z: 8.5, yaw: 1.1, bodyType: 'tall', loadout: 'musket' },
  { squadId: 'square-west', x: -23.5, z: 10.2, yaw: 0.8, bodyType: 'heavy', loadout: 'grenadier' },
  { squadId: 'square-west', x: -25.0, z: 13.4, yaw: 0.6, bodyType: 'short', loadout: 'katana' },
  { squadId: 'square-west', x: -20.5, z: 12.2, yaw: 0.9, bodyType: 'standard', loadout: 'musket' },

  // Courthouse Square East (group of 3)
  { squadId: 'square-east', x: 15.5, z: 21.5, yaw: -0.9, bodyType: 'heavy', loadout: 'katana' },
  { squadId: 'square-east', x: 19.2, z: 22.8, yaw: -1.1, bodyType: 'standard', loadout: 'grenadier' },
  { squadId: 'square-east', x: 17.4, z: 18.4, yaw: -0.7, bodyType: 'tall', loadout: 'musket' },

  // Stripes on West Central (big group of 5!)
  { squadId: 'stripes-squad', x: -886.5, z: 14.2, yaw: 2.8, bodyType: 'standard', loadout: 'musket' },
  { squadId: 'stripes-squad', x: -882.5, z: 15.6, yaw: 2.5, bodyType: 'tall', loadout: 'katana' },
  { squadId: 'stripes-squad', x: -879.0, z: 14.0, yaw: 2.6, bodyType: 'heavy', loadout: 'grenadier' },
  { squadId: 'stripes-squad', x: -884.5, z: 18.2, yaw: 2.9, bodyType: 'short', loadout: 'katana' },
  { squadId: 'stripes-squad', x: -880.5, z: 18.8, yaw: 2.7, bodyType: 'heavy', loadout: 'musket' },

  // Comanche City Park (group of 4)
  { squadId: 'park-squad', x: -1204.5, z: 621.0, yaw: -1.4, bodyType: 'tall', loadout: 'grenadier' },
  { squadId: 'park-squad', x: -1200.5, z: 623.5, yaw: -1.8, bodyType: 'short', loadout: 'katana' },
  { squadId: 'park-squad', x: -1202.0, z: 626.8, yaw: -1.6, bodyType: 'heavy', loadout: 'musket' },
  { squadId: 'park-squad', x: -1198.0, z: 620.5, yaw: -1.5, bodyType: 'standard', loadout: 'katana' },

  // 1205 E Central Ave (group of 3)
  { squadId: 'east-squad', x: centralHouseApproach[0] - 8.5, z: centralHouseApproach[1] + 5.0, yaw: 1.4, bodyType: 'heavy', loadout: 'grenadier' },
  { squadId: 'east-squad', x: centralHouseApproach[0] - 4.5, z: centralHouseApproach[1] + 6.4, yaw: 1.1, bodyType: 'standard', loadout: 'musket' },
  { squadId: 'east-squad', x: centralHouseApproach[0] - 6.4, z: centralHouseApproach[1] + 8.6, yaw: 1.2, bodyType: 'short', loadout: 'katana' },
]

const BODY_TYPES: SoldierBodyType[] = ['short', 'standard', 'tall', 'heavy']
const LOADOUTS: SoldierLoadout[] = ['musket', 'katana', 'grenadier']

const MAX_SOLDIERS = 52
/** Roadside squads: small groups that appear on roads around the player and are dropped again once left far behind. */
const ROAD_SQUAD_PREFIX = 'road-'
const MAX_ROAD_SOLDIERS = 12
const ROAD_SPAWN_INTERVAL_S = 4
const ROAD_SPAWN_MIN_M = 70
const ROAD_SPAWN_MAX_M = 210
const ROAD_DESPAWN_M = 300
const MAX_ENGAGED = 12
const PLAYER_MAX_HP = 100
const ENEMY_GRENADE_GRAVITY = 15.5
const ENEMY_GRENADE_FUSE = 2.4
const ENEMY_GRENADE_RADIUS = 4.8
const AUTO_KILL_SPEED_MPS = 35 / metersPerSecondToMph
const REACTION_DELAY_S = 1.0
const PARTIAL_SPOT_TIME_S = 2.0
const OBVIOUS_SPOT_TIME_S = 0.65
const SPOT_DECAY_RATE = 0.85
const ALERT_SEARCH_DURATION_S = 18.0

const tmpA = new Vector3()
const tmpB = new Vector3()
const tmpC = new Vector3()

function soldierVoicePos(s: SoldierEntity): SoundPosition {
  return { x: s.x, y: s.y + 1.55, z: s.z }
}

function soldierBodyPos(s: SoldierEntity): SoundPosition {
  return { x: s.x, y: s.y + 1.05, z: s.z }
}

function angleDiff(target: number, current: number): number {
  const diff = (target - current) % (Math.PI * 2)
  return Math.atan2(Math.sin(diff), Math.cos(diff))
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt))
}

function statsForBody(bodyType: SoldierBodyType) {
  switch (bodyType) {
    case 'short':
      return { hp: 90, speedMult: 1.18 }
    case 'tall':
      return { hp: 132, speedMult: 1.05 }
    case 'heavy':
      return { hp: 165, speedMult: 0.92 }
    default:
      return { hp: 110, speedMult: 1.0 }
  }
}

export function createEnemySystem(
  getGroundHeight: (x: number, z: number) => number,
  audio: EnemyAudio,
  racistAudio?: RacistVoiceAudio,
  otherRayTarget?: CombatTargetSolver['raycastHit'],
) {
  const assets = createEnemyAssetFactory()
  const root = new Group()
  const effectsRoot = new Group()

  const soldiers: SoldierEntity[] = []
  let nextId = 1

  // Combat, runner reinforcement & GTA-style evasion cooldown state
  let inCombat = false
  let evading = false
  let evadeTime = 0
  let evadeRequired = 18
  let reinforcementsInboundTimer = 0
  let reinforcementWave = 0
  let globalEngagingCooldown = 0
  let globalIdleCooldown = 0
  let kills = 0
  let playerHp = PLAYER_MAX_HP
  let timeSincePlayerHit = 99
  let damageFlash = 0
  let banner: { text: string; tone: 'alert' | 'clear' | 'danger'; remaining: number } | null = null
  let hudDirty = true
  let lastHudPush = 0
  const dispatchedSquads = new Set<string>()

  // Pooled enemy musket tracers
  const tracers: EnemyTracer[] = Array.from({ length: 16 }, () => {
    const positions = new Float32Array(6)
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(positions, 3))
    const material = new LineBasicMaterial({
      color: '#ff9457',
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const line = new Line(geo, material)
    line.frustumCulled = false
    line.visible = false
    effectsRoot.add(line)
    return { line, positions, material, age: 0, life: 0.14 }
  })
  let tracerCursor = 0

  // Pooled Matrix / acrobat shock rings
  const rings: ShockRing[] = Array.from({ length: 16 }, () => {
    const { mesh, material } = assets.createShockRing()
    effectsRoot.add(mesh)
    return { mesh, material, age: 0, life: 0.42 }
  })
  let ringCursor = 0

  // Active enemy-thrown grenades & explosions
  const enemyGrenades: EnemyThrownGrenade[] = []
  const explosionSphereGeo = new SphereGeometry(1, 14, 10)
  const explosionRingGeo = new RingGeometry(0.76, 1, 32)
  const explosions: EnemyExplosion[] = []

  function setBanner(text: string, tone: 'alert' | 'clear' | 'danger', duration = 3.0) {
    banner = { text, tone, remaining: duration }
    hudDirty = true
  }

  function emitRing(x: number, y: number, z: number, vertical = false, yaw = 0) {
    const r = rings[ringCursor]
    ringCursor = (ringCursor + 1) % rings.length
    r.mesh.position.set(x, y, z)
    if (vertical) r.mesh.rotation.set(0, yaw, 0)
    else r.mesh.rotation.set(-Math.PI / 2, 0, 0)
    r.mesh.scale.setScalar(0.55)
    r.material.opacity = 0.85
    r.age = 0
    r.life = 0.38
    r.mesh.visible = true
  }

  function emitEnemyTracer(from: Vector3, to: Vector3) {
    const tr = tracers[tracerCursor]
    tracerCursor = (tracerCursor + 1) % tracers.length
    tr.positions[0] = from.x
    tr.positions[1] = from.y
    tr.positions[2] = from.z
    tr.positions[3] = to.x
    tr.positions[4] = to.y
    tr.positions[5] = to.z
    ;(tr.line.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true
    tr.material.opacity = 0.95
    tr.age = 0
    tr.life = 0.13
    tr.line.visible = true
  }

  function spawnSoldier(
    squadId: string,
    x: number,
    z: number,
    yaw: number,
    bodyType: SoldierBodyType,
    loadout: SoldierLoadout,
    engaged = false,
    isReinforcement = false,
  ): SoldierEntity {
    const rig = assets.createSoldierRig(bodyType, loadout)
    const y = getGroundHeight(x, z)
    rig.root.position.set(x, y, z)
    rig.root.rotation.y = yaw
    root.add(rig.root)

    const { hp, speedMult } = statsForBody(bodyType)
    const entity: SoldierEntity = {
      id: nextId++,
      squadId,
      bodyType,
      loadout,
      rig,
      x,
      y,
      z,
      yaw,
      vx: 0,
      vz: 0,
      hp,
      maxHp: hp,
      speedMult: loadout === 'katana' ? speedMult * 1.12 : speedMult,
      awareness: engaged ? 'engaged' : 'idle',
      engaged,
      reactionTimer: 0,
      reactionSilent: false,
      alertTimer: 0,
      spotProgress: 0,
      lastKnownX: x,
      lastKnownZ: z,
      scanPhase: Math.random() * Math.PI * 2,
      runnerState: 'none',
      runnerTimer: 0,
      bikeHitCooldown: 0,
      move: engaged ? 'strafe' : 'idle',
      moveTime: 0,
      moveDuration: 0.6,
      moveDir: Math.random() > 0.5 ? 1 : -1,
      strafeSign: Math.random() > 0.5 ? 1 : -1,
      strafeSwapTimer: 1.8 + Math.random() * 1.8,
      strafePauseTimer: 1.6 + Math.random() * 1.8,
      strafePaused: false,
      flankAngle: 0,
      flankTimer: 0,
      fireCooldown: 1.0 + Math.random() * 0.9,
      grenadeCooldown: 3.4 + Math.random() * 2.8,
      grenadeThrownInMove: false,
      dodgeCooldown: 2.8 + Math.random() * 2.2,
      lungeCooldown: 3.2 + Math.random() * 2.2,
      meleeHitApplied: false,
      muzzleFlashTimer: 0,
      damagedSoundCooldown: 0,
      engagingSoundCooldown: 3.5 + Math.random() * 5.0,
      lastEngagingClip: -1,
      idleSoundCooldown: 18.0 + Math.random() * 110.0,
      lastIdleClip: -1,
      koLastSecond: 0,
      deadTimer: 0,
      idlePhase: Math.random() * Math.PI * 2,
      homeX: x,
      homeZ: z,
      homeYaw: yaw,
      isReinforcement,
    }
    rig.updateLabel(1, engaged, false)
    soldiers.push(entity)
    return entity
  }

  // Spawn all initial 2–5 soldier squads
  for (const s of INITIAL_SPAWNS) {
    spawnSoldier(s.squadId, s.x, s.z, s.yaw, s.bodyType, s.loadout, false, false)
  }

  let roadSquadCounter = 0
  let roadSpawnTimer = 0
  const isRoadSoldier = (s: SoldierEntity) => s.squadId.startsWith(ROAD_SQUAD_PREFIX)

  function removeSoldier(index: number) {
    const s = soldiers[index]
    root.remove(s.rig.root)
    s.rig.disposeLabel()
    soldiers.splice(index, 1)
  }

  /** Drops roadside squads that nobody is fighting once the player is far from them, and adds new ones around the player. */
  function updateRoadSquads(
    dt: number, playerPos: { x: number; z: number }, forward: Vector3, riding: boolean, active: boolean,
  ) {
    const far = ROAD_DESPAWN_M * (riding ? 1.4 : 1)
    const squads = new Map<string, SoldierEntity[]>()
    for (const s of soldiers) {
      if (!isRoadSoldier(s)) continue
      const list = squads.get(s.squadId)
      if (list) list.push(s)
      else squads.set(s.squadId, [s])
    }
    for (const [squadId, members] of squads) {
      const calm = members.every((s) => s.move === 'dead' || (!s.engaged && s.awareness === 'idle'))
      if (!calm || members.some((s) => s.move !== 'dead' && Math.hypot(s.x - playerPos.x, s.z - playerPos.z) < far)) continue
      for (let i = soldiers.length - 1; i >= 0; i--) if (soldiers[i].squadId === squadId) removeSoldier(i)
    }

    roadSpawnTimer -= dt
    if (roadSpawnTimer > 0 || !active || inCombat) return
    roadSpawnTimer = ROAD_SPAWN_INTERVAL_S + Math.random() * 3
    const living = soldiers.filter((s) => isRoadSoldier(s) && s.move !== 'dead').length
    if (living >= MAX_ROAD_SOLDIERS || soldiers.length >= MAX_SOLDIERS - 6) return
    const reach = riding ? 1.5 : 1
    const site = pickRoadSite(
      playerPos.x, playerPos.z, ROAD_SPAWN_MIN_M * reach, ROAD_SPAWN_MAX_M * reach, forward.x, forward.z, 150 * reach,
    )
    if (!site) return
    const count = Math.min(2 + Math.floor(Math.random() * 3), MAX_ROAD_SOLDIERS - living)
    const squadId = `${ROAD_SQUAD_PREFIX}${roadSquadCounter++}`
    // Standing on the road or its verge, spread along it, all turned the same loose way.
    const yaw = Math.atan2(site.dirX, site.dirZ) + (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.8
    for (let i = 0; i < count; i++) {
      const along = (i - (count - 1) / 2) * 2.4 + (Math.random() - 0.5) * 1.2
      const side = (Math.random() - 0.5) * (site.roadWidth * 0.8 + 4)
      const x = site.x + site.dirX * along - site.dirZ * side
      const z = site.z + site.dirZ * along + site.dirX * side
      spawnSoldier(
        squadId, x, z, yaw + (Math.random() - 0.5) * 0.5,
        BODY_TYPES[Math.floor(Math.random() * BODY_TYPES.length)], LOADOUTS[Math.floor(Math.random() * LOADOUTS.length)], false, false,
      )
    }
  }

  function activeEngagedCount(): number {
    let count = 0
    for (const s of soldiers) {
      if (s.engaged && s.move !== 'dead') count++
    }
    return count
  }

  function startMove(s: SoldierEntity, move: AcrobatMove, duration: number, dir = 1) {
    s.move = move
    s.moveTime = 0
    s.moveDuration = duration
    s.moveDir = dir
    s.meleeHitApplied = false
    s.grenadeThrownInMove = false
    s.rig.bugle.visible = move === 'bugle'
    if (move !== 'katana_slash') s.rig.slashArc.visible = false
  }

  function triggerHeavyRoll(s: SoldierEntity, distToPlayer: number, dir?: 'forward' | 'backward' | 'left' | 'right') {
    const choice = dir ?? (
      distToPlayer < 5.5
        ? (Math.random() < 0.55 ? 'backward' : Math.random() < 0.5 ? 'left' : 'right')
        : distToPlayer > 14 && s.loadout === 'katana'
          ? 'forward'
          : (['forward', 'backward', 'left', 'right'] as const)[Math.floor(Math.random() * 4)]
    )
    const moveMap: Record<'forward' | 'backward' | 'left' | 'right', AcrobatMove> = {
      forward: 'roll_forward',
      backward: 'roll_backward',
      left: 'roll_left',
      right: 'roll_right',
    }
    startMove(s, moveMap[choice], 0.72, choice === 'left' ? 1 : -1)
    s.dodgeCooldown = 3.8 + Math.random() * 2.6
    emitRing(s.x, s.y + 0.14, s.z, false)
    audio.playAcrobatSwoosh(distToPlayer, soldierBodyPos(s))
    s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, 'ROLL')
  }

  function triggerCartwheel(s: SoldierEntity, distToPlayer: number, dir?: number) {
    if (s.bodyType === 'heavy') {
      triggerHeavyRoll(s, distToPlayer, dir === 1 ? 'left' : dir === -1 ? 'right' : undefined)
      return
    }
    const chosenDir = dir ?? (Math.random() > 0.5 ? 1 : -1)
    startMove(s, 'cartwheel', s.bodyType === 'short' ? 0.62 : 0.72, chosenDir)
    s.dodgeCooldown = 3.6 + Math.random() * 2.6
    emitRing(s.x, s.y + 0.14, s.z, false)
    audio.playAcrobatSwoosh(distToPlayer, soldierBodyPos(s))
    s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, 'CARTWHEEL')
  }

  function triggerMatrixLean(s: SoldierEntity, distToPlayer: number) {
    if (s.bodyType === 'heavy') {
      triggerHeavyRoll(s, distToPlayer, Math.random() < 0.5 ? 'left' : 'right')
      return
    }
    startMove(s, 'matrix_lean', 0.82, 1)
    s.dodgeCooldown = 4.0 + Math.random() * 2.6
    emitRing(s.x, s.y + 1.15 * s.rig.dims.heightScale, s.z, true, s.yaw)
    audio.playAcrobatSwoosh(distToPlayer, soldierBodyPos(s))
    s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, 'DODGE')
  }

  function triggerBackflip(s: SoldierEntity, distToPlayer: number) {
    if (s.bodyType === 'heavy') {
      triggerHeavyRoll(s, distToPlayer, 'backward')
      return
    }
    startMove(s, 'backflip', 0.74, 1)
    s.dodgeCooldown = 4.2 + Math.random() * 2.4
    emitRing(s.x, s.y + 0.14, s.z, false)
    audio.playAcrobatSwoosh(distToPlayer, soldierBodyPos(s))
    s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, 'BACKFLIP')
  }

  function triggerLunge(s: SoldierEntity, distToPlayer: number) {
    if (s.loadout === 'katana') {
      startMove(s, 'katana_slash', 0.74, Math.random() > 0.5 ? 1 : -1)
      s.lungeCooldown = 2.6 + Math.random() * 1.6
      emitRing(s.x, s.y + 0.35, s.z, true, s.yaw)
      audio.playAcrobatSwoosh(distToPlayer, soldierBodyPos(s))
      s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, 'SLASH')
      return
    }
    if (s.bodyType === 'heavy' && Math.random() < 0.5) {
      triggerHeavyRoll(s, distToPlayer, 'forward')
      return
    }
    startMove(s, 'lunge', 0.92, 1)
    s.lungeCooldown = 4.8 + Math.random() * 2.6
    emitRing(s.x, s.y + 0.25, s.z, true, s.yaw)
    audio.playAcrobatSwoosh(distToPlayer, soldierBodyPos(s))
    s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, 'LUNGE')
  }

  function triggerGrenadeThrow(s: SoldierEntity, distToPlayer: number) {
    startMove(s, 'throw_grenade', 0.62, 1)
    s.grenadeCooldown = 5.2 + Math.random() * 2.4
    audio.playAcrobatSwoosh(distToPlayer, soldierBodyPos(s))
    s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, 'GRENADE!')
  }

  function launchEnemyGrenade(s: SoldierEntity, playerPos: { x: number; y: number; z: number }) {
    const startX = s.x + Math.cos(s.yaw) * 0.28 + Math.sin(s.yaw) * 0.35
    const startY = s.y + s.rig.dims.headHeight * 0.88
    const startZ = s.z - Math.sin(s.yaw) * 0.28 + Math.cos(s.yaw) * 0.35

    const dx = playerPos.x - startX + (Math.random() - 0.5) * 1.8
    const dz = playerPos.z - startZ + (Math.random() - 0.5) * 1.8
    const dy = playerPos.y - startY
    const horizDist = Math.hypot(dx, dz)
    // Pick a crisp lob time proportional to distance so the arc feels natural and dodgeable
    const flightT = MathUtils.clamp(horizDist / 13.5, 0.72, 1.75)
    const vx = dx / flightT
    const vz = dz / flightT
    const vy = (dy + 0.5 * ENEMY_GRENADE_GRAVITY * flightT * flightT) / flightT

    const visual = assets.createEnemyGrenade(ENEMY_GRENADE_RADIUS)
    visual.mesh.position.set(startX, startY, startZ)
    const groundY = getGroundHeight(playerPos.x, playerPos.z)
    visual.warnRing.position.set(playerPos.x, groundY + 0.08, playerPos.z)
    effectsRoot.add(visual.mesh)
    effectsRoot.add(visual.warnRing)

    enemyGrenades.push({
      mesh: visual.mesh,
      ledMaterial: visual.ledMaterial,
      warnRing: visual.warnRing,
      warnRingMat: visual.warnRingMat,
      pos: new Vector3(startX, startY, startZ),
      vel: new Vector3(vx, Math.min(15.5, vy), vz),
      spin: new Vector3(7 + Math.random() * 4, 5 + Math.random() * 4, 6 + Math.random() * 4),
      fuse: ENEMY_GRENADE_FUSE,
      blastRadius: ENEMY_GRENADE_RADIUS,
    })
  }

  function spawnEnemyExplosion(point: Vector3, playerPos: { x: number; y: number; z: number }) {
    const radius = ENEMY_GRENADE_RADIUS
    const group = new Group()
    group.position.copy(point)

    const coreMat = new MeshBasicMaterial({
      color: '#ff7a38',
      transparent: true,
      opacity: 0.94,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const core = new Mesh(explosionSphereGeo, coreMat)
    core.scale.setScalar(0.45)
    group.add(core)

    const ringMat = new MeshBasicMaterial({
      color: '#ffd280',
      transparent: true,
      opacity: 0.9,
      side: DoubleSide,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    const ring = new Mesh(explosionRingGeo, ringMat)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.12
    ring.scale.setScalar(0.35)
    group.add(ring)

    effectsRoot.add(group)
    explosions.push({ group, core, coreMat, ring, ringMat, age: 0, life: 0.6, radius })

    const distToPlayer = Math.hypot(playerPos.x - point.x, playerPos.y - point.y, playerPos.z - point.z)
    audio.playExplosion(distToPlayer, point)
    if (distToPlayer <= radius) {
      const dmg = Math.round(34 * Math.max(0.3, 1 - distToPlayer / (radius + 0.6)))
      damagePlayer(dmg)
    }
  }

  function getPlayerVisibility(
    s: SoldierEntity,
    playerPos: { x: number; y: number; z: number },
    playerEyeY: number,
    playerStance: PlayerStance,
    world?: Rapier.World,
    playerCollider?: Rapier.Collider,
    RapierMod?: typeof Rapier,
  ): PlayerVisibility {
    const horizDist = Math.hypot(playerPos.x - s.x, playerPos.z - s.z)
    if (horizDist > 72) return 'hidden'

    const playerFeetY = playerPos.y - 0.82
    const elevated = Math.abs(playerFeetY - s.y) > 1.55

    if (!world || !playerCollider || !RapierMod) {
      if (elevated || playerStance !== 'stand') return 'partial'
      return 'obvious'
    }

    const soldierEyeY = s.y + s.rig.dims.headHeight * 0.86
    const dx = playerPos.x - s.x
    const dz = playerPos.z - s.z

    // Ray 1: soldier eye to player head/eye (tracks squatting/prone behind cars & walls)
    const eyeDy = playerEyeY - soldierEyeY
    const eyeDist = Math.hypot(dx, eyeDy, dz)
    let eyeLOS = true
    if (eyeDist > 0.6) {
      const eyeRay = new RapierMod.Ray(
        { x: s.x, y: soldierEyeY, z: s.z },
        { x: dx / eyeDist, y: eyeDy / eyeDist, z: dz / eyeDist },
      )
      eyeLOS = world.castRay(eyeRay, Math.max(0.05, eyeDist - 0.14), true, undefined, undefined, playerCollider) === null
    }

    // Ray 2: soldier eye to player lower body (blocked if player is peeking over a car/low wall)
    const torsoTargetY = playerFeetY + 0.58
    const torsoDy = torsoTargetY - soldierEyeY
    const torsoDist = Math.hypot(dx, torsoDy, dz)
    let torsoLOS = true
    if (torsoDist > 0.6) {
      const torsoRay = new RapierMod.Ray(
        { x: s.x, y: soldierEyeY, z: s.z },
        { x: dx / torsoDist, y: torsoDy / torsoDist, z: dz / torsoDist },
      )
      torsoLOS = world.castRay(torsoRay, Math.max(0.05, torsoDist - 0.16), true, undefined, undefined, playerCollider) === null
    }

    if (!eyeLOS && !torsoLOS) return 'hidden'
    if (eyeLOS && torsoLOS && !elevated && playerStance === 'stand') return 'obvious'
    return 'partial'
  }

  function hasClearLineOfSight(
    s: SoldierEntity,
    playerPos: { x: number; y: number; z: number },
    playerEyeY: number,
    world?: Rapier.World,
    playerCollider?: Rapier.Collider,
    RapierMod?: typeof Rapier,
  ): boolean {
    if (!world || !playerCollider || !RapierMod) return true
    const eyeY = s.y + s.rig.dims.headHeight * 0.86
    const dx = playerPos.x - s.x
    const dy = playerEyeY - eyeY
    const dz = playerPos.z - s.z
    const dist = Math.hypot(dx, dy, dz)
    if (dist <= 0.6) return true

    const eyeRay = new RapierMod.Ray(
      { x: s.x, y: eyeY, z: s.z },
      { x: dx / dist, y: dy / dist, z: dz / dist },
    )
    const eyeHit = world.castRay(eyeRay, Math.max(0.05, dist - 0.14), true, undefined, undefined, playerCollider)
    return eyeHit === null
  }

  function findOpenFlankAngle(
    s: SoldierEntity,
    desiredYaw: number,
    world?: Rapier.World,
    playerCollider?: Rapier.Collider,
    RapierMod?: typeof Rapier,
  ): number {
    if (!world || !playerCollider || !RapierMod) return s.strafeSign * 0.8
    const probeY = s.y + 0.9
    const probeDist = 4.6
    // Prefer continuing on current flank side so they commit cleanly around a corner
    const sign = s.strafeSign >= 0 ? 1 : -1
    const candidates = [
      sign * 0.72,
      -sign * 0.72,
      sign * 1.38,
      -sign * 1.38,
      sign * 2.05,
      -sign * 2.05,
    ]
    let bestAngle = sign * 1.25
    let bestClearance = -1
    for (const offset of candidates) {
      const ang = desiredYaw + offset
      const ray = new RapierMod.Ray(
        { x: s.x, y: probeY, z: s.z },
        { x: Math.sin(ang), y: 0, z: Math.cos(ang) },
      )
      const hit = world.castRay(ray, probeDist, true, undefined, undefined, playerCollider)
      const clearance = hit ? hit.timeOfImpact : probeDist
      if (clearance > bestClearance) {
        bestClearance = clearance
        bestAngle = offset
      }
      if (!hit) return offset
    }
    return bestAngle
  }

  function hasActiveRunner(): boolean {
    for (const s of soldiers) {
      if (s.move !== 'dead' && s.runnerState !== 'none') return true
    }
    return false
  }

  function maybeDispatchRunner(squadId: string, playerPos: { x: number; z: number }, preferNot?: SoldierEntity) {
    if (hasActiveRunner() || dispatchedSquads.has(squadId)) return
    const candidates = soldiers.filter(
      (s) => s.move !== 'dead' && s.move !== 'knocked_out' && s.runnerState === 'none'
        && (s.squadId === squadId || s.engaged)
        && (s.awareness === 'engaged' || (s.awareness === 'reacting' && !s.reactionSilent)),
    )
    // Need at least 2 alive racists in the fight so one runs for help while the rest engage
    if (candidates.length < 2) return

    let runner: SoldierEntity | null = null
    let bestScore = -Infinity
    for (const cand of candidates) {
      const dist = Math.hypot(cand.x - playerPos.x, cand.z - playerPos.z)
      const penalty = cand === preferNot ? -12 : 0
      const score = dist + penalty
      if (score > bestScore) {
        bestScore = score
        runner = cand
      }
    }
    if (!runner) return

    dispatchedSquads.add(squadId)
    runner.awareness = 'engaged'
    runner.engaged = true
    runner.runnerState = 'fleeing'
    runner.runnerTimer = 13 + Math.random() * 4.5
    startMove(runner, 'flee', 99, 1)
    runner.rig.updateLabel(runner.hp / runner.maxHp, true, true, 'GETTING HELP')
    hudDirty = true
  }

  function commitEngage(s: SoldierEntity, playerPos: { x: number; z: number }, preferNotRunner?: SoldierEntity) {
    if (s.move === 'dead' || s.engaged) return
    const wasInCombat = inCombat
    s.awareness = 'engaged'
    s.engaged = true
    s.reactionTimer = 0
    s.spotProgress = 0
    if (s.move !== 'knocked_out' && s.runnerState !== 'fleeing') {
      startMove(s, 'strafe', 1.0, 1)
    }
    // Calm starting cooldowns: they turn to focus on you and begin their battle routine (no instant jumps!)
    s.fireCooldown = 1.0 + Math.random() * 0.9
    s.dodgeCooldown = 2.8 + Math.random() * 2.2
    s.lungeCooldown = 3.2 + Math.random() * 2.2
    s.engagingSoundCooldown = 3.5 + Math.random() * 5.0
    s.rig.updateLabel(s.hp / s.maxHp, true, s.runnerState === 'fleeing', s.runnerState === 'fleeing' ? 'GETTING HELP' : '')

    if (!wasInCombat) {
      inCombat = true
      evading = false
      evadeTime = 0
      reinforcementWave = Math.max(1, reinforcementWave)
      hudDirty = true
    }

    // Dispatch one member of the squad to run away for reinforcements
    maybeDispatchRunner(s.squadId, playerPos, preferNotRunner)
  }

  function triggerReaction(
    target: SoldierEntity,
    playerPos: { x: number; z: number },
    silent: boolean,
    isDirectHit: boolean,
    targetSurvived: boolean,
  ) {
    const targetDist = Math.hypot(target.x - playerPos.x, target.z - playerPos.z)

    // Target itself enters 1s "!!" delay before engaging (if alive & not yet engaged)
    if (targetSurvived && target.move !== 'dead') {
      if (target.awareness === 'idle' || target.awareness === 'alerted') {
        target.awareness = 'reacting'
        target.reactionTimer = REACTION_DELAY_S
        target.reactionSilent = silent
        target.lastKnownX = playerPos.x
        target.lastKnownZ = playerPos.z
        if (target.move !== 'knocked_out') {
          startMove(target, 'react', REACTION_DELAY_S, 1)
        }
        target.rig.updateLabel(target.hp / target.maxHp, false, false, '', '!!')
        if (isDirectHit) {
          // First hit on a non-engaged racist triggers a random "engaged" sound
          racistAudio?.play('engaged', targetDist, { position: soldierVoicePos(target) })
        }
        hudDirty = true
      } else if (target.awareness === 'reacting' && !silent) {
        target.reactionSilent = false
        target.lastKnownX = playerPos.x
        target.lastKnownZ = playerPos.z
      }
    }

    // Nearby fellow racists react with 1s "!!" delay and play "alerted" sounds
    let alertedLinesPlayed = 0
    for (const s of soldiers) {
      if (s === target || s.move === 'dead') continue
      const sameSquad = s.squadId === target.squadId
      const distToTarget = Math.hypot(s.x - target.x, s.z - target.z)
      if (!sameSquad && distToTarget > 26) continue

      if (s.awareness === 'idle') {
        s.awareness = 'reacting'
        s.reactionTimer = REACTION_DELAY_S
        s.reactionSilent = silent
        s.lastKnownX = playerPos.x
        s.lastKnownZ = playerPos.z
        if (s.move !== 'knocked_out') {
          startMove(s, 'react', REACTION_DELAY_S, 1)
        }
        s.rig.updateLabel(s.hp / s.maxHp, false, false, '', '!!')
        if (targetSurvived && alertedLinesPlayed < 2) {
          const distToPlayer = Math.hypot(s.x - playerPos.x, s.z - playerPos.z)
          racistAudio?.play('alerted', distToPlayer, {
            delaySeconds: 0.14 + alertedLinesPlayed * 0.18 + Math.random() * 0.08,
            position: soldierVoicePos(s),
          })
          alertedLinesPlayed++
        }
        hudDirty = true
      } else if (s.awareness === 'alerted') {
        s.lastKnownX = playerPos.x
        s.lastKnownZ = playerPos.z
        s.alertTimer = ALERT_SEARCH_DURATION_S
        if (!silent) {
          s.awareness = 'reacting'
          s.reactionTimer = REACTION_DELAY_S
          s.reactionSilent = false
          if (s.move !== 'knocked_out') startMove(s, 'react', REACTION_DELAY_S, 1)
          s.rig.updateLabel(s.hp / s.maxHp, false, false, '', '!!')
        }
      }
    }
  }

  function disengagePursuit() {
    inCombat = false
    evading = false
    evadeTime = 0
    reinforcementsInboundTimer = 0
    reinforcementWave = 0
    dispatchedSquads.clear()

    for (let i = soldiers.length - 1; i >= 0; i--) {
      const s = soldiers[i]
      if (s.move === 'dead') continue
      if (s.isReinforcement) {
        root.remove(s.rig.root)
        s.rig.disposeLabel()
        soldiers.splice(i, 1)
        continue
      }
      if (s.engaged || s.awareness !== 'idle') {
        s.awareness = 'idle'
        s.engaged = false
        s.reactionTimer = 0
        s.alertTimer = 0
        s.spotProgress = 0
        s.runnerState = 'none'
        s.runnerTimer = 0
        s.move = 'idle'
        s.moveTime = 0
        s.hp = s.maxHp
        s.vx = 0
        s.vz = 0
        s.x = s.homeX
        s.z = s.homeZ
        s.y = getGroundHeight(s.homeX, s.homeZ)
        s.yaw = s.homeYaw
        s.rig.root.position.set(s.x, s.y, s.z)
        s.rig.root.rotation.y = s.yaw
        s.rig.pelvis.rotation.set(0, 0, 0)
        s.rig.bugle.visible = false
        s.rig.slashArc.visible = false
        s.rig.muzzleFlash.visible = false
        s.rig.updateLabel(1, false, false)
      }
    }

    setBanner('ESCAPED · PURSUIT LOST', 'clear', 3.4)
    hudDirty = true
  }

  function rollReinforcementCount(): number {
    // 2 to 4 additional racists: weighted toward 2, 3 less common, 4 even less common (but not rare)
    const r = Math.random()
    if (r < 0.55) return 2
    if (r < 0.83) return 3
    return 4
  }

  function spawnRunnerReinforcements(runner: SoldierEntity, playerPos: { x: number; z: number }) {
    const activeCount = activeEngagedCount()
    const desiredCount = rollReinforcementCount()
    const slotsAvailable = Math.max(0, Math.min(desiredCount, MAX_ENGAGED - activeCount))

    runner.runnerState = 'returning'
    runner.move = 'strafe'
    runner.moveTime = 0
    runner.rig.updateLabel(runner.hp / runner.maxHp, true, false)

    if (slotsAvailable <= 0) {
      runner.runnerState = 'none'
      return
    }

    reinforcementWave++
    reinforcementsInboundTimer = 6.5

    // Ensure the runner and backup group return from at least 34m away so they visibly charge back in
    const awayX = runner.x - playerPos.x
    const awayZ = runner.z - playerPos.z
    const runnerDist = Math.hypot(awayX, awayZ)
    const baseAngle = runnerDist > 0.5 ? Math.atan2(awayX, awayZ) : Math.random() * Math.PI * 2
    const originDist = Math.max(runnerDist, 34 + Math.random() * 8)
    const originX = playerPos.x + Math.sin(baseAngle) * originDist
    const originZ = playerPos.z + Math.cos(baseAngle) * originDist

    if (runnerDist < 30) {
      runner.x = originX
      runner.z = originZ
      runner.y = getGroundHeight(runner.x, runner.z)
      runner.rig.root.position.set(runner.x, runner.y, runner.z)
    }
    runner.yaw = Math.atan2(playerPos.x - runner.x, playerPos.z - runner.z)

    for (let i = 0; i < slotsAvailable; i++) {
      if (soldiers.length >= MAX_SOLDIERS) break
      const spreadAngle = baseAngle + (i - (slotsAvailable - 1) / 2) * 0.22 + (Math.random() - 0.5) * 0.1
      const distOffset = originDist + 2.5 + Math.random() * 4.5
      const sx = playerPos.x + Math.sin(spreadAngle) * distOffset
      const sz = playerPos.z + Math.cos(spreadAngle) * distOffset
      const yaw = Math.atan2(playerPos.x - sx, playerPos.z - sz)
      const bodyType = BODY_TYPES[Math.floor(Math.random() * BODY_TYPES.length)]
      const loadout = LOADOUTS[Math.floor(Math.random() * LOADOUTS.length)]
      spawnSoldier(runner.squadId, sx, sz, yaw, bodyType, loadout, true, true)
    }

    racistAudio?.play('alerted', originDist, { volumeScale: 1.0, position: soldierVoicePos(runner) })
    // Allow a future runner later if a new squad joins
    dispatchedSquads.delete(runner.squadId)
    hudDirty = true
  }

  function applyDamage(
    s: SoldierEntity,
    amount: number,
    hitDir: Vector3,
    playerPos: { x: number; z: number },
    options?: MeleeSweepOptions & { silent?: boolean },
  ): { killed: boolean; knockedOut: boolean } {
    if (s.move === 'dead') return { killed: false, knockedOut: false }
    const wasEngaged = s.engaged
    const wasReacting = s.awareness === 'reacting'
    const wasFleeingRunner = s.runnerState === 'fleeing'
    const silent = Boolean(options?.silent)

    s.hp = Math.max(0, s.hp - amount)
    const wasKnockedOut = s.move === 'knocked_out'
    const distToPlayer = Math.hypot(s.x - playerPos.x, s.z - playerPos.z)

    if (s.hp <= 0) {
      startMove(s, 'dead', 1.0, Math.random() > 0.5 ? 1 : -1)
      s.awareness = 'idle'
      s.engaged = false
      s.runnerState = 'none'
      s.vx = hitDir.x * 5.2
      s.vz = hitDir.z * 5.2
      s.deadTimer = 4.2
      s.rig.labelSprite.visible = false
      s.rig.muzzleFlash.visible = false
      s.rig.slashArc.visible = false
      s.rig.bugle.visible = false
      kills++
      hudDirty = true

      // Play random "defeated" audio on death
      racistAudio?.play('defeated', distToPlayer, { position: soldierVoicePos(s) })

      // Nearby alive fellow racists witness the death -> play "witnessed" audio & react!
      let witnessPlayed = false
      for (const other of soldiers) {
        if (other === s || other.move === 'dead' || other.move === 'knocked_out') continue
        const dToDead = Math.hypot(other.x - s.x, other.z - s.z)
        if (dToDead <= 32 || other.squadId === s.squadId) {
          if (!witnessPlayed) {
            const dToPlayer = Math.hypot(other.x - playerPos.x, other.z - playerPos.z)
            racistAudio?.play('witnessed', dToPlayer, {
              delaySeconds: 0.24 + Math.random() * 0.18,
              position: soldierVoicePos(other),
            })
            witnessPlayed = true
          }
        }
      }

      // Alert nearby squadmates to react (with 1s delay & respecting silent crossbow!)
      triggerReaction(s, playerPos, silent, true, false)

      if (wasFleeingRunner) {
        setBanner('RUNNER STOPPED · BACKUP PREVENTED', 'clear', 2.8)
      }

      if (activeEngagedCount() === 0 && inCombat) {
        inCombat = false
        evading = false
        evadeTime = 0
        reinforcementsInboundTimer = 0
        dispatchedSquads.clear()
        setBanner('AREA CLEARED', 'clear', 2.8)
      }
      return { killed: true, knockedOut: false }
    }

    // Target survived!
    if (!wasEngaged) {
      // First hit triggers 1s "!!" reaction delay + "engaged" sound (and "alerted" for nearby buddies)
      triggerReaction(s, playerPos, silent, true, true)
      if (wasReacting && s.damagedSoundCooldown <= 0) {
        racistAudio?.play('damaged', distToPlayer, { position: soldierVoicePos(s) })
        s.damagedSoundCooldown = 0.65
      }
    } else if (s.damagedSoundCooldown <= 0) {
      // Already engaged: play "damaged" sound
      racistAudio?.play('damaged', distToPlayer, { position: soldierVoicePos(s) })
      s.damagedSoundCooldown = 0.65
    }

    s.rig.updateLabel(
      s.hp / s.maxHp,
      s.engaged,
      s.runnerState === 'fleeing',
      wasKnockedOut
        ? `KO! ${Math.max(1, Math.ceil(s.moveDuration - s.moveTime))}s`
        : s.runnerState === 'fleeing'
          ? 'GETTING HELP'
          : undefined,
      s.awareness === 'reacting' ? '!!' : s.awareness === 'alerted' ? '?' : null,
      s.spotProgress,
    )

    if (options?.knockoutChance && options.knockoutChance > 0 && Math.random() < options.knockoutChance) {
      const koDuration = options.knockoutDuration ?? 3.0
      startMove(s, 'knocked_out', koDuration, Math.random() > 0.5 ? 1 : -1)
      s.koLastSecond = Math.ceil(koDuration)
      s.vx = hitDir.x * (4.2 + (options.knockback ?? 0))
      s.vz = hitDir.z * (4.2 + (options.knockback ?? 0))
      s.rig.muzzleFlash.visible = false
      s.rig.slashArc.visible = false
      s.rig.bugle.visible = false
      s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, `KO! ${s.koLastSecond}s`)
      emitRing(s.x, s.y + 0.85, s.z, false)
      hudDirty = true
      return { killed: false, knockedOut: true }
    }

    if (wasKnockedOut) {
      if (options?.knockback) {
        s.vx += hitDir.x * options.knockback * 0.45
        s.vz += hitDir.z * options.knockback * 0.45
      }
      hudDirty = true
      return { killed: false, knockedOut: false }
    }

    // Do NOT jump/cartwheel/dodge during the 1s reaction delay or while fleeing for help!
    if (!wasEngaged || s.runnerState === 'fleeing') {
      const push = 1.6 + (options?.knockback ?? 0)
      s.vx += hitDir.x * push
      s.vz += hitDir.z * push
      hudDirty = true
      return { killed: false, knockedOut: false }
    }

    const isDodging =
      s.move === 'cartwheel' ||
      s.move === 'backflip' ||
      s.move === 'matrix_lean' ||
      s.move === 'roll_forward' ||
      s.move === 'roll_backward' ||
      s.move === 'roll_left' ||
      s.move === 'roll_right'

    // Calmer reactions: ~35% chance to dodge on hit when off cooldown, otherwise brief stagger
    if (s.dodgeCooldown <= 0 && !isDodging && Math.random() < 0.35) {
      if (s.bodyType === 'heavy') {
        triggerHeavyRoll(s, distToPlayer)
      } else if (distToPlayer < 6.0) {
        triggerBackflip(s, distToPlayer)
      } else if (Math.random() < 0.6) {
        triggerCartwheel(s, distToPlayer)
      } else {
        triggerMatrixLean(s, distToPlayer)
      }
    } else if (s.move === 'strafe' || s.move === 'idle') {
      startMove(s, 'stagger', 0.24, Math.random() > 0.5 ? 1 : -1)
      const push = 2.4 + (options?.knockback ?? 0)
      s.vx += hitDir.x * push
      s.vz += hitDir.z * push
    }
    hudDirty = true
    return { killed: false, knockedOut: false }
  }

  function getSoldierHitVolumes(s: SoldierEntity) {
    const dims = s.rig.dims
    let headHeight = dims.headHeight
    let bodyCenterY = dims.hipHeight + 0.06 * dims.heightScale
    let bodyRadius = dims.bodyRadius

    if (s.move === 'matrix_lean') {
      const p = Math.sin((s.moveTime / s.moveDuration) * Math.PI)
      headHeight = MathUtils.lerp(dims.headHeight, dims.hipHeight * 1.05, p)
      bodyCenterY = MathUtils.lerp(bodyCenterY, dims.hipHeight * 0.72, p)
    } else if (s.move === 'cartwheel' || s.move === 'backflip') {
      const arc = Math.sin((s.moveTime / s.moveDuration) * Math.PI)
      headHeight = dims.headHeight * 0.85 + arc * 0.55
      bodyCenterY = dims.hipHeight * 1.08 + arc * 0.55
      bodyRadius *= 0.88
    } else if (
      s.move === 'roll_forward' ||
      s.move === 'roll_backward' ||
      s.move === 'roll_left' ||
      s.move === 'roll_right'
    ) {
      // Heavy roll tucks low along the ground!
      headHeight = 0.78
      bodyCenterY = 0.56
      bodyRadius *= 0.96
    } else if (s.move === 'knocked_out') {
      headHeight = 0.36
      bodyCenterY = 0.34
      bodyRadius *= 1.15
    } else if (s.move === 'lunge' || s.move === 'katana_slash') {
      const t = s.moveTime / s.moveDuration
      const arc = t > 0.2 && t < 0.78 ? Math.sin(((t - 0.2) / 0.58) * Math.PI) : 0
      headHeight = dims.headHeight * 0.88 + arc * 0.65
      bodyCenterY = dims.hipHeight + arc * 0.65
    }

    return {
      headCenter: tmpA.set(s.x, s.y + headHeight, s.z),
      headRadius: 0.24 * Math.max(0.85, Math.min(1.18, dims.heightScale)),
      bodyCenter: tmpB.set(s.x, s.y + bodyCenterY, s.z),
      bodyHalfHeight: 0.54 * dims.heightScale,
      bodyRadius,
    }
  }

  function intersectRaySphere(origin: Vector3, dir: Vector3, center: Vector3, radius: number, maxDist: number): number | null {
    const ox = origin.x - center.x
    const oy = origin.y - center.y
    const oz = origin.z - center.z
    const b = ox * dir.x + oy * dir.y + oz * dir.z
    const c = ox * ox + oy * oy + oz * oz - radius * radius
    const disc = b * b - c
    if (disc < 0) return null
    const t = -b - Math.sqrt(disc)
    if (t >= 0 && t <= maxDist) return t
    return null
  }

  function intersectRayVerticalCylinder(
    origin: Vector3,
    dir: Vector3,
    center: Vector3,
    radius: number,
    halfHeight: number,
    maxDist: number,
  ): number | null {
    const dx = dir.x
    const dz = dir.z
    const ox = origin.x - center.x
    const oz = origin.z - center.z
    const a = dx * dx + dz * dz
    if (a < 1e-6) return null
    const b = 2 * (ox * dx + oz * dz)
    const c = ox * ox + oz * oz - radius * radius
    const disc = b * b - 4 * a * c
    if (disc < 0) return null
    const t = (-b - Math.sqrt(disc)) / (2 * a)
    if (t < 0 || t > maxDist) return null
    const hitY = origin.y + dir.y * t
    if (Math.abs(hitY - center.y) <= halfHeight) return t
    return null
  }

  let lastPlayerPos = { x: 0, y: 0, z: 0 }

  const targetSolver: CombatTargetSolver = {
    restorePlayerHealth(amount: number) {
      if (Math.round(playerHp) >= PLAYER_MAX_HP) return 0
      const restored = Math.min(amount, PLAYER_MAX_HP - playerHp)
      if (restored <= 0) return 0
      playerHp += restored
      hudDirty = true
      return restored
    },
    raycastHit(origin: Vector3, dir: Vector3, maxDist: number, damage: number, weaponId: WeaponId): EnemyRayHit | null {
      let bestSoldier: SoldierEntity | null = null
      let bestDist = maxDist
      let bestCrit = false

      for (const s of soldiers) {
        if (s.move === 'dead') continue
        const vol = getSoldierHitVolumes(s)
        const headT = intersectRaySphere(origin, dir, vol.headCenter, vol.headRadius, bestDist)
        const bodyTopLimit = Math.min(vol.bodyHalfHeight, Math.max(0.2, vol.headCenter.y - vol.headRadius * 0.7 - vol.bodyCenter.y))
        const bodyT = intersectRayVerticalCylinder(origin, dir, vol.bodyCenter, vol.bodyRadius, bodyTopLimit, bestDist)

        if (headT !== null && (bodyT === null || headT <= bodyT + 0.16) && headT < bestDist) {
          bestDist = headT
          bestSoldier = s
          bestCrit = true
        } else if (bodyT !== null && bodyT < bestDist) {
          bestDist = bodyT
          bestSoldier = s
          bestCrit = false
        }
      }

      const otherHit = otherRayTarget?.(origin, dir, bestDist, damage, weaponId)
      if (otherHit) return otherHit
      if (!bestSoldier) return null

      const spec = WEAPON_SPECS[weaponId]
      const point = origin.clone().addScaledVector(dir, bestDist)
      const normal = dir.clone().negate()
      let finalDamage = bestCrit ? damage * 2 : damage
      // Headshot to a non-engaged racist with any gun is an instant kill!
      if (bestCrit && !bestSoldier.engaged && spec.kind === 'gun') {
        finalDamage = Math.max(finalDamage, bestSoldier.hp + 10)
      }
      const { killed } = applyDamage(bestSoldier, finalDamage, dir, lastPlayerPos, { silent: Boolean(spec.silent) })

      return { point, normal, distance: bestDist, crit: bestCrit, killed }
    },

    aimAssist(origin: Vector3, dir: Vector3, maxDist: number, cone: number) {
      let best: { point: Vector3; angle: number; limit: number } | null = null
      let bestRatio = 1
      for (const s of soldiers) {
        if (s.move === 'dead' || s.move === 'knocked_out') continue
        const vol = getSoldierHitVolumes(s)
        const toX = vol.bodyCenter.x - origin.x, toY = vol.bodyCenter.y + 0.12 - origin.y, toZ = vol.bodyCenter.z - origin.z
        const dist = Math.hypot(toX, toY, toZ)
        if (dist < 2 || dist > maxDist) continue
        const along = (toX * dir.x + toY * dir.y + toZ * dir.z) / dist
        if (along <= 0.9) continue
        const angle = Math.acos(Math.min(1, along))
        // The cone is the weapon's own, widened by the body's size at that distance, so a near target is as easy as a far one.
        const limit = cone + Math.atan2(vol.bodyRadius * 0.6, dist)
        const ratio = angle / limit
        if (ratio < bestRatio) {
          bestRatio = ratio
          best = { point: new Vector3(vol.bodyCenter.x, vol.bodyCenter.y + 0.12, vol.bodyCenter.z), angle, limit }
        }
      }
      return best
    },

    notifyNearMiss(origin: Vector3, dir: Vector3, maxDist: number) {
      for (const s of soldiers) {
        if (s.move === 'dead') continue
        const toX = s.x - origin.x
        const toY = s.y + s.rig.dims.hipHeight * 1.15 - origin.y
        const toZ = s.z - origin.z
        const proj = toX * dir.x + toY * dir.y + toZ * dir.z
        if (proj < 1.5 || proj > maxDist) continue
        const cx = origin.x + dir.x * proj - s.x
        const cy = origin.y + dir.y * proj - (s.y + s.rig.dims.hipHeight * 1.15)
        const cz = origin.z + dir.z * proj - s.z
        const missDist = Math.hypot(cx, cy, cz)
        if (missDist <= 2.35) {
          if (!s.engaged) {
            triggerReaction(s, lastPlayerPos, false, false, true)
          } else if (s.dodgeCooldown <= 0 && s.move === 'strafe' && s.runnerState === 'none' && Math.random() < 0.22) {
            const dist = Math.hypot(s.x - lastPlayerPos.x, s.z - lastPlayerPos.z)
            if (s.bodyType === 'heavy') triggerHeavyRoll(s, dist)
            else if (Math.random() < 0.45) triggerMatrixLean(s, dist)
            else triggerCartwheel(s, dist)
          }
        }
      }
    },

    meleeSweep(origin: Vector3, dir: Vector3, range: number, damage: number, options?: MeleeSweepOptions): EnemyRayHit | null {
      let bestSoldier: SoldierEntity | null = null
      let bestDist = range

      for (const s of soldiers) {
        if (s.move === 'dead') continue
        const targetY = s.move === 'knocked_out' ? s.y + 0.45 : s.y + s.rig.dims.hipHeight
        const dx = s.x - origin.x
        const dy = targetY - origin.y
        const dz = s.z - origin.z
        const dist = Math.hypot(dx, dy, dz)
        if (dist > bestDist) continue
        const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / Math.max(0.001, dist)
        if (dot >= 0.45) {
          bestDist = dist
          bestSoldier = s
        }
      }

      if (!bestSoldier) return null
      const hitY = bestSoldier.move === 'knocked_out'
        ? bestSoldier.y + 0.45
        : bestSoldier.y + bestSoldier.rig.dims.hipHeight * 1.15
      const point = new Vector3(bestSoldier.x, hitY, bestSoldier.z)
      const normal = dir.clone().negate()
      const { killed, knockedOut } = applyDamage(bestSoldier, damage, dir, lastPlayerPos, options)
      return { point, normal, distance: bestDist, crit: killed || knockedOut, killed, knockedOut }
    },

    explosionHit(center: Vector3, radius: number, maxDamage: number) {
      let hitAny = false
      let killsCount = 0
      for (const s of soldiers) {
        if (s.move === 'dead') continue
        const dx = s.x - center.x
        const dy = s.y + s.rig.dims.hipHeight - center.y
        const dz = s.z - center.z
        const dist = Math.hypot(dx, dy, dz)
        if (dist <= radius + 0.5) {
          hitAny = true
          const falloff = Math.max(0.25, 1 - dist / (radius + 0.8))
          const dir = tmpC.set(dx, 0.35, dz).normalize()
          const { killed } = applyDamage(s, maxDamage * falloff, dir, lastPlayerPos)
          if (killed) killsCount++
        } else if (dist <= radius * 2.2) {
          if (!s.engaged) {
            triggerReaction(s, lastPlayerPos, false, false, true)
          } else if (s.dodgeCooldown <= 0 && Math.random() < 0.35) {
            triggerCartwheel(s, Math.hypot(s.x - lastPlayerPos.x, s.z - lastPlayerPos.z))
          }
        }
      }
      return { hitAny, kills: killsCount }
    },
  }

  function applyPose(s: SoldierEntity, dt: number, elapsed: number) {
    const r = s.rig
    const baseHipY = r.dims.hipHeight
    const hs = r.dims.heightScale

    let pelY = baseHipY
    let pelZ = 0
    let pelRotX = 0
    let pelRotY = 0
    let pelRotZ = 0

    let torsoX = 0
    let torsoY = 0
    let torsoZ = 0
    let headX = 0
    let headY = 0

    let lShX = 0
    let lShZ = 0.08
    let lElbX = -0.25
    let rShX = -0.35
    let rShZ = -0.08
    let rElbX = -0.65

    let lHipX = 0
    let lHipZ = 0.03
    let lKneeX = 0.05
    let rHipX = 0
    let rHipZ = -0.03
    let rKneeX = 0.05

    let blend = 16
    let snapRotX = false
    let snapRotZ = false

    if (s.move === 'idle') {
      const breath = Math.sin(elapsed * 2.0 + s.idlePhase)
      pelY = baseHipY + breath * 0.012
      torsoX = 0.03 + breath * 0.02
      headY = Math.sin(elapsed * 0.7 + s.idlePhase) * 0.35
      if (s.loadout === 'katana') {
        rShX = -0.32
        rShZ = -0.18
        rElbX = -0.58
        lShX = -0.18
        lShZ = 0.14
        lElbX = -0.35
      } else {
        rShX = -0.45
        rShZ = -0.1
        rElbX = -0.95
        lShX = -0.22
        lShZ = 0.14
        lElbX = -0.45
      }
      blend = 8
    } else if (s.move === 'react') {
      // Startled 1s "!!" reaction: brief brace & turn toward threat without jumping
      const t = Math.min(1, s.moveTime / Math.max(0.1, s.moveDuration))
      const flinch = Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.22
      pelY = baseHipY - 0.04 * flinch
      torsoX = -0.12 * flinch + 0.08 * t
      headX = -0.06
      rShX = -0.95
      rShZ = -0.12
      rElbX = -0.55
      lShX = -0.78
      lShZ = 0.18
      lElbX = -0.62
      blend = 14
    } else if (s.move === 'alert_scan') {
      // Cautious searching stance while looking around for a hidden crossbow shooter
      const scan = Math.sin(elapsed * 1.9 + s.scanPhase)
      const speed = Math.hypot(s.vx, s.vz)
      const stride = Math.min(1, speed / 3.2)
      const cycle = elapsed * 7.2 + s.idlePhase
      pelY = baseHipY - 0.04 + Math.abs(Math.sin(cycle)) * 0.03 * stride * hs
      torsoX = 0.1
      torsoY = scan * 0.24
      headY = scan * 0.58
      lHipX = Math.sin(cycle) * 0.42 * stride
      lKneeX = Math.max(0.12, -Math.cos(cycle) * 0.55 * stride + 0.16)
      rHipX = -Math.sin(cycle) * 0.42 * stride
      rKneeX = Math.max(0.12, Math.cos(cycle) * 0.55 * stride + 0.16)
      rShX = -1.1
      rShZ = -0.08
      rElbX = -0.4
      lShX = -0.95
      lShZ = -0.15
      lElbX = -0.6
      blend = 10
    } else if (s.move === 'flee') {
      // Full sprint away to summon reinforcements!
      const runFreq = s.bodyType === 'short' ? 13.5 : s.bodyType === 'heavy' ? 10.5 : 12.0
      const cycle = elapsed * runFreq + s.idlePhase
      pelY = baseHipY - 0.04 + Math.abs(Math.sin(cycle)) * 0.075 * hs
      torsoX = 0.28
      torsoY = Math.sin(cycle) * 0.18
      lHipX = Math.sin(cycle) * 0.92
      lKneeX = Math.max(0.1, -Math.cos(cycle) * 1.15 + 0.22)
      rHipX = -Math.sin(cycle) * 0.92
      rKneeX = Math.max(0.1, Math.cos(cycle) * 1.15 + 0.22)
      lShX = -Math.sin(cycle) * 0.95 - 0.35
      lElbX = -1.1
      rShX = Math.sin(cycle) * 0.75 - 0.45
      rElbX = -0.85
      blend = 18
    } else if (s.move === 'strafe') {
      const speed = Math.hypot(s.vx, s.vz)
      const runFreq = s.bodyType === 'short' ? 12.2 : s.bodyType === 'heavy' ? 9.2 : 10.5
      const cycle = elapsed * runFreq + s.idlePhase
      const stride = Math.min(1, speed / 4.6)
      pelY = baseHipY - 0.03 + Math.abs(Math.sin(cycle)) * 0.06 * stride * hs
      torsoX = (s.loadout === 'katana' ? 0.24 : 0.14) * stride
      torsoY = Math.sin(cycle) * 0.14 * stride
      torsoZ = -s.strafeSign * 0.08 * stride

      lHipX = Math.sin(cycle) * 0.78 * stride
      lKneeX = Math.max(0.08, -Math.cos(cycle) * 0.95 * stride + 0.18)
      rHipX = -Math.sin(cycle) * 0.78 * stride
      rKneeX = Math.max(0.08, Math.cos(cycle) * 0.95 * stride + 0.18)

      if (s.loadout === 'katana') {
        // Aggressive katana sprint stance (sword swept ready at side)
        rShX = -0.55
        rShZ = -0.42
        rElbX = -0.55
        lShX = -0.75 + Math.sin(cycle) * 0.35 * stride
        lShZ = 0.25
        lElbX = -0.65
      } else if (s.loadout === 'grenadier') {
        rShX = -1.25
        rShZ = -0.06
        rElbX = -0.26
        lShX = -0.65
        lShZ = 0.35
        lElbX = -0.75
      } else {
        rShX = -1.32
        rShZ = -0.06
        rElbX = -0.28
        lShX = -1.18
        lShZ = -0.24
        lElbX = -0.58
      }
      blend = 14
    } else if (s.move === 'cartwheel') {
      // ONE-HANDED MATRIX / ACROBAT CARTWHEEL
      const t = Math.min(1, s.moveTime / s.moveDuration)
      const spinT = t < 0.12
        ? (t / 0.12) * 0.08
        : t > 0.88
          ? 0.92 + ((t - 0.88) / 0.12) * 0.08
          : 0.08 + ((t - 0.12) / 0.76) * 0.84
      const apex = Math.sin(t * Math.PI)
      const inverted = MathUtils.smoothstep(apex, 0.35, 0.92)

      pelRotZ = -s.moveDir * spinT * Math.PI * 2
      snapRotZ = true
      pelY = baseHipY * 0.94 + apex * 0.44 * hs
      pelRotX = 0.08 * apex

      lHipZ = 0.1 + inverted * 1.05
      rHipZ = -0.1 - inverted * 1.05
      lHipX = inverted * 0.28 * s.moveDir
      rHipX = -inverted * 0.28 * s.moveDir
      const landFlex = t > 0.82 ? Math.sin(((t - 0.82) / 0.18) * Math.PI) : 0
      lKneeX = 0.12 + landFlex * 0.9
      rKneeX = 0.12 + landFlex * 0.9

      if (s.moveDir > 0) {
        lShZ = MathUtils.lerp(0.25, 2.95, Math.min(1, apex * 1.45))
        lShX = 0
        lElbX = -0.05
        rShZ = -1.25 * apex - 0.3
        rShX = -0.65 * apex
        rElbX = -0.42
      } else {
        rShZ = MathUtils.lerp(-0.25, -2.95, Math.min(1, apex * 1.45))
        rShX = 0
        rElbX = -0.05
        lShZ = 1.35 * apex + 0.3
        lShX = -0.55 * apex
        lElbX = -0.35
      }
      headX = -0.25 * inverted
      blend = 36
    } else if (s.move === 'roll_forward' || s.move === 'roll_backward') {
      // HEAVY SOLDIER FORWARD / BACKWARD TACTICAL TUCK ROLL!
      const t = Math.min(1, s.moveTime / s.moveDuration)
      const forwardSign = s.move === 'roll_forward' ? 1 : -1
      const tuck = Math.sin(t * Math.PI)
      pelRotX = forwardSign * t * Math.PI * 2
      snapRotX = true
      pelY = MathUtils.lerp(baseHipY, 0.56 * hs, Math.min(1, tuck * 1.6)) + Math.sin(t * Math.PI) * 0.14
      torsoX = 0.58 * tuck
      headX = 0.55 * tuck
      // Tight athletic cannonball knees & arms tucked to belly
      lHipX = -1.48 * tuck
      rHipX = -1.48 * tuck
      lKneeX = 2.05 * tuck
      rKneeX = 2.05 * tuck
      lShX = -1.15 * tuck
      lShZ = -0.22 * tuck
      lElbX = -1.45 * tuck
      rShX = -1.15 * tuck
      rShZ = 0.22 * tuck
      rElbX = -1.45 * tuck
      blend = 34
    } else if (s.move === 'roll_left' || s.move === 'roll_right') {
      // HEAVY SOLDIER LEFT / RIGHT SIDEWAYS BARREL ROLL!
      const t = Math.min(1, s.moveTime / s.moveDuration)
      const rollSign = s.move === 'roll_left' ? -1 : 1
      const tuck = Math.sin(t * Math.PI)
      pelRotZ = rollSign * t * Math.PI * 2
      snapRotZ = true
      pelY = MathUtils.lerp(baseHipY, 0.54 * hs, Math.min(1, tuck * 1.6)) + Math.sin(t * Math.PI) * 0.14
      torsoX = 0.35 * tuck
      // Tucked limbs for crisp barrel roll along the pavement
      lHipX = -0.95 * tuck
      rHipX = -0.95 * tuck
      lKneeX = 1.45 * tuck
      rKneeX = 1.45 * tuck
      lShX = -0.85 * tuck
      lShZ = -0.35 * tuck
      lElbX = -1.35 * tuck
      rShX = -0.85 * tuck
      rShZ = 0.35 * tuck
      rElbX = -1.35 * tuck
      blend = 34
    } else if (s.move === 'matrix_lean') {
      // NEO FROM THE MATRIX BULLET-TIME BACKBEND
      const t = Math.min(1, s.moveTime / s.moveDuration)
      const lean = t < 0.2
        ? MathUtils.smoothstep(t, 0, 0.2)
        : t < 0.74
          ? 1
          : 1 - MathUtils.smoothstep(t, 0.74, 1)

      pelY = MathUtils.lerp(baseHipY, baseHipY * 0.68, lean)
      pelZ = -0.14 * lean
      lHipX = -1.02 * lean
      rHipX = -1.02 * lean
      lKneeX = 1.48 * lean
      rKneeX = 1.48 * lean
      lHipZ = 0.18 * lean
      rHipZ = -0.18 * lean
      torsoX = -1.28 * lean
      torsoZ = Math.sin(t * 16) * 0.08 * lean
      headX = 0.85 * lean
      lShZ = 1.32 * lean + Math.sin(t * 18) * 0.28 * lean
      lShX = -0.35 * lean + Math.cos(t * 14) * 0.25 * lean
      lElbX = -0.45 * lean
      rShZ = -1.18 * lean - Math.cos(t * 18) * 0.28 * lean
      rShX = -0.55 * lean
      rElbX = -0.38 * lean
      blend = 28
    } else if (s.move === 'katana_slash') {
      // HIGH-SPEED LEAPING KATANA SLASH!
      const t = Math.min(1, s.moveTime / s.moveDuration)
      if (t < 0.22) {
        const c = t / 0.22
        pelY = MathUtils.lerp(baseHipY, baseHipY * 0.72, c)
        torsoX = 0.38 * c
        torsoY = -s.moveDir * 0.75 * c
        rShX = -1.35 * c
        rShZ = -0.95 * c
        rElbX = -0.45 * c
      } else if (t < 0.74) {
        const st = (t - 0.22) / 0.52
        const arc = Math.sin(st * Math.PI)
        pelY = baseHipY + arc * 0.72 * hs
        torsoX = 0.32
        torsoY = MathUtils.lerp(-s.moveDir * 0.8, s.moveDir * 0.95, st)
        // Wide horizontal/diagonal sword sweep!
        rShX = -1.55
        rShZ = MathUtils.lerp(-1.1, 0.65, st)
        rElbX = -0.1
        lShX = 0.45
        lShZ = 0.75
        lHipX = -0.95
        lKneeX = 1.05
        rHipX = 0.75
        rKneeX = 0.22
        r.slashArc.visible = st > 0.15 && st < 0.85
        if (r.slashArc.visible) {
          const ap = (st - 0.15) / 0.7
          r.slashArc.position.set(0, 0.26 * hs, 0.45)
          r.slashArc.rotation.set(Math.PI / 2 + 0.28 * s.moveDir, 0, -Math.PI * 0.42 + ap * 0.7 * s.moveDir)
          r.slashArcMat.opacity = Math.sin(ap * Math.PI) * 0.78
        }
      } else {
        r.slashArc.visible = false
        const rt = (t - 0.74) / 0.26
        pelY = MathUtils.lerp(baseHipY * 0.76, baseHipY, rt)
      }
      blend = 32
    } else if (s.move === 'throw_grenade') {
      // OVERHAND GRENADE LOB WIND-UP & RELEASE!
      const t = Math.min(1, s.moveTime / s.moveDuration)
      if (t < 0.45) {
        const w = t / 0.45
        torsoY = 0.55 * w
        torsoX = -0.22 * w
        lShX = -2.45 * w // Cock grenade arm high behind head
        lShZ = 0.45 * w
        lElbX = -0.85 * w
        rShX = -0.85
      } else {
        const ft = (t - 0.45) / 0.55
        torsoY = MathUtils.lerp(0.55, -0.45, ft)
        torsoX = MathUtils.lerp(-0.22, 0.28, ft)
        lShX = MathUtils.lerp(-2.45, -0.55, ft) // Whip arm forward!
        lShZ = 0.15
        lElbX = -0.12
        rShX = -0.85
      }
      blend = 26
    } else if (s.move === 'lunge') {
      // EXPLOSIVE AERIAL BAYONET LUNGE
      const t = Math.min(1, s.moveTime / s.moveDuration)
      if (t < 0.24) {
        const c = t / 0.24
        pelY = MathUtils.lerp(baseHipY, baseHipY * 0.7, c)
        torsoX = 0.48 * c
        lHipX = -0.9 * c
        rHipX = -0.55 * c
        lKneeX = 1.25 * c
        rKneeX = 1.05 * c
        rShX = 0.35 * c
        rElbX = -1.25 * c
        lShX = -1.1 * c
      } else if (t < 0.76) {
        const lt = (t - 0.24) / 0.52
        const arc = Math.sin(lt * Math.PI)
        pelY = baseHipY + arc * 1.05 * hs
        pelRotX = 0.52 * arc
        torsoX = 0.38
        lHipX = -1.15
        lKneeX = 1.28
        rHipX = 0.88
        rKneeX = 0.22
        rShX = -1.72
        rShZ = 0.04
        rElbX = -0.06
        lShX = 0.65
        lShZ = 0.55
        lElbX = -0.35
      } else {
        const rt = (t - 0.76) / 0.24
        const crouch = 1 - rt
        pelY = MathUtils.lerp(baseHipY, baseHipY * 0.76, crouch)
        torsoX = 0.32 * crouch
        lHipX = -0.7 * crouch
        rHipX = -0.5 * crouch
        lKneeX = 1.05 * crouch
        rKneeX = 0.85 * crouch
        rShX = -1.1
        rElbX = -0.45
      }
      blend = 30
    } else if (s.move === 'backflip') {
      // ONE-HANDED BACKFLIP / HANDSPRING EVADE
      const t = Math.min(1, s.moveTime / s.moveDuration)
      const apex = Math.sin(t * Math.PI)
      pelRotX = -t * Math.PI * 2
      snapRotX = true
      pelY = baseHipY * 0.96 + apex * 1.25 * hs
      const tuck = MathUtils.smoothstep(apex, 0.25, 0.95)
      lHipX = -1.25 * tuck
      rHipX = -1.05 * tuck
      lKneeX = 1.75 * tuck
      rKneeX = 1.65 * tuck
      lShX = -2.6 * apex
      lShZ = 0.45 * apex
      lElbX = -0.15
      rShX = -1.2 * apex
      rShZ = -0.75 * apex
      rElbX = -0.55
      blend = 34
    } else if (s.move === 'bugle') {
      const t = Math.min(1, s.moveTime / s.moveDuration)
      pelY = baseHipY
      torsoX = -0.18
      headX = -0.22
      lShX = -1.48
      lShZ = -0.32
      lElbX = -1.45
      rShX = -2.35 + Math.sin(t * 10) * 0.12
      rShZ = -0.25
      rElbX = -0.22
      blend = 16
    } else if (s.move === 'stagger') {
      const p = Math.sin((s.moveTime / s.moveDuration) * Math.PI)
      torsoX = -0.45 * p
      torsoZ = s.moveDir * 0.28 * p
      headX = -0.3 * p
      lShZ = 0.65 * p
      rShZ = -0.55 * p
      blend = 26
    } else if (s.move === 'knocked_out') {
      const downIn = Math.min(1, s.moveTime / 0.32)
      const remaining = Math.max(0, s.moveDuration - s.moveTime)
      const standOut = remaining < 0.38 ? remaining / 0.38 : 1
      const down = Math.min(1 - Math.pow(1 - downIn, 3), standOut)
      pelY = MathUtils.lerp(baseHipY, 0.24, down)
      pelRotX = -1.48 * down
      pelRotY = s.moveDir * 0.48 * down
      headY = Math.sin(elapsed * 8.5 + s.idlePhase) * 0.35 * down
      lShZ = (0.95 + Math.sin(elapsed * 5.2) * 0.08) * down
      rShZ = (-0.88 - Math.cos(elapsed * 5.2) * 0.08) * down
      lHipZ = 0.22 * down
      rHipZ = -0.22 * down
      lKneeX = 0.32 * down
      rKneeX = 0.24 * down
      blend = 18
    } else if (s.move === 'dead') {
      const t = Math.min(1, s.moveTime / 0.55)
      const ease = 1 - Math.pow(1 - t, 3)
      pelY = MathUtils.lerp(baseHipY, 0.22, ease)
      pelRotX = -1.52 * ease
      pelRotY = s.moveDir * 0.65 * ease
      lShZ = 0.95 * ease
      rShZ = -0.85 * ease
      lHipZ = 0.24 * ease
      rHipZ = -0.22 * ease
      lKneeX = 0.35 * ease
      rKneeX = 0.25 * ease
      blend = 22
    }

    r.pelvis.position.y = damp(r.pelvis.position.y, pelY, blend, dt)
    r.pelvis.position.z = damp(r.pelvis.position.z, pelZ, blend, dt)
    r.pelvis.rotation.x = snapRotX ? pelRotX : damp(r.pelvis.rotation.x, pelRotX, blend, dt)
    r.pelvis.rotation.z = snapRotZ ? pelRotZ : damp(r.pelvis.rotation.z, pelRotZ, blend, dt)
    r.pelvis.rotation.y = damp(r.pelvis.rotation.y, pelRotY, blend, dt)

    r.torso.rotation.x = damp(r.torso.rotation.x, torsoX, blend, dt)
    r.torso.rotation.y = damp(r.torso.rotation.y, torsoY, blend, dt)
    r.torso.rotation.z = damp(r.torso.rotation.z, torsoZ, blend, dt)
    r.head.rotation.x = damp(r.head.rotation.x, headX, blend, dt)
    r.head.rotation.y = damp(r.head.rotation.y, headY, blend, dt)

    r.leftShoulder.rotation.x = damp(r.leftShoulder.rotation.x, lShX, blend, dt)
    r.leftShoulder.rotation.z = damp(r.leftShoulder.rotation.z, lShZ, blend, dt)
    r.leftElbow.rotation.x = damp(r.leftElbow.rotation.x, lElbX, blend, dt)

    r.rightShoulder.rotation.x = damp(r.rightShoulder.rotation.x, rShX, blend, dt)
    r.rightShoulder.rotation.z = damp(r.rightShoulder.rotation.z, rShZ, blend, dt)
    r.rightElbow.rotation.x = damp(r.rightElbow.rotation.x, rElbX, blend, dt)

    r.leftHip.rotation.x = damp(r.leftHip.rotation.x, lHipX, blend, dt)
    r.leftHip.rotation.z = damp(r.leftHip.rotation.z, lHipZ, blend, dt)
    r.leftKnee.rotation.x = damp(r.leftKnee.rotation.x, lKneeX, blend, dt)

    r.rightHip.rotation.x = damp(r.rightHip.rotation.x, rHipX, blend, dt)
    r.rightHip.rotation.z = damp(r.rightHip.rotation.z, rHipZ, blend, dt)
    r.rightKnee.rotation.x = damp(r.rightKnee.rotation.x, rKneeX, blend, dt)
  }

  function damagePlayer(amount: number) {
    playerHp = Math.max(0, playerHp - amount)
    timeSincePlayerHit = 0
    damageFlash = Math.min(1, damageFlash + 0.65)
    audio.playPlayerHit()
    if (playerHp <= 0) {
      playerHp = PLAYER_MAX_HP
      setBanner('KNOCKED BACK · RECOVERED FULL HEALTH', 'danger', 2.4)
      for (const s of soldiers) {
        if (s.engaged && s.move !== 'dead') {
          s.fireCooldown = 1.6
          s.lungeCooldown = 2.6
        }
      }
    }
    hudDirty = true
  }

  return {
    root,
    effectsRoot,
    targetSolver,

    /** True while any racist is engaged with the player (drives the battle music). */
    isInCombat(): boolean {
      return inCombat
    },

    getMapMarkers(): EnemyMapMarker[] {
      const list: EnemyMapMarker[] = []
      for (const s of soldiers) {
        if (s.move === 'dead') continue
        list.push({ x: s.x, z: s.z, engaged: s.engaged })
      }
      return list
    },

    sweepMotorcycleKill(
      bikeX: number,
      bikeY: number,
      bikeZ: number,
      dirX: number,
      dirZ: number,
      speed: number,
      playerPos: { x: number; z: number },
    ): number {
      if (speed < 3.5) return 0
      let hits = 0
      const hitRadius = 2.25
      for (const s of soldiers) {
        if (s.move === 'dead') continue
        const dx = s.x - bikeX
        const dz = s.z - bikeZ
        if (dx * dx + dz * dz > hitRadius * hitRadius) continue
        if (Math.abs(s.y - bikeY) > 2.5) continue
        const launch = tmpC.set(dirX + dx * 0.4, 0, dirZ + dz * 0.4).normalize()
        if (speed >= AUTO_KILL_SPEED_MPS) {
          applyDamage(s, s.maxHp + 999, launch, playerPos)
          const fling = Math.max(10.5, speed * 0.72)
          s.vx = launch.x * fling
          s.vz = launch.z * fling
          emitRing(s.x, s.y + 0.55, s.z, false)
          audio.playCritHit()
          hits++
        } else if (s.bikeHitCooldown <= 0) {
          s.bikeHitCooldown = 0.65
          applyDamage(s, 65, launch, playerPos)
          const bump = Math.max(6.5, speed * 0.55)
          s.vx = launch.x * bump
          s.vz = launch.z * bump
          hits++
        }
      }
      return hits
    },

    update(
      dt: number,
      elapsed: number,
      playerPos: { x: number; y: number; z: number },
      playerForward: Vector3,
      riding: boolean,
      bikeSpeed: number,
      active: boolean,
      lowPerformance: boolean,
      world?: Rapier.World,
      playerCollider?: Rapier.Collider,
      RapierMod?: typeof Rapier,
      playerEyeY = playerPos.y + 0.8,
      playerStance: PlayerStance = 'stand',
    ): { hudDirty: boolean } {
      lastPlayerPos = playerPos
      updateRoadSquads(dt, playerPos, playerForward, riding, active)

      if (banner) {
        banner.remaining -= dt
        if (banner.remaining <= 0) {
          banner = null
          hudDirty = true
        }
      }
      if (reinforcementsInboundTimer > 0) {
        reinforcementsInboundTimer = Math.max(0, reinforcementsInboundTimer - dt)
        if (reinforcementsInboundTimer === 0) hudDirty = true
      }
      if (globalEngagingCooldown > 0) {
        globalEngagingCooldown = Math.max(0, globalEngagingCooldown - dt)
      }
      if (globalIdleCooldown > 0) {
        globalIdleCooldown = Math.max(0, globalIdleCooldown - dt)
      }
      if (damageFlash > 0) {
        damageFlash = Math.max(0, damageFlash - dt * 2.2)
        hudDirty = true
      }
      timeSincePlayerHit += dt
      if (playerHp < PLAYER_MAX_HP && timeSincePlayerHit > (inCombat ? 6.5 : 3.0)) {
        playerHp = Math.min(PLAYER_MAX_HP, playerHp + dt * (inCombat ? 8 : 20))
        hudDirty = true
      }

      if (active && inCombat) {
        const aliveEngaged = soldiers.filter((s) => s.engaged && s.move !== 'dead')
        if (aliveEngaged.length === 0) {
          inCombat = false
          evading = false
          evadeTime = 0
          reinforcementsInboundTimer = 0
          dispatchedSquads.clear()
          hudDirty = true
        } else {
          // Check whether ANY awake engaged non-fleeing racist currently has line of sight within spotting range
          const awakeEngaged = aliveEngaged.filter((cand) => cand.move !== 'knocked_out')
          let anySpotted = false
          for (const cand of awakeEngaged) {
            const d = Math.hypot(cand.x - playerPos.x, cand.z - playerPos.z)
            if (d <= 68 && hasClearLineOfSight(cand, playerPos, playerEyeY, world, playerCollider, RapierMod)) {
              anySpotted = true
              break
            }
          }

          if (anySpotted) {
            if (evading) {
              evading = false
              evadeTime = 0
              hudDirty = true
            }
          } else {
            // If a runner is actively fetching help nearby, don't prematurely drop combat unless player flees far away
            const activeRunner = aliveEngaged.find((cand) => cand.runnerState === 'fleeing')
            const stayedNearFight = activeRunner
              ? Math.hypot(activeRunner.homeX - playerPos.x, activeRunner.homeZ - playerPos.z) < 55
              : false
            if (!stayedNearFight) {
              evading = true
              evadeRequired = MathUtils.clamp(12 + aliveEngaged.length * 2.5, 15, 28)
              evadeTime += dt
              hudDirty = true
              if (evadeTime >= evadeRequired) {
                disengagePursuit()
              }
            }
          }
        }
      }

      const cullDistSq = lowPerformance ? 160 * 160 : 340 * 340

      for (let i = soldiers.length - 1; i >= 0; i--) {
        const s = soldiers[i]
        const dx = playerPos.x - s.x
        const dz = playerPos.z - s.z
        const distSq = dx * dx + dz * dz
        const dist = Math.sqrt(distSq)

        if (s.move === 'dead') {
          s.moveTime += dt
          s.deadTimer -= dt
          s.x += s.vx * dt
          s.z += s.vz * dt
          s.vx *= Math.exp(-6 * dt)
          s.vz *= Math.exp(-6 * dt)
          s.y = getGroundHeight(s.x, s.z)
          s.rig.root.position.set(s.x, s.y, s.z)
          applyPose(s, dt, elapsed)
          if (s.deadTimer <= 0) {
            root.remove(s.rig.root)
            s.rig.disposeLabel()
            soldiers.splice(i, 1)
          }
          continue
        }

        s.bikeHitCooldown = Math.max(0, s.bikeHitCooldown - dt)
        s.damagedSoundCooldown = Math.max(0, s.damagedSoundCooldown - dt)

        // Keep fleeing runners ticking even if they run beyond visual cull distance!
        const visible = distSq <= cullDistSq
        s.rig.root.visible = visible
        if (!visible && s.runnerState !== 'fleeing') continue

        s.rig.labelSprite.visible = visible && (s.engaged || s.awareness !== 'idle' || dist <= 38)

        if (s.muzzleFlashTimer > 0) {
          s.muzzleFlashTimer = Math.max(0, s.muzzleFlashTimer - dt)
          if (s.muzzleFlashTimer <= 0) s.rig.muzzleFlash.visible = false
        }

        // Running over racists with the motorcycle: auto-kill if speed > 35 mph!
        if (active && riding && dist < 2.25 && Math.abs(s.y - (playerPos.y - 0.82)) < 2.5) {
          const absBikeSpeed = Math.abs(bikeSpeed)
          if (absBikeSpeed >= AUTO_KILL_SPEED_MPS) {
            const hitDir = tmpC.set(s.x - playerPos.x, 0, s.z - playerPos.z).normalize()
            applyDamage(s, s.maxHp + 999, hitDir, playerPos)
            const fling = Math.max(11, absBikeSpeed * 0.72)
            s.vx = hitDir.x * fling
            s.vz = hitDir.z * fling
            emitRing(s.x, s.y + 0.55, s.z, false)
            audio.playCritHit()
            continue
          } else if (absBikeSpeed > 6.5 && s.bikeHitCooldown <= 0) {
            s.bikeHitCooldown = 0.65
            const hitDir = tmpC.set(s.x - playerPos.x, 0, s.z - playerPos.z).normalize()
            applyDamage(s, 65, hitDir, playerPos)
            s.vx = hitDir.x * Math.max(6, absBikeSpeed * 0.55)
            s.vz = hitDir.z * Math.max(6, absBikeSpeed * 0.55)
            continue
          }
        }

        // 1-second "!!" reaction delay before engaging (or searching if silent crossbow!)
        if (s.awareness === 'reacting') {
          s.moveTime += dt
          s.reactionTimer -= dt
          s.vx *= Math.exp(-8 * dt)
          s.vz *= Math.exp(-8 * dt)
          s.x += s.vx * dt
          s.z += s.vz * dt
          s.y = getGroundHeight(s.x, s.z)
          s.rig.root.position.set(s.x, s.y, s.z)

          const lookYaw = Math.atan2(s.lastKnownX - s.x, s.lastKnownZ - s.z)
          s.yaw += angleDiff(lookYaw, s.yaw) * Math.min(1, dt * 6)
          s.rig.root.rotation.y = s.yaw
          s.rig.updateLabel(s.hp / s.maxHp, false, false, '', '!!')

          if (s.reactionTimer <= 0) {
            if (s.reactionSilent) {
              const vis = getPlayerVisibility(s, playerPos, playerEyeY, playerStance, world, playerCollider, RapierMod)
              if (vis === 'obvious') {
                commitEngage(s, playerPos)
              } else {
                // Silent crossbow shot from cover or elevation: they don't know where you are yet!
                s.awareness = 'alerted'
                s.alertTimer = ALERT_SEARCH_DURATION_S
                s.spotProgress = 0
                startMove(s, 'alert_scan', 99, 1)
                s.rig.updateLabel(s.hp / s.maxHp, false, false, 'ALERTED', '?', 0)
                hudDirty = true
              }
            } else {
              commitEngage(s, playerPos)
            }
          }
          applyPose(s, dt, elapsed)
          continue
        }

        // Alerted & searching after a silent crossbow attack (2s partial exposure before noticing you!)
        if (s.awareness === 'alerted') {
          s.moveTime += dt
          s.alertTimer -= dt
          s.vx *= Math.exp(-7 * dt)
          s.vz *= Math.exp(-7 * dt)

          const vis = active
            ? getPlayerVisibility(s, playerPos, playerEyeY, playerStance, world, playerCollider, RapierMod)
            : 'hidden'

          if (vis === 'obvious') {
            s.spotProgress = Math.min(1, s.spotProgress + dt / OBVIOUS_SPOT_TIME_S)
            s.alertTimer = ALERT_SEARCH_DURATION_S
            const lookYaw = Math.atan2(dx, dz)
            s.yaw += angleDiff(lookYaw, s.yaw) * Math.min(1, dt * 7)
            hudDirty = true
          } else if (vis === 'partial') {
            // Partially exposed (e.g. un-squatting from behind a car or on a roof): ~2s to notice you!
            s.spotProgress = Math.min(1, s.spotProgress + dt / PARTIAL_SPOT_TIME_S)
            s.alertTimer = Math.max(s.alertTimer, 8.0)
            const lookYaw = Math.atan2(dx, dz)
            s.yaw += angleDiff(lookYaw, s.yaw) * Math.min(1, dt * 3.5)
            hudDirty = true
          } else {
            // Hidden behind cover: suspicion decays cleanly so you can duck back!
            if (s.spotProgress > 0) {
              s.spotProgress = Math.max(0, s.spotProgress - dt * SPOT_DECAY_RATE)
              hudDirty = true
            }
            // Scan left and right looking for the shooter
            const baseSearchYaw = Math.atan2(s.lastKnownX - s.x, s.lastKnownZ - s.z)
            const targetScanYaw = baseSearchYaw + Math.sin(elapsed * 1.15 + s.scanPhase) * 1.25
            s.yaw += angleDiff(targetScanYaw, s.yaw) * Math.min(1, dt * 3.5)
          }

          s.rig.root.rotation.y = s.yaw
          s.rig.updateLabel(s.hp / s.maxHp, false, false, 'SEARCHING', '?', s.spotProgress)

          if (s.spotProgress >= 1) {
            // Spotted! Engage and alert fellow alerted squadmates
            commitEngage(s, playerPos)
            racistAudio?.play('alerted', dist, { position: soldierVoicePos(s) })
            for (const other of soldiers) {
              if (other !== s && other.move !== 'dead' && other.awareness === 'alerted') {
                if (other.squadId === s.squadId || Math.hypot(other.x - s.x, other.z - s.z) <= 26) {
                  commitEngage(other, playerPos)
                }
              }
            }
          } else if (s.alertTimer <= 0) {
            // Calmed down without finding you
            s.awareness = 'idle'
            s.spotProgress = 0
            s.move = 'idle'
            s.rig.updateLabel(s.hp / s.maxHp, false, false)
            hudDirty = true
          }

          applyPose(s, dt, elapsed)
          continue
        }

        if (!s.engaged) {
          s.vx = 0
          s.vz = 0
          s.idleSoundCooldown = Math.max(0, s.idleSoundCooldown - dt)
          if (
            active &&
            s.awareness === 'idle' &&
            s.move !== 'knocked_out' &&
            s.idleSoundCooldown <= 0 &&
            globalIdleCooldown <= 0 &&
            dist < 95
          ) {
            if (Math.random() < dt * 0.08) {
              const playedIdx = racistAudio?.play('idle', dist, {
                excludeIndex: s.lastIdleClip,
                position: soldierVoicePos(s),
              }) ?? -1
              if (playedIdx >= 0) {
                s.lastIdleClip = playedIdx
                // Rare atmospheric idle line: roughly once every 1.7–3.2 minutes per soldier.
                s.idleSoundCooldown = 100.0 + Math.random() * 90.0
                globalIdleCooldown = 30.0 + Math.random() * 25.0
              }
            }
          }
          applyPose(s, dt, elapsed)
          continue
        }

        // Engaged combat AI
        s.moveTime += dt
        s.fireCooldown = Math.max(0, s.fireCooldown - dt)
        s.grenadeCooldown = Math.max(0, s.grenadeCooldown - dt)
        s.dodgeCooldown = Math.max(0, s.dodgeCooldown - dt)
        s.lungeCooldown = Math.max(0, s.lungeCooldown - dt)
        s.flankTimer = Math.max(0, s.flankTimer - dt)
        s.engagingSoundCooldown = Math.max(0, s.engagingSoundCooldown - dt)
        s.strafeSwapTimer -= dt
        if (s.strafeSwapTimer <= 0) {
          s.strafeSign = -s.strafeSign
          s.strafeSwapTimer = 1.6 + Math.random() * 2.0
        }
        s.strafePauseTimer -= dt
        if (s.strafePauseTimer <= 0) {
          s.strafePaused = !s.strafePaused
          s.strafePauseTimer = s.strafePaused ? (0.85 + Math.random() * 0.75) : (1.9 + Math.random() * 1.6)
        }

        // Random "engaging" battle voice lines (per-racist cooldown, never repeating same clip twice in a row)
        if (
          active &&
          s.move !== 'knocked_out' &&
          s.runnerState !== 'fleeing' &&
          s.engagingSoundCooldown <= 0 &&
          globalEngagingCooldown <= 0 &&
          dist < 62
        ) {
          if (Math.random() < dt * 0.28) {
            const playedIdx = racistAudio?.play('engaging', dist, {
              excludeIndex: s.lastEngagingClip,
              position: soldierVoicePos(s),
            }) ?? -1
            if (playedIdx >= 0) {
              s.lastEngagingClip = playedIdx
              s.engagingSoundCooldown = 6.5 + Math.random() * 6.5
              globalEngagingCooldown = 1.6
            }
          }
        }

        // Runner fleeing away to get backup!
        if (s.runnerState === 'fleeing' && s.move !== 'knocked_out') {
          s.runnerTimer -= dt
          const awayYaw = Math.atan2(s.x - playerPos.x, s.z - playerPos.z)
          let runYaw = awayYaw
          if (world && playerCollider && RapierMod) {
            const aheadProbe = new RapierMod.Ray(
              { x: s.x, y: s.y + 0.85, z: s.z },
              { x: Math.sin(awayYaw), y: 0, z: Math.cos(awayYaw) },
            )
            if (world.castRay(aheadProbe, 2.4, true, undefined, undefined, playerCollider)) {
              if (s.flankTimer <= 0) {
                s.flankAngle = findOpenFlankAngle(s, awayYaw, world, playerCollider, RapierMod)
                s.flankTimer = 0.7
              }
              runYaw = awayYaw + s.flankAngle
            }
          }
          const fleeSpeed = 6.3 * s.speedMult
          s.vx = Math.sin(runYaw) * fleeSpeed
          s.vz = Math.cos(runYaw) * fleeSpeed
          s.yaw += angleDiff(runYaw, s.yaw) * Math.min(1, dt * 10)
          s.move = 'flee'

          // Hidden timer finishes -> runner brings back 2–4 reinforcements!
          if (s.runnerTimer <= 0) {
            spawnRunnerReinforcements(s, playerPos)
          }
        } else {
          const desiredYaw = Math.atan2(dx, dz)
          const forwardX = Math.sin(desiredYaw)
          const forwardZ = Math.cos(desiredYaw)
          const leftX = Math.cos(desiredYaw)
          const leftZ = -Math.sin(desiredYaw)
          const hasLOS = hasClearLineOfSight(s, playerPos, playerEyeY, world, playerCollider, RapierMod)

          // Clear returning flag once runner gets back close to the fight
          if (s.runnerState === 'returning' && dist < 16) {
            s.runnerState = 'none'
          }

          // End completed timed moves
          if (s.move !== 'strafe' && s.moveTime >= s.moveDuration) {
            s.rig.bugle.visible = false
            s.rig.slashArc.visible = false
            s.rig.pelvis.rotation.set(0, 0, 0)
            s.move = 'strafe'
            s.moveTime = 0
            s.rig.updateLabel(s.hp / s.maxHp, true, false)
          }

          // Calmer, frame-rate-independent proactive acrobatics & loadout actions!
          if (active && s.move === 'strafe') {
            const toSoldierX = -dx / Math.max(0.01, dist)
            const toSoldierZ = -dz / Math.max(0.01, dist)
            const aimDot = playerForward.x * toSoldierX + playerForward.z * toSoldierZ

            if (riding && Math.abs(bikeSpeed) > 9 && dist < 10 && s.dodgeCooldown <= 0 && Math.random() < dt * 2.2) {
              triggerCartwheel(s, dist)
            } else if (s.loadout === 'katana' && dist < 4.6 && s.lungeCooldown <= 0 && hasLOS) {
              triggerLunge(s, dist)
            } else if (s.loadout === 'grenadier' && dist > 9 && dist < 34 && s.grenadeCooldown <= 0 && hasLOS) {
              triggerGrenadeThrow(s, dist)
            } else if (dist < 4.0 && s.loadout !== 'katana' && s.dodgeCooldown <= 0 && Math.random() < dt * 0.55) {
              triggerBackflip(s, dist)
            } else if (hasLOS && aimDot > 0.99 && dist > 6.5 && dist < 38 && s.dodgeCooldown <= 0 && Math.random() < dt * 0.38) {
              if (s.bodyType === 'heavy') triggerHeavyRoll(s, dist)
              else if (Math.random() < 0.62) triggerCartwheel(s, dist)
              else triggerMatrixLean(s, dist)
            } else if (!riding && hasLOS && dist > 5.5 && dist < 12.0 && s.lungeCooldown <= 0 && s.loadout !== 'grenadier' && Math.random() < dt * 0.55) {
              triggerLunge(s, dist)
            } else if (s.bodyType === 'heavy' && dist < 16 && s.dodgeCooldown <= 0 && Math.random() < dt * 0.18) {
              triggerHeavyRoll(s, dist)
            }
          }

          // Velocity & move-specific actions
          if (s.move === 'cartwheel') {
            const t = s.moveTime / s.moveDuration
            const speed = (7.4 * Math.sin(Math.min(1, t) * Math.PI) + 1.5) * s.speedMult
            s.vx = leftX * s.moveDir * speed + forwardX * 0.6
            s.vz = leftZ * s.moveDir * speed + forwardZ * 0.6
            s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 8)
          } else if (s.move === 'roll_forward') {
            const speed = 6.6 * s.speedMult
            s.vx = forwardX * speed
            s.vz = forwardZ * speed
            s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 8)
          } else if (s.move === 'roll_backward') {
            const speed = 6.2 * s.speedMult
            s.vx = -forwardX * speed
            s.vz = -forwardZ * speed
            s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 8)
          } else if (s.move === 'roll_left' || s.move === 'roll_right') {
            const dirSign = s.move === 'roll_left' ? 1 : -1
            const speed = 6.8 * s.speedMult
            s.vx = leftX * dirSign * speed
            s.vz = leftZ * dirSign * speed
            s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 8)
          } else if (s.move === 'matrix_lean') {
            s.vx *= Math.exp(-10 * dt)
            s.vz *= Math.exp(-10 * dt)
            s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 10)
          } else if (s.move === 'backflip') {
            const t = s.moveTime / s.moveDuration
            const speed = 6.6 * (1 - t * 0.45)
            s.vx = -forwardX * speed
            s.vz = -forwardZ * speed
            s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 10)
          } else if (s.move === 'katana_slash') {
            const t = s.moveTime / s.moveDuration
            if (t < 0.22) {
              s.vx *= Math.exp(-10 * dt)
              s.vz *= Math.exp(-10 * dt)
              s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 15)
            } else if (t < 0.74) {
              const leap = 9.8 * s.speedMult
              s.vx = Math.sin(s.yaw) * leap
              s.vz = Math.cos(s.yaw) * leap
              if (active && !s.meleeHitApplied && dist < 2.65 && Math.abs(playerPos.y - (s.y + 1.0)) < 2.3) {
                s.meleeHitApplied = true
                damagePlayer(18)
              }
            } else {
              s.vx *= Math.exp(-9 * dt)
              s.vz *= Math.exp(-9 * dt)
            }
          } else if (s.move === 'throw_grenade') {
            const t = s.moveTime / s.moveDuration
            s.vx *= Math.exp(-10 * dt)
            s.vz *= Math.exp(-10 * dt)
            s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 12)
            if (!s.grenadeThrownInMove && t >= 0.48) {
              s.grenadeThrownInMove = true
              launchEnemyGrenade(s, playerPos)
            }
          } else if (s.move === 'lunge') {
            const t = s.moveTime / s.moveDuration
            if (t < 0.24) {
              s.vx *= Math.exp(-12 * dt)
              s.vz *= Math.exp(-12 * dt)
              s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 14)
            } else if (t < 0.76) {
              const leapSpeed = 10.6 * s.speedMult
              s.vx = Math.sin(s.yaw) * leapSpeed
              s.vz = Math.cos(s.yaw) * leapSpeed
              if (active && !s.meleeHitApplied && dist < 2.25 && Math.abs(playerPos.y - (s.y + 1.1)) < 2.2) {
                s.meleeHitApplied = true
                damagePlayer(15)
              }
            } else {
              s.vx *= Math.exp(-8 * dt)
              s.vz *= Math.exp(-8 * dt)
            }
          } else if (s.move === 'knocked_out') {
            s.vx *= Math.exp(-7 * dt)
            s.vz *= Math.exp(-7 * dt)
            const secLeft = Math.max(1, Math.ceil(s.moveDuration - s.moveTime))
            if (secLeft !== s.koLastSecond) {
              s.koLastSecond = secLeft
              s.rig.updateLabel(s.hp / s.maxHp, s.engaged, false, `KO! ${secLeft}s`)
            }
          } else if (s.move === 'bugle' || s.move === 'stagger') {
            s.vx *= Math.exp(-8 * dt)
            s.vz *= Math.exp(-8 * dt)
            s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 8)
          } else {
            // Calmer strafing with brief aim pauses, OR flank around blocking walls!
            let sepX = 0
            let sepZ = 0
            for (const other of soldiers) {
              if (other === s || other.move === 'dead') continue
              const odx = s.x - other.x
              const odz = s.z - other.z
              const od = Math.hypot(odx, odz)
              if (od > 0.01 && od < 3.2) {
                sepX += (odx / od) * (3.2 - od) * 1.4
                sepZ += (odz / od) * (3.2 - od) * 1.4
              }
            }

            if (!hasLOS) {
              if (s.flankTimer <= 0) {
                s.flankAngle = findOpenFlankAngle(s, desiredYaw, world, playerCollider, RapierMod)
                s.flankTimer = 0.65
              }
              const moveYaw = desiredYaw + s.flankAngle
              const flankSpeed = 4.9 * s.speedMult
              s.vx = Math.sin(moveYaw) * flankSpeed + sepX
              s.vz = Math.cos(moveYaw) * flankSpeed + sepZ
              s.yaw += angleDiff(moveYaw, s.yaw) * Math.min(1, dt * 11)
            } else {
              const idealDist = s.loadout === 'katana' ? 2.4 : s.loadout === 'grenadier' ? 16 : (riding ? 16 : 12)
              const radialSpeed = (dist > idealDist + 2.5 ? 3.8 : dist < idealDist - 3.0 ? -2.2 : 0.25) * s.speedMult
              // Pause lateral strafing periodically so racists aren't constantly squirming targets!
              const lateralBase = s.strafePaused && s.loadout !== 'katana' ? 0.35 : (s.loadout === 'katana' ? 2.4 : 2.8)
              const strafeSpeed = lateralBase * s.strafeSign * s.speedMult
              s.vx = forwardX * radialSpeed + leftX * strafeSpeed + sepX
              s.vz = forwardZ * radialSpeed + leftZ * strafeSpeed + sepZ
              s.yaw += angleDiff(desiredYaw, s.yaw) * Math.min(1, dt * 10)

              // Ranged gunfire ONLY when hasLOS is strictly true!
              if (active && s.loadout !== 'katana' && s.fireCooldown <= 0 && dist < 56) {
                s.fireCooldown = s.loadout === 'grenadier' ? 2.6 + Math.random() * 1.2 : 1.85 + Math.random() * 1.15
                s.rig.root.updateMatrixWorld(true)
                const muzzleWorld = tmpA.copy(s.rig.muzzleLocal)
                s.rig.weaponProp.localToWorld(muzzleWorld)
                s.rig.muzzleFlash.visible = true
                s.rig.muzzleFlash.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3)
                s.muzzleFlashTimer = 0.08
                audio.playEnemyShot(dist, muzzleWorld)

                const spread = riding ? 0.1 : 0.062
                const aimX = playerPos.x + (Math.random() - 0.5) * dist * spread
                const aimY = playerEyeY - 0.22 + (Math.random() - 0.5) * dist * spread * 0.55
                const aimZ = playerPos.z + (Math.random() - 0.5) * dist * spread
                const shotDir = tmpB.set(aimX - muzzleWorld.x, aimY - muzzleWorld.y, aimZ - muzzleWorld.z)
                const shotDist = shotDir.length()
                shotDir.divideScalar(Math.max(0.001, shotDist))

                let hitWallDist: number | null = null
                if (world && playerCollider && RapierMod) {
                  const ray = new RapierMod.Ray(
                    { x: muzzleWorld.x, y: muzzleWorld.y, z: muzzleWorld.z },
                    { x: shotDir.x, y: shotDir.y, z: shotDir.z },
                  )
                  const wallHit = world.castRay(ray, Math.max(0.05, shotDist - 0.12), true, undefined, undefined, playerCollider)
                  if (wallHit) hitWallDist = wallHit.timeOfImpact
                }

                const endPt = hitWallDist !== null
                  ? tmpC.copy(muzzleWorld).addScaledVector(shotDir, hitWallDist)
                  : tmpC.set(aimX, aimY, aimZ)
                emitEnemyTracer(muzzleWorld, endPt)

                if (hitWallDist === null) {
                  const miss = Math.hypot(aimX - playerPos.x, aimZ - playerPos.z)
                  if (miss < 0.7) {
                    damagePlayer(9)
                  }
                }
              }
            }
          }
        }

        // Ground movement with smooth wall sliding so flanking around corners works effortlessly!
        let stepX = s.vx * dt
        let stepZ = s.vz * dt
        const stepLen = Math.hypot(stepX, stepZ)
        if (stepLen > 1e-4 && world && playerCollider && RapierMod) {
          const probe = new RapierMod.Ray(
            { x: s.x, y: s.y + 0.85, z: s.z },
            { x: stepX / stepLen, y: 0, z: stepZ / stepLen },
          )
          const wall = world.castRayAndGetNormal(probe, stepLen + s.rig.dims.bodyRadius + 0.18, true, undefined, undefined, playerCollider)
          if (wall) {
            // Project step onto the wall tangent so the soldier smoothly slides around the building!
            const nx = wall.normal.x
            const nz = wall.normal.z
            const nLen = Math.hypot(nx, nz)
            if (nLen > 1e-3) {
              const ux = nx / nLen
              const uz = nz / nLen
              const dot = stepX * ux + stepZ * uz
              if (dot < 0) {
                stepX -= ux * dot
                stepZ -= uz * dot
              }
              // Verify slid step is clear
              const slidLen = Math.hypot(stepX, stepZ)
              if (slidLen > 1e-4) {
                const slideProbe = new RapierMod.Ray(
                  { x: s.x, y: s.y + 0.85, z: s.z },
                  { x: stepX / slidLen, y: 0, z: stepZ / slidLen },
                )
                const slideHit = world.castRay(slideProbe, slidLen + s.rig.dims.bodyRadius + 0.12, true, undefined, undefined, playerCollider)
                if (slideHit) {
                  stepX = 0
                  stepZ = 0
                  s.strafeSign = -s.strafeSign
                  s.flankTimer = 0
                }
              }
            } else {
              stepX = 0
              stepZ = 0
            }
            if (s.move === 'cartwheel' || s.move === 'roll_left' || s.move === 'roll_right') {
              s.moveDir = -s.moveDir
            }
          }
        }
        s.x += stepX
        s.z += stepZ
        s.y = getGroundHeight(s.x, s.z)
        s.rig.root.position.set(s.x, s.y, s.z)
        s.rig.root.rotation.y = s.yaw

        applyPose(s, dt, elapsed)
      }

      // Update enemy-thrown bouncing grenades & warning rings
      for (let i = enemyGrenades.length - 1; i >= 0; i--) {
        const g = enemyGrenades[i]
        g.fuse -= dt
        g.vel.y -= ENEMY_GRENADE_GRAVITY * dt

        const gx = g.vel.x * dt
        const gy = g.vel.y * dt
        const gz = g.vel.z * dt
        const segLen = Math.hypot(gx, gy, gz)

        if (segLen > 1e-4 && world && playerCollider && RapierMod) {
          const ray = new RapierMod.Ray(
            { x: g.pos.x, y: g.pos.y, z: g.pos.z },
            { x: gx / segLen, y: gy / segLen, z: gz / segLen },
          )
          const hit = world.castRayAndGetNormal(ray, segLen + 0.08, true, undefined, undefined, playerCollider)
          if (hit) {
            const normal = tmpA.set(hit.normal.x, hit.normal.y, hit.normal.z).normalize()
            const hitDist = Math.max(0, hit.timeOfImpact - 0.06)
            g.pos.x += (gx / segLen) * hitDist
            g.pos.y += (gy / segLen) * hitDist
            g.pos.z += (gz / segLen) * hitDist
            const speed = g.vel.length()
            if (speed > 1.2) audio.playBounce(speed, g.pos)
            const vn = g.vel.dot(normal)
            if (vn < 0) {
              g.vel.addScaledVector(normal, -1.45 * vn)
              g.vel.multiplyScalar(0.65)
              if (Math.abs(normal.y) > 0.6 && g.vel.length() < 0.7) {
                g.vel.set(0, 0, 0)
                g.spin.multiplyScalar(0.2)
              }
            }
          } else {
            g.pos.set(g.pos.x + gx, g.pos.y + gy, g.pos.z + gz)
          }
        } else {
          g.pos.set(g.pos.x + gx, g.pos.y + gy, g.pos.z + gz)
        }

        g.mesh.position.copy(g.pos)
        g.mesh.rotation.x += g.spin.x * dt
        g.mesh.rotation.y += g.spin.y * dt
        g.mesh.rotation.z += g.spin.z * dt
        const groundY = getGroundHeight(g.pos.x, g.pos.z)
        g.warnRing.position.set(g.pos.x, groundY + 0.08, g.pos.z)
        const pulseRate = g.fuse < 0.8 ? 22 : 10
        const pulse = 0.55 + 0.35 * Math.sin(elapsed * pulseRate)
        g.warnRingMat.opacity = pulse
        g.ledMaterial.color.set(Math.sin(elapsed * pulseRate) > 0 ? '#ff3838' : '#3a1111')

        if (g.fuse <= 0) {
          effectsRoot.remove(g.mesh)
          effectsRoot.remove(g.warnRing)
          g.ledMaterial.dispose()
          g.warnRingMat.dispose()
          spawnEnemyExplosion(g.pos, playerPos)
          enemyGrenades.splice(i, 1)
        }
      }

      // Update enemy explosions
      for (let i = explosions.length - 1; i >= 0; i--) {
        const exp = explosions[i]
        exp.age += dt
        const t = exp.age / exp.life
        if (t >= 1) {
          effectsRoot.remove(exp.group)
          exp.coreMat.dispose()
          exp.ringMat.dispose()
          explosions.splice(i, 1)
        } else {
          const easeOut = 1 - Math.pow(1 - t, 3)
          exp.core.scale.setScalar(0.45 + easeOut * exp.radius * 0.65)
          exp.coreMat.opacity = Math.pow(1 - t, 1.8) * 0.88
          exp.ring.scale.setScalar(0.4 + easeOut * exp.radius * 1.05)
          exp.ringMat.opacity = (1 - t) * 0.85
        }
      }

      // Update tracers
      for (const tr of tracers) {
        if (!tr.line.visible) continue
        tr.age += dt
        const fade = 1 - tr.age / tr.life
        if (fade <= 0) tr.line.visible = false
        else tr.material.opacity = fade * 0.95
      }

      // Update Matrix / roll shock rings
      for (const r of rings) {
        if (!r.mesh.visible) continue
        r.age += dt
        const t = r.age / r.life
        if (t >= 1) {
          r.mesh.visible = false
        } else {
          r.mesh.scale.setScalar(0.55 + t * 2.4)
          r.material.opacity = (1 - t) * 0.75
        }
      }

      const pushNow = hudDirty && (elapsed - lastHudPush >= 0.05 || !inCombat)
      if (pushNow) {
        hudDirty = false
        lastHudPush = elapsed
      }
      return { hudDirty: pushNow }
    },

    getHudSnapshot(): CombatHudSnapshot {
      let alertedCount = 0
      let maxSuspicion = 0
      for (const s of soldiers) {
        if (s.move === 'dead') continue
        if (s.awareness === 'alerted') {
          alertedCount++
          if (s.spotProgress > maxSuspicion) maxSuspicion = s.spotProgress
        }
      }
      return {
        inCombat,
        evading,
        evadeRemaining: Math.max(0, evadeRequired - evadeTime),
        evadeRequired,
        activeEnemies: activeEngagedCount(),
        reinforcementsInbound: reinforcementsInboundTimer > 0,
        alertedCount,
        maxSuspicion,
        reinforcementTime: 0,
        reinforcementMax: 0,
        reinforcementWave,
        kills,
        playerHp: Math.round(playerHp),
        playerMaxHp: PLAYER_MAX_HP,
        damageFlash,
        banner: banner ? { text: banner.text, tone: banner.tone } : null,
      }
    },

    dispose() {
      for (const s of soldiers) s.rig.disposeLabel()
      for (const tr of tracers) {
        tr.line.geometry.dispose()
        tr.material.dispose()
      }
      for (const g of enemyGrenades) {
        g.ledMaterial.dispose()
        g.warnRingMat.dispose()
      }
      for (const e of explosions) {
        e.coreMat.dispose()
        e.ringMat.dispose()
      }
      explosionSphereGeo.dispose()
      explosionRingGeo.dispose()
      assets.dispose()
    },
  }
}
