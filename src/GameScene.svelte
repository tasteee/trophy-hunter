<script lang="ts">
  import { T, useLoader, useTask, useThrelte } from '@threlte/core'
  import type Rapier from '@dimforge/rapier3d-compat'
  import type { Door } from './downtown'
  import { onDestroy, onMount, untrack } from 'svelte'
  import { Group, MathUtils, PerspectiveCamera, PointLight, Vector3 } from 'three'
  import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
  import motorcycleUrl from './assets/motorcycle.glb?url'
  import Block from './Block.svelte'
  import { findCrashImpact, findCurbHit, findWallImpact, launchRider } from './crash'
  import { BIKE_SPAWN, SPAWN_YAW, flightCeiling, ground, levelBarriers, MEMORIES, PLAYER_CLEARANCE, PLAYER_SPAWN } from './level'
  import type { Memory, TravelStop } from './level'
  import { buildDowntown } from './downtown'
  import { terrainCollider, terrainHeight } from './terrain'
  import type { GamePalette } from './game-palette'
  import { createMotorcycle, motorcycleModelScale as modelScale, parkSpeed, stopMotorcycle, updateMotorcycle } from './motorcycle'
  import {
    motorcycleApproach, motorcycleCallDelay, motorcycleDriveRoute, motorcycleStopDistance,
    nearbyMotorcycleRange, routeLength, stopBeforePlayer, type RoadPoint,
  } from './motorcycle-call'
  import { audioBank } from './audio-bank'
  import { createMotorcycleAudio } from './motorcycle-audio'
  import { createMusicDirector } from './music'
  import { createMotorcycleInstruments } from './motorcycle-instruments'
  import { createPlayerAudio, type PlayerStance } from './player-audio'
  import { createRacistAudio } from './racist-audio'
  import { createTireSmoke } from './tire-smoke'
  import type { Waypoint, WaypointRoute } from './waypoint-route'
  import { createWaypointTrail } from './waypoint-trail'
  import { createWeaponAudio } from './weapon-audio'
  import { createEnemySystem, type CombatHudSnapshot, type EnemyMapMarker } from './enemy-system'
  import { createWeaponSystem } from './weapon-system'
  import { generatePickupManifest, type PickupManifest } from './pickup-distribution'
  import { createPickupValidator } from './pickup-validation'
  import type { WeaponHudSnapshot } from './weapons'
  import { memoryDoorHinge, type MemoryShot } from './memory-cutscenes'
  import { createSantaDelivery } from './santa-delivery'
  import { createLurkingCreatures } from './lurking-creatures'
  import { createAtmosphere, looks, type TimeOfDay } from './atmosphere'
  import { createPostFx } from './post-fx'
  import { installPerfProbe } from './perf-probe'
  import { createSnowfall } from './snowfall'
  import { createGrassTufts } from './grass-tufts'

  let { active, collectedMemoryIds, palette, lowPerformance, waypoint, waypointRoute, cutscene, reducedMotion, onCutsceneShot, onCutsceneEnd, onReady, onError, onNearMemory, onNearDoor, onCollect, onBike, onBikeCall, onFly, onStance, onNavigate, onBoundary, onWeaponHud, onCombatHud, onEnemyMarkers, onPickupManifest }: {
    active: boolean
    collectedMemoryIds: readonly string[]
    palette: GamePalette
    lowPerformance: boolean
    waypoint?: Waypoint
    waypointRoute?: WaypointRoute
    cutscene?: readonly MemoryShot[]
    reducedMotion: boolean
    onCutsceneShot: (index: number) => void
    onCutsceneEnd: () => void
    onReady: () => void
    onError: () => void
    onNearMemory: (near: Memory | undefined) => void
    /** What E would do to the door the player stands by ("Open door" or "Close door"), or undefined when none is in reach. */
    onNearDoor: (label: string | undefined) => void
    onCollect: (memory: Memory) => void
    onFly: (flying: boolean) => void
    onStance?: (stance: PlayerStance) => void
    onNavigate: (x: number, z: number, bearing: number) => void
    onBike: (mounted: boolean, nearby: boolean, canPark: boolean) => void
    onBikeCall: (message: string) => void
    onBoundary: (visible: boolean) => void
    onWeaponHud: (hud: WeaponHudSnapshot) => void
    onCombatHud: (hud: CombatHudSnapshot) => void
    onEnemyMarkers: (markers: EnemyMapMarker[]) => void
    onPickupManifest?: (manifest: PickupManifest) => void
  } = $props()

  const eyeOffset = 0.8
  const crouchEyeOffset = 0.13
  const proneEyeOffset = -0.4
  const crouchHoldMs = 320
  const frameStep = 1 / 60
  const lowRenderStep = 1 / 30
  const lowNavigationStep = 1 / 12
  const moveSpeed = 4.5
  const sprintSpeed = 8.5
  const crouchSpeed = 2.65
  const crouchSprintSpeed = 3.7
  const proneSpeed = 1.45
  const flySpeed = 12
  const jumpSpeed = 5.3
  const doubleJumpSpeed = 7.4
  // Walk straight up anything this low (porch stoops, curbs, low steps). Cars and walls stand well above it.
  const STEP_UP_HEIGHT = 0.45
  const STEP_UP_WIDTH = 0.18
  const BIKE_STEP_HEIGHT = 0.28
  const flyHoldMs = 1000
  const flyCancelTapMs = 350
  const { invalidate, renderer, scene: threlteScene, camera: activeCamera, renderStage, autoRender } = useThrelte()
  let cameraBeforeCutscene: PerspectiveCamera | undefined
  let cutsceneShot = 0
  let cutsceneShotTime = 0
  let memoryDoor: Group | undefined = $state()
  const shotEnd = new Vector3()
  const tapes = MEMORIES.map((memory) => ({
    memory, position: new Vector3(...memory.position), group: undefined as Group | undefined,
  }))
  const tapeDirection = new Vector3()
  const direction = new Vector3()
  const cameraForward = new Vector3()
  const cameraUp = new Vector3()
  const cockpitOffset = new Vector3()
  const launchVelocity = new Vector3()
  let recovering = false
  const up = new Vector3(0, 1, 0)
  const keys = new Set<string>()
  const controls = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'])
  let nearMemory: Memory | undefined
  const motorcycleAsset = useLoader(GLTFLoader).load(motorcycleUrl)
  const instruments = createMotorcycleInstruments()
  const tireSmoke = createTireSmoke()
  const waypointTrail = untrack(() => createWaypointTrail(palette))
  const downtown = untrack(() => buildDowntown(palette, invalidate))
  const santaDelivery = createSantaDelivery(downtown.santaRoofs)
  const groundAt = (x: number, z: number) => downtown.pavementHeight(x, z, terrainHeight(x, z))
  const lurkers = createLurkingCreatures(downtown.lurkerRoofs, groundAt, hasLurkerSightLine)
  const weaponAudio = untrack(() => createWeaponAudio())
  const motorcycleAudio = untrack(() => createMotorcycleAudio())
  const music = untrack(() => createMusicDirector())
  const playerAudio = untrack(() => createPlayerAudio())
  const racistAudio = untrack(() => createRacistAudio())
  const enemySystem = untrack(() => createEnemySystem(groundAt, weaponAudio, racistAudio, santaDelivery.raycastHit))
  const weaponSystem = untrack(() => createWeaponSystem(undefined, enemySystem.targetSolver, weaponAudio))
  untrack(() => downtown.updateVisibility(PLAYER_SPAWN[0], PLAYER_SPAWN[2], lowPerformance))
  onDestroy(downtown.dispose)
  onDestroy(santaDelivery.dispose)
  onDestroy(lurkers.dispose)
  onDestroy(instruments.dispose)
  onDestroy(tireSmoke.dispose)
  onDestroy(waypointTrail.dispose)
  onDestroy(enemySystem.dispose)
  onDestroy(weaponSystem.dispose)
  onDestroy(weaponAudio.dispose)
  onDestroy(motorcycleAudio.dispose)
  onDestroy(music.dispose)
  onDestroy(playerAudio.dispose)
  onDestroy(racistAudio.dispose)

  $effect(() => {
    const model = $motorcycleAsset?.scene
    if (model) return instruments.attach(model)
  })

  const bike = new Vector3(...BIKE_SPAWN)
  // The GLB's rear tire extends 0.02 authored units below the origin.
  const modelLift = 0.02 * modelScale
  const frontTireRadius = 0.58 * modelScale
  const rearTireRadius = 0.6 * modelScale
  const rearAxleHeight = frontTireRadius + modelLift
  const rearAxleZ = 1.5 * modelScale
  const frontWheel = $derived($motorcycleAsset?.scene.getObjectByName('Motorcycle_WheelFront'))
  const rearWheel = $derived($motorcycleAsset?.scene.getObjectByName('Motorcycle_WheelRear'))
  function parkedBikePose(heading: number) {
    const dx = Math.sin(heading) * rearAxleZ
    const dz = Math.cos(heading) * rearAxleZ
    const rear = downtown.pavementHeight(bike.x + dx, bike.z + dz, bike.y)
    const front = downtown.pavementHeight(bike.x - dx, bike.z - dz, bike.y)
    const angle = Math.atan2(front - rear - modelLift, rearAxleZ * 2)
    const height = rear + Math.sin(angle) * rearAxleZ - Math.cos(angle) * rearAxleHeight + rearTireRadius + 0.003
    return { height, angle }
  }

  const spawnPose = parkedBikePose(SPAWN_YAW)
  let parkedPose = spawnPose
  let wheelTravel = 0
  let bikePitch: Group | undefined = $state()
  let bikeModel: Group | undefined = $state()
  let riding = false
  const motorcycle = createMotorcycle(SPAWN_YAW)
  let callRemaining = 0
  let bikeArrival: {
    route: RoadPoint[]
    next: number
    smokeTimer: number
    skidSide: number
    live: boolean
    totalDistance: number
    traveled: number
    targetX: number
    targetZ: number
    repathTimer: number
    repathMisses: number
  } | undefined
  let curbHopCooldown = 0
  let bikeAirborne = false
  let bikeAirPitch = 0
  let lastMapX = Infinity
  let lastMapZ = Infinity
  let lastBearing = -1
  let lastBikeHud: { riding: boolean; nearby: boolean; canPark: boolean } | undefined
  let yaw = SPAWN_YAW
  let pitch = 0
  let lookSensitivityScale = 1
  let elapsed = 0
  let renderTime = 0
  let navigationTime = lowNavigationStep
  let enemyMapTime = 0
  let accumulator = 0
  let verticalSpeed = 0
  let grounded = false
  let wasGrounded = true
  let airTime = 0
  let peakDownSpeed = 0
  let jumpedInAir = false
  let stepDistance = 0
  let stance: PlayerStance = 'stand'
  let currentEyeOffset = eyeOffset
  let crouchDownAt = Infinity
  let crouchHoldTriggered = false
  let jumpsUsed = 0
  let jumpPresses = 0
  let flying = false
  let flyReadyAt = Infinity
  let lastFlyTap = -Infinity
  let camera: PerspectiveCamera | undefined = $state()
  // Debug tools. F9: free camera (player frozen; WASD move, Q/E down/up, Shift fast, Ctrl slow, mouse looks).
  // F10: cycle the time of day (day, dusk, night) so lights and interiors can be checked.
  let debugCam = $state(false)
  const timesOfDay: readonly TimeOfDay[] = ['day', 'dusk', 'night']
  let timeOfDay = $state<TimeOfDay>('night')

  // Moonlit by default: the moon is the key light and casts the shadows; F10 cycles to dusk and day.
  // Full quality renders through the post pass (bloom, ink outlines, colour grade); low performance renders directly.
  const atmosphere = createAtmosphere()
  const postFx = createPostFx(renderer)
  const removePerfProbe = installPerfProbe(renderer, threlteScene)
  // Snow falls harder, and grass clumps stand up through it, toward the high school (see snow-field.ts).
  const snowfall = createSnowfall()
  const grassTufts = createGrassTufts()
  threlteScene.fog = atmosphere.fog
  $effect(() => {
    const look = looks[timeOfDay]
    atmosphere.setLook(look, lowPerformance)
    postFx.setLook(look, atmosphere.fog.far)
    snowfall.setColor(look.flakes, 1)
    renderer.shadowMap.enabled = true
    if (lowPerformance) renderer.toneMappingExposure = look.exposure
    autoRender.set(lowPerformance)
    invalidate()
  })
  let atmosphereTime = 0
  let shadowScanClock = 0
  useTask((delta) => {
    const view = activeCamera.current as PerspectiveCamera
    atmosphereTime += delta
    atmosphere.update(view, atmosphereTime)
    snowfall.update(view, atmosphereTime, delta, renderer.domElement.height, view.fov)
    grassTufts.update(view, atmosphereTime, lowPerformance)
    shadowScanClock -= delta
    if (shadowScanClock <= 0) {
      // New chunks, houses, enemies and pickups stream in, so give anything new its shadows now and then.
      shadowScanClock = 0.5
      for (const root of [downtown.root, santaDelivery.root, lurkers.root, enemySystem.root, weaponSystem.pickupsRoot, bikeModel]) {
        // Only the town's props are judged by size; a character's small parts still cast with the rest of it.
        if (root) atmosphere.enableShadows(root, root === downtown.root)
      }
    }
  }, { autoInvalidate: false })
  useTask(() => {
    if (lowPerformance) return
    postFx.render(threlteScene, activeCamera.current, atmosphereTime)
  }, { stage: renderStage, autoInvalidate: false })
  onDestroy(() => {
    removePerfProbe()
    threlteScene.fog = null
    autoRender.set(true)
    atmosphere.dispose()
    postFx.dispose()
    snowfall.dispose()
    grassTufts.dispose()
  })
  const boundaryHandles = new Set<number>()
  const curbHandles = new Set<number>()
  const nonCrashHandles = new Set<number>()
  let lastBoundaryContact = -Infinity
  let boundaryNotice = false
  let rapierModule: typeof Rapier | undefined
  let physics: {
    world: Rapier.World
    player: Rapier.RigidBody
    controller: Rapier.KinematicCharacterController
    collider: Rapier.Collider
    bikeClearance: Rapier.Ball
  } | undefined

  onMount(() => {
    let disposed = false
    void import('@dimforge/rapier3d-compat').then(async ({ default: Rapier }) => {
      await Promise.all([Rapier.init(), motorcycleAsset.promise])
      if (disposed) return
      rapierModule = Rapier
      const world = new Rapier.World({ x: 0, y: -9.81, z: 0 })
      world.timestep = frameStep
      const terrain = terrainCollider()
      world.createCollider(Rapier.ColliderDesc.heightfield(
        terrain.rows, terrain.columns, terrain.heights, terrain.scale, Rapier.HeightFieldFlags.FIX_INTERNAL_EDGES,
      ).setTranslation(terrain.center.x, terrain.center.y, terrain.center.z))
      // Back up the heightfield with a solid floor.
      world.createCollider(new Rapier.ColliderDesc(new Rapier.HalfSpace(up))
        .setTranslation(0, ground.position[1] + ground.size[1] / 2, 0))
      for (const { x, y, z, halfLength, halfHeight, yaw } of levelBarriers) {
        const surface = world.createCollider(
          Rapier.ColliderDesc.cuboid(halfLength, halfHeight, 0.35).setTranslation(x, y, z)
            .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
        )
        boundaryHandles.add(surface.handle)
        nonCrashHandles.add(surface.handle)
      }
      for (const { vertices, indices } of downtown.collisions) {
        world.createCollider(Rapier.ColliderDesc.trimesh(vertices, indices, Rapier.TriMeshFlags.FIX_INTERNAL_EDGES))
      }
      for (const { vertices, indices } of downtown.curbCollisions) {
        const curbCollider = world.createCollider(
          Rapier.ColliderDesc.trimesh(vertices, indices, Rapier.TriMeshFlags.FIX_INTERNAL_EDGES),
        )
        curbHandles.add(curbCollider.handle)
        nonCrashHandles.add(curbCollider.handle)
      }
      downtown.collisions.length = 0
      downtown.curbCollisions.length = 0
      const [x, y, z] = PLAYER_SPAWN
      const player = world.createRigidBody(Rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z))
      const collider = world.createCollider(Rapier.ColliderDesc.capsule(0.48, 0.31), player)
      const controller = world.createCharacterController(0.02)
      controller.enableSnapToGround(0.4)
      controller.enableAutostep(STEP_UP_HEIGHT, STEP_UP_WIDTH, false)
      world.step()
      physics = { world, player, controller, collider, bikeClearance: new Rapier.Ball(0.48) }
      const manifest = generatePickupManifest(createPickupValidator(world, Rapier, downtown.pavementHeight, collider))
      weaponSystem.setWorldPickups(manifest.placements)
      onPickupManifest?.(manifest)
      onWeaponHud(weaponSystem.getHudSnapshot())
      onCombatHud(enemySystem.getHudSnapshot())
      onEnemyMarkers(enemySystem.getMapMarkers())
      onReady()
    }).catch(() => {
      if (!disposed) onError()
    })
    window.addEventListener('pagehide', weaponSystem.flushProgress)
    return () => {
      disposed = true
      window.removeEventListener('pagehide', weaponSystem.flushProgress)
      if (physics) {
        physics.world.removeCharacterController(physics.controller)
        physics.world.free()
        physics = undefined
      }
    }
  })

  $effect(() => {
    motorcycleAudio.setActive(active)
    if (!active) {
      clearControls()
      accumulator = 0
      renderTime = 0
      navigationTime = lowNavigationStep
    }
  })

  $effect(() => {
    const position = physics?.player.translation()
    downtown.updateVisibility(position?.x ?? PLAYER_SPAWN[0], position?.z ?? PLAYER_SPAWN[2], lowPerformance)
    invalidate()
  })

  $effect(() => {
    waypointTrail.setRoute(waypointRoute, waypoint)
    invalidate()
  })

  function setStance(next: PlayerStance) {
    if (stance === next) return
    stance = next
    onStance?.(next)
  }

  function unlockAllAudio() {
    motorcycleAudio.unlock()
    music.unlock()
    weaponAudio.unlock()
    playerAudio.unlock()
    racistAudio.unlock()
    santaDelivery.unlockAudio()
  }

  function clearControls() {
    keys.clear()
    jumpPresses = 0
    flyReadyAt = Infinity
    lastFlyTap = -Infinity
    crouchDownAt = Infinity
    crouchHoldTriggered = false
    weaponSystem.clearInputs()
    lookSensitivityScale = 1
    if (camera && Math.abs(camera.fov - 68) > 0.05) {
      camera.fov = 68
      camera.updateProjectionMatrix()
    }
    onWeaponHud(weaponSystem.getHudSnapshot())
  }

  function setFlying(enabled: boolean, controller: Rapier.KinematicCharacterController) {
    flying = enabled
    if (enabled) setStance('stand')
    verticalSpeed = 0
    grounded = false
    jumpsUsed = 0
    jumpPresses = 0
    flyReadyAt = Infinity
    lastFlyTap = -Infinity
    if (enabled) {
      finishBikeCall()
      controller.disableSnapToGround()
      controller.disableAutostep()
    } else {
      controller.enableSnapToGround(0.4)
      controller.enableAutostep(STEP_UP_HEIGHT, STEP_UP_WIDTH, false)
    }
    onFly(enabled)
  }

  export function prepareForReset() {
    weaponSystem.suspendSaving()
    window.removeEventListener('pagehide', weaponSystem.flushProgress)
  }

  export function travelTo({ x, z, yaw: heading }: TravelStop) {
    if (!physics) return
    const { player, controller, world } = physics
    finishBikeCall()
    if (riding) {
      riding = false
      weaponSystem.setRiding(false)
      motorcycleAudio.dismount()
      bikeAirborne = false
      bikeAirPitch = 0
      controller.enableSnapToGround(0.4)
      stopMotorcycle(motorcycle)
      parkedPose = parkedBikePose(motorcycle.yaw)
    }
    if (flying) setFlying(false, controller)
    setStance('stand')
    currentEyeOffset = eyeOffset
    clearControls()
    recovering = false
    launchVelocity.set(0, 0, 0)
    grounded = false
    verticalSpeed = 0
    jumpsUsed = 0
    nearMemory = undefined
    onNearMemory(undefined)
    if (boundaryNotice) {
      lastBoundaryContact = -Infinity
      boundaryNotice = false
      onBoundary(false)
    }
    yaw = heading
    pitch = 0
    const y = downtown.pavementHeight(x, z, terrainHeight(x, z)) + PLAYER_CLEARANCE
    player.setTranslation({ x, y, z }, true)
    player.setNextKinematicTranslation({ x, y, z })
    world.propagateModifiedBodyPositionsToColliders()
    camera?.position.set(x, y + eyeOffset, z)
    camera?.rotation.set(0, yaw, 0, 'YXZ')
    downtown.updateVisibility(x, z, lowPerformance)
    onNavigate(x, z, ((-heading * 180 / Math.PI) % 360 + 360) % 360)
    invalidate()
  }

  export function callMotorcycle() {
    if (!physics || riding || recovering || flying || callRemaining > 0 || bikeArrival) return false
    const position = physics.player.translation()
    const distance = Math.hypot(bike.x - position.x, bike.z - position.z)
    if (distance <= motorcycleStopDistance + 1.2) return false
    if (distance <= nearbyMotorcycleRange && startBikeArrival(position, true)) {
      return true
    }
    callRemaining = motorcycleCallDelay
    onBikeCall('Calling motorcycle…')
    return true
  }

  function finishBikeCall(message = '') {
    if (bikeArrival) {
      stopMotorcycle(motorcycle)
      parkedPose = parkedBikePose(motorcycle.yaw)
    }
    callRemaining = 0
    bikeArrival = undefined
    onBikeCall(message)
  }

  function makeBikeCrossCheck(roadLevel: number) {
    if (!physics) return () => false
    const { world, collider, bikeClearance } = physics
    return (from: RoadPoint, to: RoadPoint) => {
      const fromY = downtown.pavementHeight(from.x, from.z, roadLevel)
      const toY = downtown.pavementHeight(to.x, to.z, fromY)
      const hit = world.castShape(
        { x: from.x, y: fromY + 0.85, z: from.z }, { x: 0, y: 0, z: 0, w: 1 },
        { x: to.x - from.x, y: toY - fromY, z: to.z - from.z },
        bikeClearance, 0, 1, true, undefined, undefined, collider,
      )
      return hit === null
    }
  }

  function startBikeArrival(position: { x: number; y: number; z: number }, live = false) {
    if (!physics) return false
    const roadLevel = position.y - PLAYER_CLEARANCE
    const canCross = makeBikeCrossCheck(roadLevel)

    const route = live
      ? motorcycleDriveRoute(bike, position, canCross)
      : motorcycleApproach(position, yaw, canCross)

    if (route.length < 2) {
      if (!live) finishBikeCall('Get closer to a road to call the motorcycle')
      return false
    }

    const [start, next] = route
    const totalDistance = routeLength(route)
    if (live) {
      // Animate straight from the motorcycle's current parked position and heading without snapping.
      motorcycle.travelYaw = motorcycle.yaw
      motorcycle.speed = 3.2
      motorcycle.wheelie = 0
      motorcycle.lean = 0
      motorcycle.drift = 0
    } else {
      bike.set(start.x, downtown.pavementHeight(start.x, start.z, roadLevel), start.z)
      motorcycle.yaw = Math.atan2(start.x - next.x, start.z - next.z)
      stopMotorcycle(motorcycle)
      motorcycle.speed = 23
      motorcycle.wheelie = 0.54
      parkedPose = parkedBikePose(motorcycle.yaw)
    }
    const finalPrev = route[route.length - 2]
    const finalEnd = route[route.length - 1]
    const skidSide = Math.sign((finalEnd.x - finalPrev.x) * (position.z - finalPrev.z) - (finalEnd.z - finalPrev.z) * (position.x - finalPrev.x)) || 1
    bikeArrival = {
      route, next: 1, smokeTimer: 0, skidSide, live, totalDistance, traveled: 0,
      targetX: position.x, targetZ: position.z, repathTimer: 0.32, repathMisses: 0,
    }
    onBikeCall(live ? 'Motorcycle on the way…' : 'Motorcycle approaching…')
    return true
  }

  function rerouteBikeArrival(arrival: NonNullable<typeof bikeArrival>, position: { x: number; y: number; z: number }) {
    const canCross = makeBikeCrossCheck(position.y - PLAYER_CLEARANCE)
    const nextRoute = motorcycleDriveRoute(bike, position, canCross)
    if (nextRoute.length < 2) {
      arrival.repathMisses++
      return false
    }
    const finalPrev = nextRoute[nextRoute.length - 2]
    const finalEnd = nextRoute[nextRoute.length - 1]
    arrival.route = nextRoute
    arrival.next = 1
    arrival.totalDistance = Math.max(arrival.totalDistance, arrival.traveled + routeLength(nextRoute))
    arrival.skidSide = Math.sign((finalEnd.x - finalPrev.x) * (position.z - finalPrev.z) - (finalEnd.z - finalPrev.z) * (position.x - finalPrev.x)) || arrival.skidSide
    arrival.targetX = position.x
    arrival.targetZ = position.z
    arrival.repathMisses = 0
    return true
  }

  function updateBikeCall(position: { x: number; y: number; z: number }) {
    if (callRemaining > 0) {
      callRemaining = Math.max(0, callRemaining - frameStep)
      if (callRemaining < 1e-6) {
        callRemaining = 0
        startBikeArrival(position, false)
      }
    }
    const arrival = bikeArrival
    if (!arrival) return

    // Dynamically track the moving player while the motorcycle zooms toward you!
    arrival.repathTimer -= frameStep
    if (arrival.repathTimer <= 0) {
      arrival.repathTimer = 0.32
      const playerShift = Math.hypot(position.x - arrival.targetX, position.z - arrival.targetZ)
      const gapToBike = Math.hypot(position.x - bike.x, position.z - bike.z)
      if (playerShift >= 2.0 && gapToBike > motorcycleStopDistance + 1.2) {
        rerouteBikeArrival(arrival, position)
      }
    }

    let remaining = 0
    let from: RoadPoint = bike
    for (let i = arrival.next; i < arrival.route.length; i++) {
      const to = arrival.route[i]
      const stop = stopBeforePlayer(from, to, position)
      remaining += Math.hypot(to.x - from.x, to.z - from.z) * (stop ?? 1)
      if (stop !== undefined) break
      from = to
    }

    const driftZone = arrival.live ? Math.min(20, Math.max(6.5, arrival.totalDistance * 0.34)) : 22
    const maxCruise = arrival.live ? Math.min(24, Math.max(12.5, Math.sqrt(24 * arrival.totalDistance))) : 24
    const accelRate = arrival.live ? 14 : 5
    motorcycle.speed = Math.min(maxCruise, motorcycle.speed + accelRate * frameStep, Math.sqrt(26 * remaining))

    if (arrival.live) {
      const launchUp = MathUtils.smoothstep(arrival.traveled, 0.5, Math.min(7, Math.max(2.5, arrival.totalDistance * 0.22)))
      const beforeDrift = MathUtils.smoothstep(remaining, driftZone * 0.78, driftZone + Math.min(14, Math.max(4, arrival.totalDistance * 0.26)))
      const wheeliePeak = arrival.totalDistance >= 12 ? 0.52 : 0.38
      const wheelieTarget = wheeliePeak * launchUp * beforeDrift
      motorcycle.wheelie += (wheelieTarget - motorcycle.wheelie) * (1 - Math.exp(-10 * frameStep))
    } else {
      motorcycle.wheelie = 0.54 * MathUtils.smoothstep(remaining, 26, 48)
    }

    const slide = 1 - MathUtils.smoothstep(remaining, 2.5, driftZone)
    let travel = Math.min(remaining, motorcycle.speed * frameStep)
    const distanceThisFrame = travel
    while (travel > 0 && arrival.next < arrival.route.length) {
      const next = arrival.route[arrival.next]
      const dx = next.x - bike.x
      const dz = next.z - bike.z
      const length = Math.hypot(dx, dz)
      if (length <= travel) {
        bike.x = next.x
        bike.z = next.z
        travel -= length
        arrival.next++
      } else {
        bike.x += dx * travel / length
        bike.z += dz * travel / length
        travel = 0
      }
      if (length > 0) {
        const turn = Math.atan2(-dx, -dz) - motorcycle.travelYaw
        const turnBlend = arrival.live ? (arrival.traveled < 4 ? 0.14 : 0.22) : 0.27
        motorcycle.travelYaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * turnBlend
      }
    }
    arrival.traveled += distanceThisFrame
    motorcycle.yaw = motorcycle.travelYaw + arrival.skidSide * slide * 0.94
    motorcycle.lean = -arrival.skidSide * slide * 0.30 * MathUtils.smoothstep(remaining, 0, 3.5)
    if (distanceThisFrame > 0) {
      wheelTravel -= distanceThisFrame * (1 - 0.65 * slide)
      bike.y = downtown.pavementHeight(bike.x, bike.z, bike.y)
      parkedPose = parkedBikePose(motorcycle.yaw)
      // Any racist in the zooming motorcycle's path gets flattened!
      const roadkills = enemySystem.sweepMotorcycleKill(
        bike.x, bike.y, bike.z,
        -Math.sin(motorcycle.travelYaw), -Math.cos(motorcycle.travelYaw),
        motorcycle.speed, position,
      )
      if (roadkills > 0) {
        tireSmoke.emit(bike.x, bike.y + 0.25, bike.z, motorcycle.travelYaw, 0.85)
      }
      if (slide > 0.08 && motorcycle.speed > 0.5) {
        arrival.smokeTimer -= frameStep
        if (arrival.smokeTimer <= 0) {
          arrival.smokeTimer += 0.065
          const rearX = Math.sin(motorcycle.yaw) * rearAxleZ
          const rearZ = Math.cos(motorcycle.yaw) * rearAxleZ
          tireSmoke.emit(bike.x + rearX, bike.y + 0.11, bike.z + rearZ, motorcycle.travelYaw, 0.88 * slide)
          tireSmoke.emit(bike.x - rearX, bike.y + 0.1, bike.z - rearZ, motorcycle.travelYaw, 0.45 * slide)
        }
      }
    }
    if (remaining <= distanceThisFrame + 1e-6) {
      const gap = Math.hypot(position.x - bike.x, position.z - bike.z)
      if (gap > motorcycleStopDistance + 1.8 && arrival.repathMisses < 4 && rerouteBikeArrival(arrival, position)) {
        return
      }
      finishBikeCall(gap > 5.5 ? 'Motorcycle parked by the road' : '')
    }
  }

  // Real light from lit rooms: a fixed pool of point lights moves to the lit ceiling fixtures nearest the camera
  // (a fixed count keeps shaders from recompiling). Brighter at night, faint in daylight.
  const roomLightPool = Array.from({ length: 10 }, () => new PointLight('#ffcf8a', 0, 16, 2))
  let roomLightClock = 0
  function updateRoomLights(delta: number, x: number, y: number, z: number) {
    roomLightClock -= delta
    if (roomLightClock > 0) return
    roomLightClock = 0.2
    const near: { d: number; p: [number, number, number] }[] = []
    for (const p of downtown.roomLights) {
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2
      if (d < 26 * 26) near.push({ d, p })
    }
    near.sort((a, b) => a.d - b.d)
    const intensity = 16 * looks[timeOfDay].roomLights
    roomLightPool.forEach((light, i) => {
      const hit = near[i]
      if (hit) light.position.set(...hit.p)
      light.intensity = hit ? intensity : 0
    })
    invalidate()
  }

  // Dev only: window.__game.tp(x, z, yaw, heightAboveGround) drops the free camera anywhere.
  if (import.meta.env.DEV) {
    ;(window as any).__game = {
      tp(x: number, z: number, yaw0 = 0, height = 1.6) {
        if (!camera) return
        debugCam = true
        yaw = yaw0
        pitch = 0
        camera.position.set(x, downtown.pavementHeight(x, z, 0) + height, z)
        downtown.updateVisibility(x, z, lowPerformance)
        invalidate()
      },
      lights: () => ({ cam: camera?.position.toArray().map((v) => +v.toFixed(1)), active, all: downtown.roomLights.map((p) => p.map((v) => +v.toFixed(1))), total: downtown.roomLights.length, pool: roomLightPool.map((l) => [+l.intensity.toFixed(1), ...l.position.toArray().map((v) => +v.toFixed(1))]) }),
      night() { timeOfDay = 'night'; roomLightClock = 0; invalidate() },
      parts: () => ({ grassTufts, snowfall, atmosphere }),
      // Tune a look live: __game.look('night', { hemiIntensity: 1 }) re-applies it with the overrides.
      look(time: TimeOfDay, patch: Partial<(typeof looks)[TimeOfDay]> = {}) {
        Object.assign(looks[time], patch)
        const look = looks[time]
        timeOfDay = time
        atmosphere.setLook(look, lowPerformance)
        postFx.setLook(look, atmosphere.fog.far)
        snowfall.setColor(look.flakes, 1)
        roomLightClock = 0
        invalidate()
      },
    }
  }

  // Houses: each one built near you adds its walls, floors and door frames to physics; doors open with E.
  function doorCollider(door: Door) {
    if (!physics || !rapierModule) return undefined
    return physics.world.createCollider(rapierModule.ColliderDesc.trimesh(door.collision.vertices, door.collision.indices))
  }
  function addKitColliders() {
    if (!physics || !rapierModule) return
    for (const { collision, doors } of downtown.kitQueue.splice(0)) {
      physics.world.createCollider(rapierModule.ColliderDesc.trimesh(collision.vertices, collision.indices, rapierModule.TriMeshFlags.FIX_INTERNAL_EDGES))
      for (const door of doors) door.collider = doorCollider(door)
    }
  }
  function nearestDoor() {
    if (!physics) return undefined
    const p = physics.player.translation()
    let best: (typeof downtown.doors)[number] | undefined
    let bestDistance = 2.6
    for (const door of downtown.doors) {
      const d = Math.hypot(door.pivot.x - p.x, door.pivot.z - p.z)
      if (d < bestDistance && Math.abs(door.pivot.y + 1 - p.y) < 2.5) { best = door; bestDistance = d }
    }
    return best
  }
  let lastDoorLabel: string | undefined
  /** Keeps the "E to open" prompt in step with the door in reach. */
  function updateDoorPrompt() {
    const door = !riding && !flying && !recovering ? nearestDoor() : undefined
    const label = door ? (door.open ? 'Close door' : 'Open door') : undefined
    if (label === lastDoorLabel) return
    lastDoorLabel = label
    onNearDoor(label)
  }
  function toggleNearestDoor(): boolean {
    const best = nearestDoor()
    if (!physics || !best) return false
    best.open = !best.open
    if (best.open && best.collider) {
      physics.world.removeCollider(best.collider as Rapier.Collider, true)
      best.collider = undefined
    }
    invalidate()
    return true
  }
  function updateDoors(delta: number) {
    if (!physics) return
    const { closed, moving } = downtown.animateDoors(delta)
    const p = physics.player.translation()
    for (const door of closed) {
      // Do not shut a door on the player: it swings back open instead.
      if (Math.hypot(door.pivot.x - p.x, door.pivot.z - p.z) < 1.4 && Math.abs(door.pivot.y + 1 - p.y) < 2.5) { door.open = true; continue }
      door.collider = doorCollider(door)
    }
    if (moving) invalidate()
  }

  /** E: the one interaction key. Riding it parks; on foot it takes a cassette, a pickup, a door or the motorcycle, in that order. */
  function interact() {
    if (!physics) return
    const position = physics.player.translation()
    if (riding) {
      if (Math.abs(motorcycle.speed) < parkSpeed) {
        riding = false
        weaponSystem.setRiding(false)
        motorcycleAudio.dismount()
        bikeAirborne = false
        bikeAirPitch = 0
        physics.controller.enableSnapToGround(0.4)
        stopMotorcycle(motorcycle)
        parkedPose = parkedBikePose(motorcycle.yaw)
      }
      return
    }
    if (flying) return
    if (nearMemory && !collectedMemoryIds.includes(nearMemory.id)) {
      onCollect(nearMemory)
      return
    }
    if (weaponSystem.tryInteractPickup(position, physics.world, physics.collider, rapierModule)) return
    if (toggleNearestDoor()) return
    if (!bikeArrival && Math.hypot(position.x - bike.x, position.z - bike.z) <= 5.5) {
        finishBikeCall()
        setStance('stand')
        riding = true
        weaponSystem.setRiding(true)
        motorcycleAudio.mount()
        bikeAirborne = false
        bikeAirPitch = 0
        curbHopCooldown = 0
        yaw = motorcycle.yaw
        pitch = 0
        verticalSpeed = 0
        grounded = false
        jumpsUsed = 0
        jumpPresses = 0
        flyReadyAt = Infinity
        physics.player.setTranslation({ x: bike.x, y: bike.y + PLAYER_CLEARANCE, z: bike.z }, true)
    }
  }

  function keyDown(event: KeyboardEvent) {
    if (!active) return
    unlockAllAudio()
    if (controls.has(event.code) || event.code === 'KeyC') {
      event.preventDefault()
      keys.add(event.code)
    }
    if (event.code === 'F9' && !event.repeat) {
      event.preventDefault()
      debugCam = !debugCam
      keys.clear()
      invalidate()
      return
    }
    if (event.code === 'F10' && !event.repeat) {
      event.preventDefault()
      timeOfDay = timesOfDay[(timesOfDay.indexOf(timeOfDay) + 1) % timesOfDay.length]
      roomLightClock = 0
      invalidate()
      return
    }
    if (debugCam) {
      if (['KeyQ', 'KeyE', 'ControlLeft'].includes(event.code)) { event.preventDefault(); keys.add(event.code) }
      return
    }
    if (recovering) return
    if (event.code === 'KeyM' && !event.repeat) callMotorcycle()
    if (event.code === 'KeyL' && !event.repeat && riding) instruments.toggleHeadlight()
    if (event.code === 'KeyC' && !event.repeat && !riding && !flying) {
      crouchDownAt = performance.now()
      crouchHoldTriggered = false
    }
    if (event.code === 'Space' && !event.repeat && !riding) {
      const now = performance.now()
      if (flying && physics) {
        if (now - lastFlyTap <= flyCancelTapMs) setFlying(false, physics.controller)
        else lastFlyTap = now
      } else if (stance === 'prone') {
        // Pressing Space while prone stands you back up cleanly
        setStance('stand')
      } else {
        if (stance === 'crouch') setStance('stand')
        flyReadyAt = now + flyHoldMs
        jumpPresses = Math.min(jumpPresses + 1, 2)
      }
    }
    if (event.code === 'KeyE' && !event.repeat) interact()
    if (!flying && !event.repeat) {
      if (event.code === 'KeyH') weaponSystem.useHealthPotion()
      else if (event.code === 'KeyR') weaponSystem.startReload()
      else if (event.code === 'KeyQ') weaponSystem.quickSwap()
      else if (event.code === 'Digit0') weaponSystem.equipSlot(0)
      else if (event.code === 'Digit1') weaponSystem.equipSlot(1)
      else if (event.code === 'Digit2') weaponSystem.equipSlot(2)
      else if (event.code === 'Digit3') weaponSystem.equipSlot(3)
      else if (event.code === 'Digit4') weaponSystem.equipSlot(4)
      else if (event.code === 'Digit5') weaponSystem.equipSlot(5)
      else if (event.code === 'Digit6') weaponSystem.equipSlot(6)
      else if (event.code === 'Digit7') weaponSystem.equipSlot(7)
    }
  }

  function keyUp(event: KeyboardEvent) {
    keys.delete(event.code)
    if (event.code === 'KeyC') {
      if (active && !crouchHoldTriggered && !riding && !flying && !recovering && crouchDownAt < Infinity) {
        if (stance === 'stand') setStance('crouch')
        else setStance('stand')
      }
      crouchDownAt = Infinity
      crouchHoldTriggered = false
    }
  }

  function mouseDown(event: MouseEvent) {
    if (!active || recovering || flying || debugCam) return
    unlockAllAudio()
    if (event.button === 0) weaponSystem.setLeftMouse(true)
    else if (event.button === 2) weaponSystem.setRightMouse(true)
  }

  function mouseUp(event: MouseEvent) {
    if (event.button === 0) weaponSystem.setLeftMouse(false)
    else if (event.button === 2) weaponSystem.setRightMouse(false)
  }

  function mouseWheel(event: WheelEvent) {
    if (!active || recovering || flying) return
    if (Math.abs(event.deltaY) >= 4) {
      weaponSystem.cycleWeapon(event.deltaY > 0 ? 1 : -1)
    }
  }

  function contextMenu(event: MouseEvent) {
    if (active) event.preventDefault()
  }

  function look(event: MouseEvent) {
    if (!active) return
    const sensitivity = 0.002 * lookSensitivityScale
    yaw -= event.movementX * sensitivity
    pitch = Math.max(-1.48, Math.min(1.48, pitch - event.movementY * sensitivity))
  }

  function hasLurkerSightLine(origin: Vector3, x: number, y: number, z: number) {
    if (!rapierModule || !physics) return false
    const direction = new Vector3(x, y, z).sub(origin)
    const distance = direction.length()
    if (distance < 0.01) return true
    const ray = new rapierModule.Ray(origin, direction.divideScalar(distance))
    return !physics.world.castRay(ray, distance, true, undefined, undefined, physics.collider)
  }

  function playCutscene(view: PerspectiveCamera, shots: readonly MemoryShot[], delta: number) {
    if (!cameraBeforeCutscene) {
      cameraBeforeCutscene = view.clone()
      cutsceneShot = 0
      cutsceneShotTime = 0
    }
    // Keep the dialogue readable even if loading a new view stalls a frame.
    cutsceneShotTime += Math.min(delta, 0.1)
    if (cutsceneShotTime >= shots[cutsceneShot].seconds) {
      if (cutsceneShot === shots.length - 1) {
        onCutsceneEnd()
        return
      }
      cutsceneShotTime -= shots[cutsceneShot].seconds
      cutsceneShot++
      onCutsceneShot(cutsceneShot)
    }
    const shot = shots[cutsceneShot]
    if (memoryDoor) {
      memoryDoor.visible = !!shot.doorAngle
      memoryDoor.rotation.y = shot.doorAngle?.(cutsceneShotTime) ?? 0
    }
    const progress = MathUtils.smoothstep(cutsceneShotTime, 0, shot.seconds)
    view.position.fromArray(shot.from)
    if (shot.to && !reducedMotion) view.position.lerp(shotEnd.fromArray(shot.to), progress)
    view.lookAt(...shot.focus)
    if (view.fov !== shot.fov) {
      view.fov = shot.fov
      view.updateProjectionMatrix()
    }
    downtown.updateVisibility(view.position.x, view.position.z, lowPerformance)
    invalidate()
  }

  useTask((delta) => {
    if (cutscene && camera) {
      playCutscene(camera, cutscene, delta)
      return
    }
    if (cameraBeforeCutscene && camera) {
      camera.position.copy(cameraBeforeCutscene.position)
      camera.quaternion.copy(cameraBeforeCutscene.quaternion)
      camera.fov = cameraBeforeCutscene.fov
      camera.updateProjectionMatrix()
      cameraBeforeCutscene = undefined
      downtown.updateVisibility(camera.position.x, camera.position.z, lowPerformance)
      invalidate()
    }
    if (lowPerformance && !active) return
    elapsed += delta
    music.update(delta, { riding, inCombat: enemySystem.isInCombat(), active })
    waypointTrail.update(elapsed, lowPerformance)
    for (const { group, position } of tapes) {
      if (!group) continue
      group.position.y = position.y + Math.sin(elapsed * 2.5) * 0.15
      group.rotation.y = elapsed * 1.2
    }
    if (!active || !physics || !camera) return
    addKitColliders()
    updateDoors(delta)
    updateRoomLights(delta, camera.position.x, camera.position.y, camera.position.z)

    if (debugCam) {
      const step = Math.min(delta, 0.1)
      const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 60 : keys.has('ControlLeft') ? 1.5 : 12) * step
      const ahead = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
      const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
      const rise = Number(keys.has('KeyE')) - Number(keys.has('KeyQ'))
      cameraForward.set(0, 0, -1).applyEuler(camera.rotation)
      camera.position.addScaledVector(cameraForward, ahead * speed)
      camera.position.x += Math.cos(yaw) * side * speed
      camera.position.z -= Math.sin(yaw) * side * speed
      camera.position.y += rise * speed
      camera.rotation.set(pitch, yaw, 0, 'YXZ')
      downtown.updateVisibility(camera.position.x, camera.position.z, lowPerformance)
      invalidate()
      return
    }

    const { controller, player, collider, world } = physics
    const accelerate = keys.has('KeyW')
    const reverse = keys.has('KeyS')
    const forward = Number(accelerate) - Number(reverse)
    const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight')
    const rideInput = {
      throttle: reverse ? -1 : Number(accelerate || shiftHeld),
      steer: Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      braking: keys.has('Space'),
      boost: shiftHeld,
    }
    accumulator += Math.min(delta, 0.1)
    while (accumulator >= frameStep) {
      if (keys.has('Space') && performance.now() >= flyReadyAt) {
        setFlying(true, controller)
      }
      if (keys.has('KeyC') && !crouchHoldTriggered && !riding && !flying && !recovering && performance.now() >= crouchDownAt + crouchHoldMs) {
        crouchHoldTriggered = true
        setStance('prone')
      }
      if (riding) {
        yaw += updateMotorcycle(motorcycle, rideInput, frameStep)
        direction.set(0, 0, -motorcycle.speed * frameStep).applyAxisAngle(up, motorcycle.travelYaw)
      } else if (recovering) {
        direction.copy(launchVelocity).multiplyScalar(frameStep)
      } else if (flying) {
        const distance = forward * flySpeed * frameStep
        direction.set(0, Math.sin(pitch) * distance, -Math.cos(pitch) * distance).applyAxisAngle(up, yaw)
      } else {
        direction.set(rideInput.steer, 0, -forward).normalize().applyAxisAngle(up, yaw)
        const footSpeed = stance === 'prone'
          ? proneSpeed
          : stance === 'crouch'
            ? (shiftHeld ? crouchSprintSpeed : crouchSpeed)
            : (shiftHeld ? sprintSpeed : moveSpeed)
        direction.multiplyScalar(footSpeed * frameStep)
        if (jumpPresses > 0) {
          jumpPresses--
          if (grounded || jumpsUsed === 1) {
            // Double jump reaches higher so the player can leap onto 1-story gray houses.
            const impulse = jumpsUsed === 1 ? doubleJumpSpeed : jumpSpeed
            verticalSpeed = impulse * weaponSystem.getJumpMultiplier()
            jumpsUsed++
            jumpedInAir = true
          }
        }
      }
      if (!flying) verticalSpeed = Math.max(-30, verticalSpeed - 9.81 * frameStep)
      const position = player.translation()
      // On foot the player steps up porches; the motorcycle keeps its old, lower step so curbs still make it hop.
      if (!flying) controller.enableAutostep(riding ? BIKE_STEP_HEIGHT : STEP_UP_HEIGHT, STEP_UP_WIDTH, false)
      controller.computeColliderMovement(collider, {
        x: direction.x, y: flying ? Math.min(direction.y, flightCeiling - position.y) : verticalSpeed * frameStep, z: direction.z,
      })
      const movement = controller.computedMovement()
      let atBoundary = false
      for (let index = 0; index < controller.numComputedCollisions(); index++) {
        const handle = controller.computedCollision(index)?.collider?.handle
        if (handle !== undefined && boundaryHandles.has(handle)) {
          atBoundary = true
          break
        }
      }
      if (atBoundary && elapsed - lastBoundaryContact >= 7) lastBoundaryContact = elapsed
      const showBoundaryNotice = elapsed - lastBoundaryContact < 2.75
      if (showBoundaryNotice !== boundaryNotice) {
        boundaryNotice = showBoundaryNotice
        onBoundary(showBoundaryNotice)
      }
      grounded = !flying && verticalSpeed <= 0 && controller.computedGrounded()
      if (!riding && !flying && !recovering) {
        if (grounded) {
          if (!wasGrounded && (jumpedInAir || airTime > 0.22 || peakDownSpeed > 3.2)) {
            playerAudio.playJumpLand(peakDownSpeed)
          }
          airTime = 0
          peakDownSpeed = 0
          jumpedInAir = false
          const stepMove = Math.hypot(movement.x, movement.z)
          if (stepMove > 0.002) {
            stepDistance += stepMove
            const stride = stance === 'prone'
              ? 0.95
              : stance === 'crouch'
                ? 1.35
                : (shiftHeld ? 2.25 : 1.75)
            if (stepDistance >= stride) {
              stepDistance %= stride
              playerAudio.playFootstep(stance, shiftHeld && stance === 'stand')
            }
          } else {
            stepDistance = Math.min(stepDistance, 0.55)
          }
        } else {
          airTime += frameStep
          if (verticalSpeed < 0) peakDownSpeed = Math.max(peakDownSpeed, -verticalSpeed)
        }
        wasGrounded = grounded
      } else {
        wasGrounded = grounded
        airTime = 0
        peakDownSpeed = 0
        jumpedInAir = false
      }
      if (grounded) {
        verticalSpeed = 0
        jumpsUsed = 0
      } else if (verticalSpeed > 0 && movement.y <= 0) {
        verticalSpeed = 0
      }
      if (riding) {
        curbHopCooldown = Math.max(0, curbHopCooldown - frameStep)
        wheelTravel -= Math.sign(motorcycle.speed) * Math.hypot(movement.x, movement.z)
        const curbHit = findCurbHit(controller, direction, curbHandles)
        const wall = findCrashImpact(controller, direction, frameStep, nonCrashHandles)
        if (wall) {
          verticalSpeed = launchRider(launchVelocity, direction, wall.normal1, frameStep)
          recovering = true
          riding = false
          weaponSystem.setRiding(false)
          motorcycleAudio.dismount()
          bikeAirborne = false
          bikeAirPitch = 0
          controller.enableSnapToGround(0.4)
          bike.set(position.x + movement.x, position.y + movement.y - PLAYER_CLEARANCE, position.z + movement.z)
          stopMotorcycle(motorcycle)
          parkedPose = parkedBikePose(motorcycle.yaw)
        } else if (curbHit && curbHopCooldown <= 0 && Math.abs(motorcycle.speed) >= 5.5 && grounded) {
          // Curbs kick the motorcycle into a playful, slightly unpredictable air hop instead of crashing.
          const speedFactor = Math.min(1, (Math.abs(motorcycle.speed) - 5) / 26)
          const surprise = 0.8 + Math.random() * 0.55
          verticalSpeed = Math.min(7.2, (2.75 + speedFactor * 3.45) * surprise)
          grounded = false
          bikeAirborne = true
          curbHopCooldown = 0.55
          controller.disableSnapToGround()
          motorcycle.wheelie = Math.min(0.52, motorcycle.wheelie + 0.18 + 0.24 * speedFactor)
          motorcycle.lean = MathUtils.clamp(
            motorcycle.lean + (Math.random() - 0.5) * (0.28 * speedFactor + 0.08), -0.68, 0.68,
          )
          const rearX = Math.sin(motorcycle.yaw) * rearAxleZ
          const rearZ = Math.cos(motorcycle.yaw) * rearAxleZ
          tireSmoke.emit(position.x + rearX, position.y - PLAYER_CLEARANCE + 0.14, position.z + rearZ, motorcycle.travelYaw, 0.45)
        } else if (atBoundary || (!curbHit && Math.hypot(movement.x, movement.z) < direction.length() * 0.55)) {
          stopMotorcycle(motorcycle)
        }
        if (bikeAirborne && grounded) {
          bikeAirborne = false
          controller.enableSnapToGround(0.4)
          const rearX = Math.sin(motorcycle.yaw) * rearAxleZ
          const rearZ = Math.cos(motorcycle.yaw) * rearAxleZ
          const groundY = position.y - PLAYER_CLEARANCE + 0.1
          tireSmoke.emit(position.x + rearX, groundY, position.z + rearZ, motorcycle.travelYaw, 0.55)
          tireSmoke.emit(position.x - rearX, groundY, position.z - rearZ, motorcycle.travelYaw, 0.35)
        }
        const airPitchTarget = !grounded ? MathUtils.clamp(verticalSpeed * 0.045, -0.16, 0.26) : 0
        bikeAirPitch += (airPitchTarget - bikeAirPitch) * (1 - Math.exp(-10 * frameStep))
      } else if (recovering) {
        const wall = findWallImpact(controller, direction)
        if (wall) {
          movement.x = wall.translationDeltaApplied.x
          movement.z = wall.translationDeltaApplied.z
          launchVelocity.set(0, 0, 0)
        } else {
          const speed = launchVelocity.length()
          const drag = grounded ? 23 : 7
          if (speed <= drag * frameStep) launchVelocity.set(0, 0, 0)
          else launchVelocity.multiplyScalar(1 - drag * frameStep / speed)
        }
        recovering = !grounded || launchVelocity.lengthSq() > 0
      }
      player.setNextKinematicTranslation({
        x: position.x + movement.x, y: position.y + movement.y, z: position.z + movement.z,
      })
      world.step()
      tireSmoke.update(frameStep)
      updateBikeCall(player.translation())
      accumulator -= frameStep
    }

    const position = player.translation()
    const targetEyeOffset = riding
      ? eyeOffset - 0.10
      : flying
        ? eyeOffset
        : stance === 'prone'
          ? proneEyeOffset
          : stance === 'crouch'
            ? crouchEyeOffset
            : eyeOffset
    const clampedDelta = Math.min(delta, 0.1)
    currentEyeOffset += (targetEyeOffset - currentEyeOffset) * (1 - Math.exp(-12 * clampedDelta))
    camera.position.set(position.x, position.y + currentEyeOffset, position.z)
    if (riding) {
      cockpitOffset.set(-Math.sin(motorcycle.lean) * 0.26, motorcycle.wheelie * 0.35, 0.58).applyAxisAngle(up, motorcycle.yaw)
      camera.position.add(cockpitOffset)
    }
    camera.rotation.set(pitch + (riding ? motorcycle.wheelie * 0.22 + bikeAirPitch * 0.55 : 0), yaw, riding ? motorcycle.lean * 0.34 : 0, 'YXZ')
    const movingOnFoot = !riding && !flying && !recovering && (keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD'))
    const moveSpeedRatio = movingOnFoot
      ? (stance === 'prone' ? 0.28 : stance === 'crouch' ? 0.42 : shiftHeld ? 1 : 0.58)
      : 0
    const weaponStep = weaponSystem.update(
      clampedDelta, elapsed, camera, position, moveSpeedRatio,
      active, riding, flying, lowPerformance, world, collider, rapierModule, stance,
    )
    if (weaponStep.recoilDeltaPitch !== 0 || weaponStep.recoilDeltaYaw !== 0 || weaponStep.shakeOffsetX !== 0 || weaponStep.shakeOffsetY !== 0) {
      pitch = Math.max(-1.48, Math.min(1.48, pitch + weaponStep.recoilDeltaPitch))
      yaw += weaponStep.recoilDeltaYaw
      camera.rotation.set(
        pitch + weaponStep.shakeOffsetY + (riding ? motorcycle.wheelie * 0.22 + bikeAirPitch * 0.55 : 0),
        yaw + weaponStep.shakeOffsetX,
        riding ? motorcycle.lean * 0.34 : 0,
        'YXZ',
      )
      weaponSystem.viewmodelRoot.quaternion.copy(camera.quaternion)
    }
    lookSensitivityScale = weaponStep.sensitivityScale
    if (Math.abs(camera.fov - weaponStep.fov) > 0.05) {
      camera.fov = weaponStep.fov
      camera.updateProjectionMatrix()
    }
    if (weaponStep.hudDirty) {
      onWeaponHud(weaponSystem.getHudSnapshot())
    }
    cameraForward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    cameraUp.set(0, 1, 0).applyQuaternion(camera.quaternion)
    audioBank.updateListener(camera.position, cameraForward, cameraUp)
    santaDelivery.update(delta, camera)
    lurkers.update(clampedDelta, camera)
    const combatStep = enemySystem.update(
      clampedDelta, elapsed, position, cameraForward,
      riding, motorcycle.speed, active, lowPerformance, world, collider, rapierModule,
      camera.position.y, stance,
    )
    if (combatStep.hudDirty) {
      onCombatHud(enemySystem.getHudSnapshot())
      onEnemyMarkers(enemySystem.getMapMarkers())
    }
    enemyMapTime += delta
    if (enemyMapTime >= 0.14) {
      enemyMapTime = 0
      onEnemyMarkers(enemySystem.getMapMarkers())
    }
    downtown.updateVisibility(position.x, position.z, lowPerformance)
    navigationTime += delta
    if (!lowPerformance || navigationTime >= lowNavigationStep) {
      navigationTime = 0
      const bearing = ((-yaw * 180 / Math.PI) % 360 + 360) % 360
      if (Math.abs(bearing - lastBearing) >= 0.5 || Math.hypot(position.x - lastMapX, position.z - lastMapZ) >= 0.35) {
        lastMapX = position.x
        lastMapZ = position.z
        lastBearing = bearing
        onNavigate(position.x, position.z, bearing)
      }
    }
    if (riding) bike.set(position.x, position.y - PLAYER_CLEARANCE, position.z)
    if (bikeModel) {
      bikeModel.position.set(bike.x, riding ? bike.y : parkedPose.height, bike.z)
      bikeModel.rotation.set(riding ? bikeAirPitch : parkedPose.angle, motorcycle.yaw, motorcycle.lean, 'YXZ')
    }
    if (bikePitch) bikePitch.rotation.x = motorcycle.wheelie
    if (frontWheel) frontWheel.rotation.x = wheelTravel / frontTireRadius
    if (rearWheel) rearWheel.rotation.x = wheelTravel / rearTireRadius
    instruments.setSpeed(motorcycle.speed)
    motorcycleAudio.update(Math.min(delta, 0.1), {
      riding,
      approaching: Boolean(bikeArrival),
      position: { x: bike.x, y: bike.y + 0.6, z: bike.z },
      speed: motorcycle.speed,
      throttle: rideInput.throttle,
      braking: rideInput.braking,
      boost: rideInput.boost,
    })
    const nearby = !recovering && !flying && !bikeArrival && Math.hypot(position.x - bike.x, position.z - bike.z) <= 5.5
    const canPark = riding && Math.abs(motorcycle.speed) < parkSpeed
    if (!lastBikeHud || lastBikeHud.riding !== riding || lastBikeHud.nearby !== nearby || lastBikeHud.canPark !== canPark) {
      lastBikeHud = { riding, nearby, canPark }
      onBike(riding, nearby, canPark)
    }

    updateDoorPrompt()
    let closestMemory: Memory | undefined
    let maxTapeDistance = 2.25
    if (!recovering && !riding && !flying && rapierModule) {
      for (const tape of tapes) {
        if (collectedMemoryIds.includes(tape.memory.id)) continue
        tapeDirection.subVectors(tape.position, camera.position)
        const distance = tapeDirection.length()
        if (distance >= maxTapeDistance) continue
        tapeDirection.normalize()
        const ray = new rapierModule.Ray(camera.position, tapeDirection)
        if (world.castRay(ray, distance, true, undefined, undefined, collider)) continue
        closestMemory = tape.memory
        maxTapeDistance = distance
      }
    }
    if (nearMemory !== closestMemory) {
      nearMemory = closestMemory
      onNearMemory(closestMemory)
    }
    if (lowPerformance) {
      renderTime += delta
      // Carry fractional time across frames so high-refresh displays can also target 30 fps.
      if (renderTime + 0.001 >= lowRenderStep) {
        renderTime = Math.max(0, renderTime - lowRenderStep) % lowRenderStep
        invalidate()
      }
    }
  }, { autoInvalidate: false })
