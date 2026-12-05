import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three'
import { baseballParkingRoad, gravelOffset } from './baseball-parking'
import { roadSurfaceElevation } from './bridges'
import type { GamePalette } from './game-palette'
import { terrainHeight } from './terrain'
import type { RoadRecord, RoutePoint, Waypoint, WaypointRoute } from './waypoint-route'

type TrailSample = {
  x: number
  z: number
  y: number
  dist: number
  nx: number
  nz: number
  road: RoadRecord
}

function roadElevation(road: RoadRecord, x: number, z: number) {
  const offset = road.roadId === baseballParkingRoad ? gravelOffset : road.corridor ? 0.125 : 0.09
  return roadSurfaceElevation(road, x, z) + offset
}

function sampleRoute(route: WaypointRoute): TrailSample[] {
  const segments = route.segments
  if (!segments.length) return []

  const rawPoints: { x: number; z: number; road: RoadRecord }[] = []
  const maxStep = 2.2

  const pushStraight = (from: RoutePoint, to: RoutePoint, road: RoadRecord, skipFirst: boolean) => {
    const dx = to.x - from.x
    const dz = to.z - from.z
    const length = Math.hypot(dx, dz)
    if (length < 1e-4) return
    const steps = Math.max(1, Math.ceil(length / maxStep))
    for (let i = skipFirst ? 1 : 0; i <= steps; i++) {
      const t = i / steps
      rawPoints.push({ x: from.x + dx * t, z: from.z + dz * t, road })
    }
  }

  // Smooth sharp street corners with a short quadratic fillet so the ribbon curves cleanly through intersections.
  const trims: number[] = Array(segments.length).fill(0)
  for (let i = 0; i < segments.length - 1; i++) {
    const a = segments[i]
    const b = segments[i + 1]
    const adx = (a.to.x - a.from.x) / a.length
    const adz = (a.to.z - a.from.z) / a.length
    const bdx = (b.to.x - b.from.x) / b.length
    const bdz = (b.to.z - b.from.z) / b.length
    const dot = adx * bdx + adz * bdz
    if (dot < 0.96 && a.length > 1.2 && b.length > 1.2) {
      trims[i] = Math.min(2.2, a.length * 0.35, b.length * 0.35)
    }
  }

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    const startTrim = i > 0 ? trims[i - 1] : 0
    const endTrim = trims[i]
    const dx = (seg.to.x - seg.from.x) / seg.length
    const dz = (seg.to.z - seg.from.z) / seg.length
    const startPt: RoutePoint = startTrim > 0
      ? { x: seg.from.x + dx * startTrim, z: seg.from.z + dz * startTrim }
      : seg.from
    const endPt: RoutePoint = endTrim > 0
      ? { x: seg.to.x - dx * endTrim, z: seg.to.z - dz * endTrim }
      : seg.to

    pushStraight(startPt, endPt, seg.road, rawPoints.length > 0)

    if (endTrim > 0) {
      const nextSeg = segments[i + 1]
      const ndx = (nextSeg.to.x - nextSeg.from.x) / nextSeg.length
      const ndz = (nextSeg.to.z - nextSeg.from.z) / nextSeg.length
      const corner = seg.to
      const afterCorner: RoutePoint = {
        x: nextSeg.from.x + ndx * endTrim,
        z: nextSeg.from.z + ndz * endTrim,
      }
      const arcSteps = 4
      for (let step = 1; step <= arcSteps; step++) {
        const t = step / arcSteps
        const inv = 1 - t
        const x = inv * inv * endPt.x + 2 * inv * t * corner.x + t * t * afterCorner.x
        const z = inv * inv * endPt.z + 2 * inv * t * corner.z + t * t * afterCorner.z
        rawPoints.push({ x, z, road: t < 0.5 ? seg.road : nextSeg.road })
      }
    }
  }

  // Deduplicate near-identical consecutive samples.
  const filtered: { x: number; z: number; road: RoadRecord }[] = []
  for (const pt of rawPoints) {
    const prev = filtered[filtered.length - 1]
    if (!prev || Math.hypot(pt.x - prev.x, pt.z - prev.z) > 0.15) {
      filtered.push(pt)
    }
  }
  if (filtered.length < 2) return []

  const samples: TrailSample[] = []
  let dist = 0
  for (let i = 0; i < filtered.length; i++) {
    const curr = filtered[i]
    if (i > 0) {
      const prev = filtered[i - 1]
      dist += Math.hypot(curr.x - prev.x, curr.z - prev.z)
    }
    const prev = filtered[Math.max(0, i - 1)]
    const next = filtered[Math.min(filtered.length - 1, i + 1)]
    let tx = next.x - prev.x
    let tz = next.z - prev.z
    const len = Math.hypot(tx, tz)
    if (len < 1e-5) {
      tx = 1
      tz = 0
    } else {
      tx /= len
      tz /= len
    }
    const nx = -tz
    const nz = tx
    samples.push({
      x: curr.x,
      z: curr.z,
      y: roadElevation(curr.road, curr.x, curr.z),
      dist,
      nx,
      nz,
      road: curr.road,
    })
  }
  return samples
}

