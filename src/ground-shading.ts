import { RepeatWrapping, SRGBColorSpace, TextureLoader, type MeshStandardMaterial, type Texture } from 'three'
import { modelsUrl } from './kit/house-models'
import { groundNoiseGlsl } from './snow-field'

// Procedural surfaces drawn from world position, so no UVs or texture files are needed and nothing visibly tiles.
// Ground: winter grass (green, dried straw, bare dirt) that snow covers more and more toward the high school, with
// grass poking through where it is thin. Roads: asphalt with aggregate, patches and cracks, dusty crumbling edges,
// and slush and snowbanks in the snowy part of town. Both keep the standard lit material, so shadows still land.

export type GroundKind = 'terrain' | 'lawn' | 'road'

const vertexHead = /* glsl */ `
  varying vec3 vGroundWorld;
  varying vec3 vGroundNormal;
  #ifdef GROUND_ROAD
    attribute vec2 roadEdge;
    varying vec2 vRoadEdge;
  #endif
`

const vertexBody = /* glsl */ `
  vGroundWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vGroundNormal = normalize(mat3(modelMatrix) * objectNormal);
  #ifdef GROUND_ROAD
    vRoadEdge = roadEdge;
  #endif
`

const fragmentHead = /* glsl */ `
  varying vec3 vGroundWorld;
  varying vec3 vGroundNormal;
  #ifdef GROUND_ROAD
    varying vec2 vRoadEdge;
  #else
    uniform sampler2D groundTurf;
    uniform float groundTurfReady;
  #endif
  ${groundNoiseGlsl}

  // Fades high-frequency detail out as it gets smaller than a pixel, so distant ground does not shimmer.
  float gDetail(vec2 p, float frequency) {
    float footprint = length(fwidth(p)) * frequency;
    return 1.0 - smoothstep(0.35, 1.0, footprint);
  }

  // Snow over a base colour: coverage grows with the amount; low spots and thin grass poke through near the edge.
  vec3 gSnow(vec2 p, float amount, float flatness, out float covered) {
    // Big soft drifts with smaller ragged melt holes in them.
    float patches = gFbm(p * 0.045) * 0.6 + gFbm(p * 0.3 + 11.0) * 0.4;
    float threshold = 0.82 - amount * 0.74;
    covered = smoothstep(threshold - 0.09, threshold + 0.09, patches) * flatness;
    // Blades through thin snow.
    // Fine flecks of grass through thin snow (the 3D clumps do the rest).
    float blades = mix(0.0, gNoise(p * 23.0) * gNoise(p * 7.0 + 4.0), gDetail(p, 23.0));
    covered *= 1.0 - smoothstep(0.42, 0.62, blades) * (1.0 - amount * 0.7) * 0.85;
    covered = clamp(covered * smoothstep(0.02, 0.12, amount), 0.0, 1.0);
    float drift = gFbm(p * 0.25);
    return mix(gSrgb(vec3(0.80, 0.85, 0.92)), gSrgb(vec3(0.97, 0.98, 1.0)), drift);
  }
`

const terrainColor = /* glsl */ `
  vec2 gp = vGroundWorld.xz;
  float flatness = smoothstep(0.55, 0.85, vGroundNormal.y);
  float broad = gFbm(gp * 0.035);
  float mid = gFbm(gp * 0.22);
  float fine = mix(0.5, gNoise(gp * 2.6), gDetail(gp, 2.6));
  float grain = mix(0.5, gNoise(gp * 11.0), gDetail(gp, 11.0));

  #ifdef GROUND_LAWN
    // Kept lawn: greener, more even, little bare ground.
    vec3 green = mix(gSrgb(vec3(0.26, 0.36, 0.17)), gSrgb(vec3(0.34, 0.43, 0.21)), mid);
    vec3 straw = gSrgb(vec3(0.55, 0.52, 0.30));
    vec3 ground = mix(green, straw, smoothstep(0.55, 0.85, broad) * 0.5);
    float bare = 0.0;
  #else
    // Texas winter pasture: olive grass, drifts of dried straw, worn patches of red-brown dirt.
    vec3 green = mix(gSrgb(vec3(0.22, 0.31, 0.15)), gSrgb(vec3(0.33, 0.41, 0.21)), mid);
    vec3 straw = mix(gSrgb(vec3(0.47, 0.44, 0.30)), gSrgb(vec3(0.58, 0.54, 0.38)), fine);
    vec3 ground = mix(green, straw, smoothstep(0.56, 0.8, broad + (mid - 0.5) * 0.35) * 0.85);
    float bare = smoothstep(0.66, 0.78, gFbm(gp * 0.07 + 31.0) + (fine - 0.5) * 0.25);
    vec3 dirt = mix(gSrgb(vec3(0.42, 0.30, 0.21)), gSrgb(vec3(0.55, 0.42, 0.30)), fine);
    ground = mix(ground, dirt, bare);
  #endif
  // The grass kit's painted turf, one repeat per 2 m: its blotches of yellow-green and brown shift the hue up close.
  if (groundTurfReady > 0.5) {
    vec3 turf = texture2D(groundTurf, gp * 0.5).rgb;
    vec3 turfMean = textureLod(groundTurf, vec2(0.5), 12.0).rgb;
    ground *= mix(vec3(1.0), turf / max(turfMean, vec3(0.02)), 0.8 * (1.0 - bare) * gDetail(gp, 0.5));
  }
  // Blade-scale light and dark, the texture you notice up close.
  ground *= 0.78 + 0.32 * fine + 0.22 * (grain - 0.5);

  float snowAmount = gSnowAmount(gp);
  float covered;
  vec3 snow = gSnow(gp, snowAmount, flatness, covered);
  diffuseColor.rgb = mix(ground, snow, covered);
  float groundRoughness = mix(0.95, 0.72, covered);
  float groundBump = mix(1.0 - bare * 0.4, 0.25, covered);
`

