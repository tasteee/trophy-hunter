import { BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial, Vector2, Vector3 } from 'three'
import { snowAmount } from './snow-field'

// Falling snow in a box that travels with the camera. Every flake has a fixed slot; how many are shown, how big
// they are and how hard the wind drives them all follow the snow amount where you stand, from a few stray flakes
// near the line to a near blizzard at the high school.

const box = new Vector3(70, 36, 70)

const vertex = /* glsl */ `
  attribute float seed;
  uniform float time;
  uniform float intensity;
  uniform vec3 cameraPos;
  uniform vec3 box;
  uniform vec2 wind;
  uniform float pixelScale;
  varying float vAlpha;

  void main() {
    // Hide flakes beyond the current intensity: a seed below it is shown.
    float shown = step(seed, intensity);
    float speed = 1.1 + fract(seed * 91.7) * 1.1 + intensity * 0.8;
    vec3 p = position;
    p.y -= time * speed;
    p.xz += wind * time * (0.6 + fract(seed * 13.1) * 0.8);
    // Flutter.
    p.x += sin(time * 1.3 + seed * 40.0) * 0.35;
    p.z += cos(time * 1.1 + seed * 25.0) * 0.35;
    // Wrap into the box around the camera.
    p = mod(p - cameraPos + box * 0.5, box) - box * 0.5 + cameraPos;

    vec4 view = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float distance = -view.z;
    float size = (0.035 + fract(seed * 7.3) * 0.035) * (1.0 + intensity * 0.5);
    gl_PointSize = shown * size * pixelScale / max(distance, 0.1);
    // Fade near the box edges and right in front of the lens.
    vAlpha = shown * (1.0 - smoothstep(box.x * 0.32, box.x * 0.5, length(p.xz - cameraPos.xz))) * smoothstep(1.0, 3.0, distance);
  }
`

const fragment = /* glsl */ `
  uniform vec3 color;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.1, d) * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(color, a);
  }
`

export function createSnowfall(count = 14000) {
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * box.x
    positions[i * 3 + 1] = (Math.random() - 0.5) * box.y
    positions[i * 3 + 2] = (Math.random() - 0.5) * box.z
    seeds[i] = Math.random()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('seed', new Float32BufferAttribute(seeds, 1))
  const material = new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      intensity: { value: 0 },
      cameraPos: { value: new Vector3() },
      box: { value: box },
      wind: { value: new Vector2(0.4, 0.15) },
      pixelScale: { value: 600 },
      color: { value: new Color('#ffffff') },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 5

  let intensity = -1
  return {
    root: points,
    /** Brightness of the flakes, so they read as lit by the current sky. */
    setColor(hex: string, brightness: number) {
      material.uniforms.color.value.set(hex).multiplyScalar(brightness)
    },
    update(camera: { position: Vector3 }, elapsed: number, delta: number, viewportHeight: number, fov: number) {
      const target = snowAmount(camera.position.x, camera.position.z)
      // Ease toward the local amount so it changes gradually as you travel.
      intensity = intensity < 0 ? target : intensity + (target - intensity) * Math.min(1, delta * 0.6)
      const shown = Math.min(1, Math.pow(intensity, 1.3) * 1.05)
      const u = material.uniforms
      u.time.value = elapsed
      u.intensity.value = shown
      u.cameraPos.value.copy(camera.position)
      u.wind.value.set(0.3 + shown * 3.2, 0.1 + shown * 1.4)
      u.pixelScale.value = viewportHeight / (2 * Math.tan((fov * Math.PI) / 360))
      points.visible = shown > 0.004
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}