function buildGroundGeometry(samples: TrailSample[]) {
  const halfWidth = 1.15
  const lift = 0.11
  const positions = new Float32Array(samples.length * 2 * 3)
  const uvs = new Float32Array(samples.length * 2 * 2)
  const indices: number[] = []

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]
    const lx = s.x - s.nx * halfWidth
    const lz = s.z - s.nz * halfWidth
    const rx = s.x + s.nx * halfWidth
    const rz = s.z + s.nz * halfWidth
    const ly = Math.max(s.y, roadElevation(s.road, lx, lz)) + lift
    const ry = Math.max(s.y, roadElevation(s.road, rx, rz)) + lift

    const v0 = i * 2
    positions[v0 * 3] = lx
    positions[v0 * 3 + 1] = ly
    positions[v0 * 3 + 2] = lz
    uvs[v0 * 2] = 0
    uvs[v0 * 2 + 1] = s.dist

    const v1 = v0 + 1
    positions[v1 * 3] = rx
    positions[v1 * 3 + 1] = ry
    positions[v1 * 3 + 2] = rz
    uvs[v1 * 2] = 1
    uvs[v1 * 2 + 1] = s.dist

    if (i < samples.length - 1) {
      const n0 = (i + 1) * 2
      indices.push(v0, n0, v1, v1, n0, n0 + 1)
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}

function buildCurtainGeometry(samples: TrailSample[]) {
  // Three rising sheets merged into one draw call: a luminous center veil plus two angled side veils
  // emerging from the pavement so the rising glow reads clearly both head-on and from the side.
  const specs = [
    { bottomOffset: 0, topOffset: 0, height: 1.95, baseLift: 0.06 },
    { bottomOffset: -0.46, topOffset: -0.84, height: 1.55, baseLift: 0.08 },
    { bottomOffset: 0.46, topOffset: 0.84, height: 1.55, baseLift: 0.08 },
  ]
  const stride = samples.length * 2
  const positions = new Float32Array(specs.length * stride * 3)
  const uvs = new Float32Array(specs.length * stride * 2)
  const indices: number[] = []

  specs.forEach((spec, sheetIndex) => {
    const baseVertex = sheetIndex * stride
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]
      const bx = s.x + s.nx * spec.bottomOffset
      const bz = s.z + s.nz * spec.bottomOffset
      const by = Math.max(s.y, roadElevation(s.road, bx, bz)) + spec.baseLift

      const tx = s.x + s.nx * spec.topOffset
      const tz = s.z + s.nz * spec.topOffset
      const ty = by + spec.height

      const v0 = baseVertex + i * 2
      positions[v0 * 3] = bx
      positions[v0 * 3 + 1] = by
      positions[v0 * 3 + 2] = bz
      uvs[v0 * 2] = 0
      uvs[v0 * 2 + 1] = s.dist

      const v1 = v0 + 1
      positions[v1 * 3] = tx
      positions[v1 * 3 + 1] = ty
      positions[v1 * 3 + 2] = tz
      uvs[v1 * 2] = 1
      uvs[v1 * 2 + 1] = s.dist

      if (i < samples.length - 1) {
        const n0 = baseVertex + (i + 1) * 2
        indices.push(v0, n0, v1, v1, n0, n0 + 1)
      }
    }
  })

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}

const ribbonVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying float vCameraDist;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vCameraDist = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`

const groundFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uTotalLength;
  uniform float uFadeFar;
  uniform vec3 uColor;
  uniform vec3 uHotColor;
  varying vec2 vUv;
  varying float vCameraDist;

  void main() {
    float across = vUv.x * 2.0 - 1.0;
    float absAcross = abs(across);
    float laneMask = exp(-across * across * 3.4);
    float coreMask = exp(-across * across * 14.0);

    float rem = max(0.0, uTotalLength - vUv.y);
    float cycleLen = clamp(uTotalLength + 24.0, 56.0, 140.0);

    // Forward-pointing glowing chevrons flowing continuously toward the waypoint.
    float chevronCoord = fract((rem - absAcross * 1.15 + uTime * 11.0) / 5.4);
    float chevron = smoothstep(0.0, 0.14, chevronCoord) * smoothstep(0.46, 0.14, chevronCoord);
    float chevronMask = chevron * smoothstep(0.95, 0.12, absAcross);

    // Bright looping surge wave travelling from player's nearest road point to waypoint's nearest road point.
    float surgePhase = fract((rem + uTime * 34.0) / cycleLen);
    float surgeHead = smoothstep(0.92, 1.0, surgePhase);
    float surgeTail = exp(-surgePhase * 9.0) * step(surgePhase, 0.65);
    float surge = max(surgeHead, surgeTail);

    float startFade = smoothstep(0.0, 1.5, vUv.y);
    float endFade = smoothstep(0.0, 1.0, rem + 0.35);
    float distFade = 1.0 - smoothstep(uFadeFar * 0.55, uFadeFar, vCameraDist);

    float baseGlow = laneMask * 0.2 + coreMask * 0.18;
    float energy = (baseGlow + chevronMask * 0.46 + surge * (laneMask * 0.56 + coreMask * 0.42)) * startFade * endFade * distFade;
    vec3 color = mix(uColor, uHotColor, clamp(coreMask * 0.25 + surge * 0.45 + chevronMask * 0.2, 0.0, 1.0));
    gl_FragColor = vec4(color * energy, clamp(energy, 0.0, 1.0));
  }
`

const curtainFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uTotalLength;
  uniform float uFadeFar;
  uniform vec3 uColor;
  uniform vec3 uHotColor;
  varying vec2 vUv;
  varying float vCameraDist;

  void main() {
    float h = vUv.x;
    float rem = max(0.0, uTotalLength - vUv.y);
    float cycleLen = clamp(uTotalLength + 24.0, 56.0, 140.0);

    // Synchronized looping surge wave that swells upward out of the road as it passes.
    float surgePhase = fract((rem + uTime * 34.0) / cycleLen);
    float surgeHead = smoothstep(0.92, 1.0, surgePhase);
    float surgeTail = exp(-surgePhase * 8.0) * step(surgePhase, 0.65);
    float surge = max(surgeHead, surgeTail);

    // Rising + forward-streaming luminous wisps emerging from the road surface.
    float wisp1 = 0.5 + 0.5 * sin(rem * 0.52 + uTime * 5.6 - h * 4.4);
    float wisp2 = 0.5 + 0.5 * sin(rem * 1.18 + uTime * 9.2 - h * 7.2 + 1.8);
    float wisp3 = 0.5 + 0.5 * sin(rem * 2.10 + uTime * 13.0 - h * 10.0 + 3.1);
    float wisps = pow(wisp1 * 0.52 + wisp2 * 0.33 + wisp3 * 0.15, 1.85);

    // Dynamic vertical reach: calm glowing mist at rest, tall luminous flare during each passing surge.
    float reach = mix(0.58, 1.0, surge);
    float hNorm = clamp(h / reach, 0.0, 1.0);
    float vertical = smoothstep(0.0, 0.09, h) * pow(1.0 - hNorm, 2.0);

    float startFade = smoothstep(0.0, 1.8, vUv.y);
    float endFade = smoothstep(0.0, 1.0, rem + 0.35);
    float distFade = 1.0 - smoothstep(uFadeFar * 0.52, uFadeFar, vCameraDist);

    float intensity = vertical * (0.11 + wisps * 0.26 + surge * (0.36 + wisps * 0.32)) * startFade * endFade * distFade;
    vec3 color = mix(uColor, uHotColor, clamp((1.0 - h) * 0.25 + surge * 0.38, 0.0, 1.0));
    gl_FragColor = vec4(color * intensity, clamp(intensity, 0.0, 1.0));
  }
`

const beaconColumnVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalDir = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`

const beaconColumnFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uHotColor;
  varying vec2 vUv;
  varying vec3 vNormalDir;
  varying vec3 vViewDir;

  void main() {
    float h = vUv.y;
    float vertical = smoothstep(0.0, 0.06, h) * pow(1.0 - h, 1.9);
    float rim = 1.0 - abs(dot(normalize(vNormalDir), normalize(vViewDir)));
    float body = mix(0.45, 1.0, pow(1.0 - rim, 1.2));
    float rising = 0.68 + 0.32 * sin(h * 14.0 - uTime * 4.5);
    float energy = vertical * body * rising * 0.62;
    vec3 color = mix(uColor, uHotColor, (1.0 - h) * 0.55);
    gl_FragColor = vec4(color * energy, clamp(energy, 0.0, 1.0));
  }
`

const ringVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const ringFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uHotColor;
  varying vec2 vUv;

  void main() {
    float r = length(vUv * 2.0 - 1.0);
    if (r > 1.0) discard;
    float pulse = fract(uTime * 0.55);
    float waveRing = exp(-pow((r - pulse) * 9.0, 2.0)) * (1.0 - pulse);
    float steadyRing = exp(-pow((r - 0.42) * 10.0, 2.0)) * 0.65;
    float centerGlow = exp(-r * r * 10.0) * 0.55;
    float energy = (waveRing * 0.9 + steadyRing + centerGlow) * smoothstep(1.0, 0.82, r);
    vec3 color = mix(uColor, uHotColor, clamp(centerGlow + waveRing * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(color * energy, clamp(energy, 0.0, 1.0));
  }
`

