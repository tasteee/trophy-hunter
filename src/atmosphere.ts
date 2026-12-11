import {
  BackSide, Color, DirectionalLight, Fog, HemisphereLight, Matrix4, Mesh, MeshBasicMaterial, Object3D,
  ShaderMaterial, Sphere, SphereGeometry, Vector3,
} from 'three'
import { flags, onFlagsChange } from './perf-flags'

// The sky, the moon (or sun) that lights the town and casts its shadows, and the fill light under it.
// Each time of day is a full look: light colours and angle, sky gradient, fog, and the grade the post pass applies.

export type TimeOfDay = 'day' | 'dusk' | 'night'

export type Look = {
  zenith: string
  horizon: string
  key: string
  keyIntensity: number
  // Light direction as elevation and compass bearing in degrees: low light makes long shadows.
  elevation: number
  bearing: number
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  fogNear: number
  fogFar: number
  stars: number
  // The disc drawn in the sky where the light comes from.
  orb: string
  orbSize: number
  orbGlow: number
  bloomStrength: number
  bloomThreshold: number
  exposure: number
  shadowTint: string
  highlightTint: string
  saturation: number
  contrast: number
  vignette: number
  roomLights: number
  /** Colour of falling snow under this sky. */
  flakes: string
}

export const looks: Record<TimeOfDay, Look> = {
  day: {
    zenith: '#2f6fb8', horizon: '#b7d3e8', key: '#fff1d6', keyIntensity: 4.2, elevation: 48, bearing: 215,
    hemiSky: '#bcd6f0', hemiGround: '#6b5a48', hemiIntensity: 1.0, fogNear: 400, fogFar: 2600, stars: 0,
    orb: '#fff6e0', orbSize: 1.6, orbGlow: 0.5, bloomStrength: 0.25, bloomThreshold: 1.1, exposure: 0.95,
    shadowTint: '#2c4a78', highlightTint: '#ffe3b8', saturation: 1.15, contrast: 1.14, vignette: 0.28, roomLights: 0.25, flakes: '#ffffff',
  },
  dusk: {
    zenith: '#2a2f63', horizon: '#f08a5d', key: '#ffb27a', keyIntensity: 3.4, elevation: 14, bearing: 250,
    hemiSky: '#7c6fb3', hemiGround: '#4a3440', hemiIntensity: 1.5, fogNear: 120, fogFar: 1500, stars: 0.25,
    orb: '#ffc58a', orbSize: 2.4, orbGlow: 1.2, bloomStrength: 0.55, bloomThreshold: 0.85, exposure: 1.35,
    shadowTint: '#3b2f78', highlightTint: '#ffb07a', saturation: 1.22, contrast: 1.12, vignette: 0.38, roomLights: 0.8, flakes: '#ffe0cf',
  },
  night: {
    zenith: '#050a1c', horizon: '#1d3557', key: '#b9cdff', keyIntensity: 3.2, elevation: 24, bearing: 140,
    hemiSky: '#5f7fc0', hemiGround: '#2a2638', hemiIntensity: 1.6, fogNear: 50, fogFar: 950, stars: 1,
    orb: '#eef3ff', orbSize: 2.1, orbGlow: 1.0, bloomStrength: 0.6, bloomThreshold: 0.9, exposure: 1.5,
    shadowTint: '#10265a', highlightTint: '#d8e6ff', saturation: 1.12, contrast: 1.15, vignette: 0.45, roomLights: 1.6, flakes: '#c9d8f5',
  },
}

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`

const skyFragment = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 orbDir;
  uniform vec3 orbColor;
  uniform float orbSize;
  uniform float orbGlow;
  uniform float stars;
  uniform float time;
  varying vec3 vDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, -1.0, 1.0);
    // Gradient bunched toward the horizon so the band of glow sits low.
    float t = pow(clamp(h, 0.0, 1.0), 0.45);
    vec3 col = mix(horizon, zenith, t);
    col = mix(col, horizon * 0.6, smoothstep(0.0, -0.25, h));

    float d = dot(dir, orbDir);
    float radius = cos(radians(orbSize));
    // Halo, then a wide soft glow that tints the sky around the orb.
    col += orbColor * orbGlow * (pow(max(d, 0.0), 900.0) * 1.4 + pow(max(d, 0.0), 40.0) * 0.18);
    float disc = smoothstep(radius - 0.00004, radius + 0.00004, d);
    if (disc > 0.0) {
      // Faint maria on the disc: low-frequency blotches from the hash.
      vec3 local = (dir - orbDir) * 180.0;
      float mottling = hash(floor(local * 1.3)) * 0.12 + hash(floor(local * 2.7)) * 0.08;
      col = mix(col, orbColor * (2.6 - mottling * stars * 3.0), disc);
    }

    if (stars > 0.0 && h > 0.0) {
      vec3 cell = floor(dir * 420.0);
      float s = hash(cell);
      float star = step(0.9965, s) * (0.5 + 0.5 * sin(time * (1.0 + s * 4.0) + s * 60.0));
      float bright = step(0.9993, s);
      col += vec3(0.85, 0.9, 1.0) * (star * 0.9 + bright * 1.6) * stars * smoothstep(0.0, 0.25, h) * (1.0 - disc);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createAtmosphere() {
  const key = new DirectionalLight('#ffffff', 1)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.035
  key.shadow.radius = 2.5
  const shadowCamera = key.shadow.camera
  const target = new Object3D()
  key.target = target

  const hemi = new HemisphereLight('#ffffff', '#000000', 1)
  const fog = new Fog('#000000', 100, 1000)

  const skyMaterial = new ShaderMaterial({
    uniforms: {
      zenith: { value: new Color() },
      horizon: { value: new Color() },
      orbDir: { value: new Vector3(0, 1, 0) },
      orbColor: { value: new Color() },
      orbSize: { value: 2 },
      orbGlow: { value: 1 },
      stars: { value: 0 },
      time: { value: 0 },
    },
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    side: BackSide,
    depthWrite: false,
    fog: false,
  })
  const sky = new Mesh(new SphereGeometry(1, 48, 24), skyMaterial)
  sky.frustumCulled = false
  sky.renderOrder = -10

  const lightDir = new Vector3()
  const lightView = new Matrix4()
  const lightViewInverse = new Matrix4()
  const snapped = new Vector3()
  let shadowExtent = 70
  let current: Look = looks.night

  function setLook(look: Look, lowPerformance: boolean) {
    current = look
    const elevation = (look.elevation * Math.PI) / 180
    const bearing = (look.bearing * Math.PI) / 180
    lightDir.set(Math.sin(bearing) * Math.cos(elevation), Math.sin(elevation), Math.cos(bearing) * Math.cos(elevation)).normalize()
    key.color.set(look.key)
    key.intensity = look.keyIntensity
    hemi.color.set(look.hemiSky)
    hemi.groundColor.set(look.hemiGround)
    hemi.intensity = look.hemiIntensity
    fog.color.set(look.horizon)
    fog.near = lowPerformance ? Math.min(look.fogNear, 190) : look.fogNear
    fog.far = lowPerformance ? Math.min(look.fogFar, 580) : look.fogFar
    const u = skyMaterial.uniforms
    u.zenith.value.set(look.zenith)
    u.horizon.value.set(look.horizon)
    u.orbColor.value.set(look.orb)
    u.orbSize.value = look.orbSize
    u.orbGlow.value = look.orbGlow
    u.stars.value = look.stars
    u.orbDir.value.copy(lightDir)

    const size = lowPerformance ? 1024 : 2048
    shadowExtent = lowPerformance ? 45 : 70
    if (key.shadow.mapSize.x !== size) {
      key.shadow.mapSize.set(size, size)
      key.shadow.map?.dispose()
      key.shadow.map = null
    }
    shadowCamera.left = -shadowExtent
    shadowCamera.right = shadowExtent
    shadowCamera.top = shadowExtent
    shadowCamera.bottom = -shadowExtent
    shadowCamera.near = 1
    shadowCamera.far = 600
    shadowCamera.updateProjectionMatrix()
  }

  // Keep the shadow box centred on the camera, snapped to whole shadow texels in light space so edges do not crawl.
  function update(camera: { position: Vector3; far: number }, elapsed: number) {
    sky.position.copy(camera.position)
    sky.scale.setScalar(camera.far * 0.9)
    skyMaterial.uniforms.time.value = elapsed

    lightView.lookAt(lightDir, new Vector3(0, 0, 0), Math.abs(lightDir.y) > 0.99 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0))
    lightViewInverse.copy(lightView).invert()
    const texel = (shadowExtent * 2) / key.shadow.mapSize.x
    snapped.copy(camera.position).applyMatrix4(lightViewInverse)
    snapped.x = Math.round(snapped.x / texel) * texel
    snapped.y = Math.round(snapped.y / texel) * texel
    snapped.applyMatrix4(lightView)
    target.position.copy(snapped)
    key.position.copy(snapped).addScaledVector(lightDir, 300)
    target.updateMatrixWorld()
  }

  // Shadows on everything solid; glow and sprite-like meshes neither cast nor take them. With `smallProps` the town's
  // little things (a chandelier, a picture frame, a flower) take shadows but do not cast them: at a 6.8 cm shadow texel
  // they add nothing a player can see, and each costs a draw call in the shadow pass.
  let seen = new WeakSet<Object3D>()
  onFlagsChange(() => { seen = new WeakSet() })
  const sphere = new Sphere()
  /** World radius of the prop a mesh belongs to: a radius recorded on it or an ancestor, else its own bounds. */
  function propRadius(mesh: Mesh) {
    for (let object: Object3D | null = mesh; object; object = object.parent) {
      if (typeof object.userData.shadowRadius === 'number') return object.userData.shadowRadius as number
    }
    const geometry = mesh.geometry
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    if (!geometry.boundingSphere) return Infinity
    mesh.updateWorldMatrix(true, false)
    return sphere.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld).radius
  }
  function enableShadows(root: Object3D, smallProps = false) {
    root.traverse((object) => {
      if (seen.has(object)) return
      seen.add(object)
      const mesh = object as Mesh
      if (!mesh.isMesh) return
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      if (!material || material instanceof MeshBasicMaterial || material.transparent) return
      mesh.receiveShadow = true
      // world-models.ts decides for its own instanced meshes, which change with the camera.
      if (mesh.userData.shadowManaged) return
      mesh.castShadow = !(smallProps && flags.smallShadows && propRadius(mesh) < flags.smallRadius)
    })
  }

  return {
    key, target, hemi, fog, sky, setLook, update, enableShadows,
    get look() { return current },
    dispose() {
      sky.geometry.dispose()
      skyMaterial.dispose()
      key.dispose()
    },
  }
}

export type Atmosphere = ReturnType<typeof createAtmosphere>