</script>

<svelte:document
  onkeydown={keyDown}
  onkeyup={keyUp}
  onmousemove={look}
  onmousedown={mouseDown}
  onmouseup={mouseUp}
  onwheel={mouseWheel}
  oncontextmenu={contextMenu}
/>
<svelte:window onblur={clearControls} />

<T.PerspectiveCamera makeDefault bind:ref={camera} fov={68} near={0.04} far={lowPerformance ? 650 : 2850} rotation={[0, SPAWN_YAW, 0]} position={[PLAYER_SPAWN[0], PLAYER_SPAWN[1] + eyeOffset, PLAYER_SPAWN[2]]} />
<T is={atmosphere.sky} dispose={false} />
<T is={snowfall.root} dispose={false} />
<T is={grassTufts.root} dispose={false} />
{#each roomLightPool as light, i (i)}
  <T is={light} />
{/each}
<T is={atmosphere.hemi} dispose={false} />
<T is={atmosphere.key} dispose={false} />
<T is={atmosphere.target} dispose={false} />

<Block {...ground} color={palette.ground} />
<T is={downtown.root} dispose={false} />
{#if cutscene}
  <T.Group bind:ref={memoryDoor} position={memoryDoorHinge} visible={false}>
    <Block position={[0, 1.01, 0.657]} size={[0.046, 2.02, 1.31]} color="#957a5e" />
    <Block position={[0.034, 0.88, 1.195]} size={[0.065, 0.065, 0.065]} color="#a99a6b" />
  </T.Group>
{/if}
<T.Group visible={!cutscene}>
  <T is={santaDelivery.root} dispose={false} />
  <T is={lurkers.root} dispose={false} />
  <T is={tireSmoke.root} dispose={false} />
  <T is={waypointTrail.root} dispose={false} />
  <T is={weaponSystem.pickupsRoot} dispose={false} />
  <T is={weaponSystem.viewmodelRoot} dispose={false} />
  <T is={weaponSystem.effectsRoot} dispose={false} />
  <T is={enemySystem.root} dispose={false} />
  <T is={enemySystem.effectsRoot} dispose={false} />

  <T.Group bind:ref={bikeModel} position={[BIKE_SPAWN[0], spawnPose.height, BIKE_SPAWN[2]]} rotation={[spawnPose.angle, SPAWN_YAW, 0, 'YXZ']}>
    <T.Group bind:ref={bikePitch} position={[0, rearAxleHeight, rearAxleZ]}>
      <T.Group position={[0, -rearAxleHeight, -rearAxleZ]}>
        {#if $motorcycleAsset}
          <T.Group scale={modelScale} position={[0, modelLift, 0]}>
            <T is={$motorcycleAsset.scene} dispose={false} />
          </T.Group>
        {/if}
      </T.Group>
    </T.Group>
  </T.Group>

  {#each tapes as tape (tape.memory.id)}
    {#if !collectedMemoryIds.includes(tape.memory.id)}
      <T.Group bind:ref={() => tape.group, (group) => { tape.group = group }} position={tape.memory.position}>
        <Block position={[0, 0, 0]} size={[0.64, 0.4, 0.15]} color={palette.cassette} glow />
        <Block position={[0, 0.05, 0.08]} size={[0.49, 0.1, 0.025]} color={palette.rubber} />
        {#each [-0.15, 0.15] as x (x)}
          <Block position={[x, 0.05, 0.101]} size={[0.075, 0.075, 0.02]} color={palette.glow} />
        {/each}
        {#if !lowPerformance}
          <T.PointLight color={palette.cassette} intensity={2.5} distance={4} />
        {/if}
      </T.Group>
    {/if}
  {/each}
</T.Group>