export function createWaypointTrail(palette: GamePalette) {
  const root = new Group()
  root.visible = false

  const primary = new Color(palette.waypoint)
  const hot = primary.clone().lerp(new Color('#ffffff'), 0.45)

  const sharedUniforms = {
    uTime: { value: 0 },
    uTotalLength: { value: 1 },
    uFadeFar: { value: 520 },
    uColor: { value: primary },
    uHotColor: { value: hot },
  }

  const groundMaterial = new ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: ribbonVertexShader,
    fragmentShader: groundFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })

  const curtainMaterial = new ShaderMaterial({
    uniforms: sharedUniforms,
    vertexShader: ribbonVertexShader,
    fragmentShader: curtainFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  })

  const groundMesh = new Mesh(new BufferGeometry(), groundMaterial)
  groundMesh.renderOrder = 3
  groundMesh.visible = false

  const curtainMesh = new Mesh(new BufferGeometry(), curtainMaterial)
  curtainMesh.renderOrder = 4
  curtainMesh.visible = false

  const beaconColumnMaterial = new ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uColor: sharedUniforms.uColor,
      uHotColor: sharedUniforms.uHotColor,
    },
    vertexShader: beaconColumnVertexShader,
    fragmentShader: beaconColumnFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  })

  const ringMaterial = new ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uColor: sharedUniforms.uColor,
      uHotColor: sharedUniforms.uHotColor,
    },
    vertexShader: ringVertexShader,
    fragmentShader: ringFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  })

  const columnHeight = 14
  const columnGeometry = new CylinderGeometry(0.45, 0.72, columnHeight, 20, 1, true)
  columnGeometry.translate(0, columnHeight / 2, 0)
  const ringGeometry = new PlaneGeometry(4.4, 4.4)
  ringGeometry.rotateX(-Math.PI / 2)

  const roadBeacon = new Group()
  const roadColumn = new Mesh(columnGeometry, beaconColumnMaterial)
  roadColumn.renderOrder = 5
  const roadRing = new Mesh(ringGeometry, ringMaterial)
  roadRing.position.y = 0.14
  roadRing.renderOrder = 4
  roadBeacon.add(roadColumn, roadRing)
  roadBeacon.visible = false

  const pinRing = new Mesh(ringGeometry, ringMaterial)
  pinRing.renderOrder = 4
  pinRing.visible = false

  root.add(groundMesh, curtainMesh, roadBeacon, pinRing)

  return {
    root,
    setRoute(route: WaypointRoute | undefined, waypoint: Waypoint | undefined) {
      groundMesh.geometry.dispose()
      curtainMesh.geometry.dispose()

      if (!waypoint || !route) {
        groundMesh.geometry = new BufferGeometry()
        curtainMesh.geometry = new BufferGeometry()
        groundMesh.visible = false
        curtainMesh.visible = false
        roadBeacon.visible = false
        pinRing.visible = false
        root.visible = false
        return
      }

      root.visible = true
      const samples = sampleRoute(route)
      if (samples.length >= 2 && samples[samples.length - 1].dist > 0.6) {
        sharedUniforms.uTotalLength.value = samples[samples.length - 1].dist
        groundMesh.geometry = buildGroundGeometry(samples)
        curtainMesh.geometry = buildCurtainGeometry(samples)
        groundMesh.visible = true
        curtainMesh.visible = true
        const last = samples[samples.length - 1]
        roadBeacon.position.set(last.x, last.y, last.z)
        roadBeacon.visible = true
      } else {
        groundMesh.geometry = new BufferGeometry()
        curtainMesh.geometry = new BufferGeometry()
        groundMesh.visible = false
        curtainMesh.visible = false
        const endRoad = route.segments[route.segments.length - 1]?.road
        const endY = endRoad
          ? roadElevation(endRoad, route.end.x, route.end.z)
          : terrainHeight(route.end.x, route.end.z) + 0.12
        roadBeacon.position.set(route.end.x, endY, route.end.z)
        roadBeacon.visible = true
      }

      const offRoadGap = Math.hypot(waypoint.x - route.end.x, waypoint.z - route.end.z)
      if (offRoadGap > 5.5) {
        pinRing.position.set(waypoint.x, terrainHeight(waypoint.x, waypoint.z) + 0.18, waypoint.z)
        pinRing.visible = true
      } else {
        pinRing.visible = false
      }
    },
    update(elapsed: number, lowPerformance: boolean) {
      if (!root.visible) return
      sharedUniforms.uTime.value = elapsed
      sharedUniforms.uFadeFar.value = lowPerformance ? 440 : 1200
    },
    dispose() {
      groundMesh.geometry.dispose()
      curtainMesh.geometry.dispose()
      columnGeometry.dispose()
      ringGeometry.dispose()
      groundMaterial.dispose()
      curtainMaterial.dispose()
      beaconColumnMaterial.dispose()
      ringMaterial.dispose()
    },
  }
}