const roadColor = /* glsl */ `
  vec2 gp = vGroundWorld.xz;
  float edge = vRoadEdge.x;
  float ragged = vRoadEdge.y;
  float broad = gFbm(gp * 0.06);
  float mid = gFbm(gp * 0.5 + 9.0);
  float speck = mix(0.5, gNoise(gp * 28.0), gDetail(gp, 28.0));
  float fine = mix(0.5, gNoise(gp * 6.0), gDetail(gp, 6.0));

  // Crumbled edge: the pavement breaks up and shows the ground beneath.
  float crumble = 0.9 + (gFbm(gp * 1.1 + 3.0) - 0.5) * 0.22 + (fine - 0.5) * 0.06;
  if (ragged > 0.0 && edge > mix(1.2, crumble, ragged)) discard;

  // Weathered asphalt: lighter, older patches, darker newer repairs, aggregate flecks.
  vec3 asphalt = mix(gSrgb(vec3(0.17, 0.17, 0.18)), gSrgb(vec3(0.30, 0.29, 0.28)), broad);
  float repair = smoothstep(0.7, 0.72, gFbm(gp * 0.11 + 51.0));
  asphalt = mix(asphalt, gSrgb(vec3(0.11, 0.11, 0.12)), repair * 0.85);
  asphalt *= 0.88 + 0.24 * fine;
  asphalt += gSrgb(vec3(0.5, 0.49, 0.47)) * smoothstep(0.85, 0.97, speck) * 0.12;
  // Hairline cracks, only in some stretches.
  float crackLine = abs(gFbm(gp * 0.45 + 77.0) - 0.5);
  float crackWidth = 0.0035 + length(fwidth(gp)) * 0.02;
  float cracks = (1.0 - smoothstep(crackWidth * 0.4, crackWidth, crackLine)) * smoothstep(0.56, 0.66, gFbm(gp * 0.04 + 5.0)) * (1.0 - repair);
  asphalt = mix(asphalt, gSrgb(vec3(0.07, 0.07, 0.07)), cracks * 0.6 * gDetail(gp, 1.5));
  // Dust and grit blown onto the shoulder.
  float shoulder = smoothstep(0.62, 0.95, edge + (mid - 0.5) * 0.3) * ragged;
  asphalt = mix(asphalt, gSrgb(vec3(0.46, 0.40, 0.33)) * (0.8 + 0.4 * fine), shoulder * 0.75);
  float groundRoughness = 0.9;

  // Snowy side of town: slush in the wheel paths, banks pushed to the edges, a dusting elsewhere.
  float snowAmount = gSnowAmount(gp);
  float bank = smoothstep(1.0 - snowAmount * 0.55, 1.08 - snowAmount * 0.45, edge + (mid - 0.5) * 0.35);
  float dusting = smoothstep(0.55, 0.75, gFbm(gp * 0.3) + snowAmount * 0.35) * smoothstep(0.25, 0.8, snowAmount) * 0.85;
  float covered = clamp(max(bank, dusting) * smoothstep(0.05, 0.15, snowAmount), 0.0, 1.0);
  vec3 snow = mix(gSrgb(vec3(0.74, 0.78, 0.84)), gSrgb(vec3(0.95, 0.97, 1.0)), mid);
  diffuseColor.rgb = mix(asphalt, snow, covered);
  // Wet where the snow melts: glossy enough to catch the moon.
  float wet = smoothstep(0.1, 0.5, snowAmount) * (1.0 - covered) * smoothstep(0.35, 0.6, broad);
  diffuseColor.rgb *= 1.0 - wet * 0.35;
  groundRoughness = mix(mix(groundRoughness, 0.38, wet), 0.75, covered);
  float groundBump = mix(0.35, 0.2, covered);
`

// A little relief from noise, applied to the view-space normal.
const bump = /* glsl */ `
  {
    vec2 bp = vGroundWorld.xz * 3.0;
    float e = 0.15;
    float h0 = gNoise(bp);
    float hx = gNoise(bp + vec2(e, 0.0));
    float hz = gNoise(bp + vec2(0.0, e));
    vec2 slope = vec2(hx - h0, hz - h0) / e * 0.06 * groundBump * gDetail(bp, 1.0);
    normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);
  }
`

let turf: Texture | undefined
const turfReady = { value: 0 }
function turfTexture() {
  if (!turf) {
    turf = new TextureLoader().load(modelsUrl + 'grass-ground-kit/grass-turf-albedo.png', () => { turfReady.value = 1 })
    turf.colorSpace = SRGBColorSpace
    turf.wrapS = turf.wrapT = RepeatWrapping
    turf.anisotropy = 8
  }
  return turf
}

export function applyGroundShading(material: MeshStandardMaterial, kind: GroundKind) {
  const turfMap = kind === 'road' ? undefined : turfTexture()
  material.color.set('#ffffff')
  material.defines = { ...material.defines, [kind === 'road' ? 'GROUND_ROAD' : kind === 'lawn' ? 'GROUND_LAWN' : 'GROUND_TERRAIN']: '' }
  material.customProgramCacheKey = () => `ground-${kind}`
  material.onBeforeCompile = (shader) => {
    if (turfMap) {
      shader.uniforms.groundTurf = { value: turfMap }
      shader.uniforms.groundTurfReady = turfReady
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexBody}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentHead}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${kind === 'road' ? roadColor : terrainColor}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = groundRoughness;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${bump}`)
  }
  material.needsUpdate = true
  return material
}
