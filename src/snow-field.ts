import map from './downtown.json'

// Where it has snowed. Cut the playable square from its top-left (north-west) corner to its bottom-right (south-east)
// corner: below that line there is no snow; above it the snow deepens, and it falls harder, until it is full at the
// high school and beyond. Downtown sits just below the line, so it stays green.

const xs = map.boundary.map(([x]) => x)
const zs = map.boundary.map(([, z]) => z)
const corner = [Math.min(...xs), Math.min(...zs)] // north-west: north is -z
const opposite = [Math.max(...xs), Math.max(...zs)]
const along = [opposite[0] - corner[0], opposite[1] - corner[1]]
const length = Math.hypot(along[0], along[1])
// Unit normal pointing to the north-east half.
const normal = [along[1] / length, -along[0] / length]

/** Comanche High School, from the OSM footprint. */
export const highSchool: [number, number] = [1061, -1683]
const fullDepth = (highSchool[0] - corner[0]) * normal[0] + (highSchool[1] - corner[1]) * normal[1]

/** Metres north-east of the line (negative below it). */
export function snowDepthFromLine(x: number, z: number) {
  return (x - corner[0]) * normal[0] + (z - corner[1]) * normal[1]
}

/** 0 (none) to 1 (full, at the high school), rising evenly; without the shader's wobble along the line. */
export function snowAmount(x: number, z: number) {
  const t = Math.max(0, Math.min(1, snowDepthFromLine(x, z) / fullDepth))
  return t
}

const f = (value: number) => value.toFixed(4)

/** GLSL shared by the ground, road and grass shaders: hashing, value noise, fbm, and the snow amount. */
export const groundNoiseGlsl = /* glsl */ `
  float gHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float gNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), u.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float gFbm(vec2 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += gNoise(p) * amp;
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.0;
      amp *= 0.5;
    }
    return sum / 0.9375;
  }
  vec3 gSrgb(vec3 c) { return pow(c, vec3(2.2)); }
  // Snow amount with the line wobbled a couple of hundred metres so it never reads as a straight edge.
  float gSnowAmount(vec2 p) {
    float depth = (p.x - (${f(corner[0])})) * ${f(normal[0])} + (p.y - (${f(corner[1])})) * ${f(normal[1])};
    depth += (gFbm(p * 0.0016) - 0.5) * 420.0;
    return clamp(depth / ${f(fullDepth)}, 0.0, 1.0);
  }
`
