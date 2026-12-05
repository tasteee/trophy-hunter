import {
  Camera, Color, DepthTexture, HalfFloatType, PerspectiveCamera, Scene, ShaderMaterial, UnsignedIntType, Vector2,
  WebGLRenderTarget, WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { Look } from './atmosphere'

// The stylised finish: the scene renders into an HDR buffer, bright things bloom, then one pass draws ink outlines
// from depth, grades the colour (split-toned shadows and highlights, saturation, contrast), and adds vignette and grain.

const finishVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const finishFragment = /* glsl */ `
  #include <packing>
  uniform sampler2D tColor;
  uniform sampler2D tDepth;
  uniform sampler2D tBloom;
  uniform vec2 texel;
  uniform float cameraNear;
  uniform float cameraFar;
  uniform float fogFar;
  uniform vec3 shadowTint;
  uniform vec3 highlightTint;
  uniform float saturation;
  uniform float contrast;
  uniform float vignette;
  uniform float outline;
  uniform float time;
  varying vec2 vUv;

  float viewDepth(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    return -perspectiveDepthToViewZ(d, cameraNear, cameraFar);
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  void main() {
    vec3 col = texture2D(tColor, vUv).rgb;

    // Ink lines where depth jumps relative to its neighbours: silhouettes and the edges of walls and roofs.
    float centre = viewDepth(vUv);
    float l = viewDepth(vUv - vec2(texel.x, 0.0));
    float r = viewDepth(vUv + vec2(texel.x, 0.0));
    float u = viewDepth(vUv + vec2(0.0, texel.y));
    float d = viewDepth(vUv - vec2(0.0, texel.y));
    float laplace = abs(l + r + u + d - 4.0 * centre) / max(centre, 0.001);
    float edge = smoothstep(0.035, 0.11, laplace);
    // Fade lines with distance, and never on the sky.
    edge *= 1.0 - smoothstep(fogFar * 0.15, fogFar * 0.55, centre);
    edge *= step(centre, cameraFar * 0.85);
    col = mix(col, col * 0.28, edge * outline);
    col += texture2D(tBloom, vUv).rgb;

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    // Grade in perceptual (gamma) space so contrast pivots on a visual mid-grey instead of crushing the darks.
    col = pow(max(gl_FragColor.rgb, 0.0), vec3(1.0 / 2.2));

    // Split-tone by luminance, then saturation and contrast.
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col *= mix(shadowTint, vec3(1.0), smoothstep(0.0, 0.45, luma));
    col *= mix(vec3(1.0), highlightTint, smoothstep(0.45, 1.0, luma));
    luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, saturation);
    col = (col - 0.5) * contrast + 0.5;

    vec2 p = vUv - 0.5;
    col *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(p, p) * 2.2);
    col += (hash(vUv * 1000.0 + fract(time) * 37.0) - 0.5) * 0.028;

    gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(2.2)), 1.0);
    #include <colorspace_fragment>
  }
`

export function createPostFx(renderer: WebGLRenderer) {
  const size = new Vector2()
  const depthTexture = new DepthTexture(1, 1, UnsignedIntType)
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, depthTexture })
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.6, 0.55, 0.8)
  // The bloom pass normally blends itself over its input. Here the input is the multisampled scene buffer, which
  // must not be drawn into twice, so it "renders to screen" with colour writes off and the finish pass adds the
  // bloom from the pass's own result target instead.
  bloom.renderToScreen = true
  ;(bloom as unknown as { _basic: { colorWrite: boolean } })._basic.colorWrite = false
  bloom.blendMaterial.colorWrite = false

  // Tints are given as colours and pushed toward white so they read as a wash, not a filter.
  const wash = (hex: string, amount: number) => new Color(hex).lerp(new Color(1, 1, 1), 1 - amount)
  const material = new ShaderMaterial({
    uniforms: {
      tColor: { value: target.texture },
      tDepth: { value: depthTexture },
      tBloom: { value: bloom.renderTargetsHorizontal[0].texture },
      texel: { value: new Vector2() },
      cameraNear: { value: 0.1 },
      cameraFar: { value: 1000 },
      fogFar: { value: 1000 },
      shadowTint: { value: new Color(1, 1, 1) },
      highlightTint: { value: new Color(1, 1, 1) },
      saturation: { value: 1 },
      contrast: { value: 1 },
      vignette: { value: 0.3 },
      outline: { value: 0.85 },
      time: { value: 0 },
    },
    vertexShader: finishVertex,
    fragmentShader: finishFragment,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new FullScreenQuad(material)

  function setLook(look: Look, fogFar: number) {
    const u = material.uniforms
    u.shadowTint.value.copy(wash(look.shadowTint, 0.25))
    u.highlightTint.value.copy(wash(look.highlightTint, 0.2))
    u.saturation.value = look.saturation
    u.contrast.value = look.contrast
    u.vignette.value = look.vignette
    u.fogFar.value = fogFar
    bloom.strength = look.bloomStrength
    bloom.threshold = look.bloomThreshold
    renderer.toneMappingExposure = look.exposure
  }

  function resize() {
    renderer.getDrawingBufferSize(size)
    if (target.width === size.x && target.height === size.y) return
    target.setSize(size.x, size.y)
    bloom.setSize(size.x, size.y)
    material.uniforms.texel.value.set(1 / size.x, 1 / size.y)
  }

  function render(scene: Scene, camera: Camera, elapsed: number) {
    resize()
    if (size.x === 0 || size.y === 0) return
    const u = material.uniforms
    if ((camera as PerspectiveCamera).isPerspectiveCamera) {
      u.cameraNear.value = (camera as PerspectiveCamera).near
      u.cameraFar.value = (camera as PerspectiveCamera).far
    }
    u.time.value = elapsed
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(scene, camera)
    bloom.render(renderer, target, target, 0, false)
    renderer.setRenderTarget(null)
    quad.render(renderer)
  }

  return {
    setLook, render,
    dispose() {
      target.dispose()
      depthTexture.dispose()
      bloom.dispose()
      material.dispose()
      quad.dispose()
    },
  }
}

export type PostFx = ReturnType<typeof createPostFx>
