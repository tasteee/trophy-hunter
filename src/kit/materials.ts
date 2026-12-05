// Procedural building textures drawn in code (no image files). Sixteen tileable patterns live in one array texture;
// a mesh picks one per face with the `aCell` attribute and tiles it with `aUv`, which is in tile units, so every
// pattern repeats at its real size in metres on a wall of any length.
//
// Each texel carries a colour (RGB) and a tint mask (A). Where the mask is 1 the face's vertex colour multiplies the
// texel (paint, siding colour, roof colour); where it is 0 the texel keeps its own colour (mortar between bricks).
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, type Material } from 'three'

export const Cell = {
  flat: 0, brick: 1, lap: 2, batten: 3, stucco: 4, stone: 5, stripe: 6, floral: 7,
  plaster: 8, wood: 9, carpet: 10, tile: 11, shingle: 12, metal: 13, clay: 14, membrane: 15,
} as const
export type CellId = (typeof Cell)[keyof typeof Cell]

/** Size in metres one repeat of each pattern covers (across, along). */
export const tileSize: Record<CellId, [number, number]> = {
  [Cell.flat]: [1, 1], [Cell.brick]: [0.9, 0.6], [Cell.lap]: [0.6, 0.6], [Cell.batten]: [0.6, 0.6], [Cell.stucco]: [1.2, 1.2],
  [Cell.stone]: [1.4, 1.1], [Cell.stripe]: [0.4, 0.8], [Cell.floral]: [0.5, 0.5], [Cell.plaster]: [1.2, 1.2],
  [Cell.wood]: [1.2, 0.6], [Cell.carpet]: [0.5, 0.5], [Cell.tile]: [0.6, 0.6], [Cell.shingle]: [0.9, 0.6],
  [Cell.metal]: [0.5, 1.0], [Cell.clay]: [0.6, 0.6], [Cell.membrane]: [1.0, 1.0],
}

const S = 256
const LAYERS = 16

type Ctx = CanvasRenderingContext2D
type Painter = (color: Ctx, mask: Ctx, rnd: () => number, height: Ctx) => void

function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const g = (v: number) => { const n = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${n},${n},${n})` }
const fillAll = (c: Ctx, style: string) => { c.fillStyle = style; c.fillRect(0, 0, S, S) }
/** Draws a rectangle that wraps around the tile edges so the pattern repeats without seams. */
function wrapRect(c: Ctx, x: number, y: number, w: number, h: number, style: string | CanvasGradient) {
  c.fillStyle = style
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    const xx = x + dx, yy = y + dy
    if (xx + w < 0 || yy + h < 0 || xx > S || yy > S) continue
    c.fillRect(xx, yy, w, h)
  }
}
/** Per-pixel grain, wrapped so it tiles (applied to the colour layer only). */
function grain(c: Ctx, rnd: () => number, amount: number) {
  const img = c.getImageData(0, 0, S, S)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 2 * amount * 255
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + n))
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + n))
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + n))
  }
  c.putImageData(img, 0, 0)
}
/** Soft low-frequency blotches so large flat areas do not look printed. */
function blotches(c: Ctx, rnd: () => number, count: number, amount: number) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * S, y = rnd() * S, r = 14 + rnd() * 40
    const v = rnd() < 0.5 ? 0 : 255
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      const grad = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
      grad.addColorStop(0, `rgba(${v},${v},${v},${amount})`)
      grad.addColorStop(1, `rgba(${v},${v},${v},0)`)
      c.fillStyle = grad
      c.fillRect(x + dx - r, y + dy - r, r * 2, r * 2)
    }
  }
}

// Each painter also draws a height map (white raised, black recessed) with the same random layout as the colour,
// so mortar, laps, seams and grout sink in where they are drawn. See `patternDepth` for how deep each one goes.
const paint: Record<number, Painter> = {
  [Cell.flat]: (c, m, _rnd, h) => { fillAll(c, '#fff'); fillAll(m, '#fff'); fillAll(h, '#fff') },

  // Running-bond brick: 4 bricks across 0.9 m, 8 courses in 0.6 m. The mortar keeps its own cream colour.
  [Cell.brick]: (c, m, rnd, h) => {
    fillAll(c, 'rgb(214,208,194)'); fillAll(m, '#000'); fillAll(h, g(0.05))
    const bw = S / 4, bh = S / 8, gap = 4
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 4; col++) {
        const x = col * bw + (row % 2 ? bw / 2 : 0) + gap / 2, y = row * bh + gap / 2
        const v = 0.74 + rnd() * 0.26
        wrapRect(c, x, y, bw - gap, bh - gap, g(v))
        wrapRect(c, x, y + bh - gap - 2, bw - gap, 2, g(v * 0.82))
        wrapRect(m, x, y, bw - gap, bh - gap, '#fff')
        wrapRect(h, x, y, bw - gap, bh - gap, g(0.88 + rnd() * 0.12))
      }
    }
    grain(c, rnd, 0.05)
  },

  // Horizontal lap siding: four boards of 0.15 m, each lit at the top with a shadow line under the lap.
  [Cell.lap]: (c, m, rnd, h) => {
    fillAll(m, '#fff')
    const bh = S / 4
    for (let i = 0; i < 4; i++) {
      const grad = c.createLinearGradient(0, i * bh, 0, (i + 1) * bh)
      grad.addColorStop(0, g(1)); grad.addColorStop(0.8, g(0.9)); grad.addColorStop(1, g(0.55))
      c.fillStyle = grad
      c.fillRect(0, i * bh, S, bh)
      c.fillStyle = g(0.45)
      c.fillRect(0, i * bh + bh - 3, S, 3)
      for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.04})`; c.fillRect(0, i * bh + 4 + rnd() * (bh - 12), S, 1) }
      // Each board is a wedge: thin where it tucks under the board above, thick at its lapped lower edge.
      const wedge = h.createLinearGradient(0, i * bh, 0, (i + 1) * bh)
      wedge.addColorStop(0, g(0.1)); wedge.addColorStop(0.97, g(1)); wedge.addColorStop(1, g(0.9))
      h.fillStyle = wedge
      h.fillRect(0, i * bh, S, bh)
    }
    grain(c, rnd, 0.03)
  },

  // Board and batten: three wide boards with a narrow batten over each joint.
  [Cell.batten]: (c, m, rnd, h) => {
    fillAll(m, '#fff'); fillAll(c, g(0.93)); fillAll(h, g(0.3))
    const bw = S / 3
    for (let i = 0; i < 3; i++) {
      const x = i * bw
      for (let k = 0; k < 8; k++) { c.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.05})`; c.fillRect(x + 6 + rnd() * (bw - 12), 0, 1, S) }
      wrapRect(c, x - 7, 0, 14, S, g(1))
      wrapRect(c, x - 8, 0, 2, S, g(0.5))
      wrapRect(c, x + 6, 0, 2, S, g(0.55))
      wrapRect(h, x - 8, 0, 16, S, g(1))
    }
    grain(c, rnd, 0.03)
  },

  [Cell.stucco]: (c, m, rnd, h) => {
    fillAll(c, g(0.92)); fillAll(m, '#fff'); blotches(c, rnd, 60, 0.07); grain(c, rnd, 0.07)
    fillAll(h, g(0.5)); blotches(h, rnd, 140, 0.25); grain(h, rnd, 0.18)
  },

  // Rubble stone in rough courses, mortar left dark.
  [Cell.stone]: (c, m, rnd, h) => {
    fillAll(c, 'rgb(120,116,108)'); fillAll(m, '#000'); fillAll(h, g(0))
    let y = 0
    while (y < S) {
      const rh = Math.min(S - y, 34 + Math.floor(rnd() * 30))
      let x = -rnd() * 40
      const row: [number, number][] = []
      while (x < S) { const w = 36 + rnd() * 52; row.push([x, w]); x += w }
      for (const [sx, w] of row) {
        const v = 0.62 + rnd() * 0.34
        wrapRect(c, sx + 2, y + 2, w - 4, rh - 4, g(v))
        wrapRect(c, sx + 2, y + rh - 6, w - 4, 3, g(v * 0.75))
        wrapRect(m, sx + 2, y + 2, w - 4, rh - 4, '#fff')
        // Stones bulge: a lower rim and a higher, uneven face.
        const top = 0.75 + rnd() * 0.25
        wrapRect(h, sx + 2, y + 2, w - 4, rh - 4, g(top * 0.7))
        wrapRect(h, sx + 6, y + 6, w - 12, rh - 12, g(top))
      }
      y += rh
    }
    grain(c, rnd, 0.06)
  },

  // Striped wallpaper: a wide band, a pin line, and a faint weave.
  [Cell.stripe]: (c, m, rnd, h) => {
    fillAll(m, '#fff'); fillAll(c, g(1)); fillAll(h, '#fff')
    const p = S / 2
    for (let i = 0; i < 2; i++) {
      wrapRect(c, i * p + p * 0.12, 0, p * 0.3, S, g(0.8))
      wrapRect(c, i * p + p * 0.5, 0, 3, S, g(0.72))
    }
    for (let y = 0; y < S; y += 4) { c.fillStyle = 'rgba(0,0,0,0.035)'; c.fillRect(0, y, S, 1) }
    grain(c, rnd, 0.02)
  },

  // Damask-like floral wallpaper: a diamond lattice with a small blossom at every crossing.
  [Cell.floral]: (c, m, rnd, h) => {
    fillAll(m, '#fff'); fillAll(c, g(0.97)); fillAll(h, '#fff')
    c.strokeStyle = g(0.84); c.lineWidth = 3
    const n = 2, step = S / n
    c.beginPath()
    for (let i = -n; i <= n * 2; i++) {
      c.moveTo(i * step, 0); c.lineTo(i * step + S, S)
      c.moveTo(i * step, S); c.lineTo(i * step + S, 0)
    }
    c.stroke()
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const cx = i * step + step / 2, cy = j * step + step / 2
      c.fillStyle = g(0.74)
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3
        c.beginPath(); c.arc(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11, 7, 0, Math.PI * 2); c.fill()
      }
      c.fillStyle = g(0.55); c.beginPath(); c.arc(cx, cy, 5, 0, Math.PI * 2); c.fill()
    }
    grain(c, rnd, 0.02)
  },

  [Cell.plaster]: (c, m, rnd, h) => { fillAll(c, g(0.97)); fillAll(m, '#fff'); blotches(c, rnd, 24, 0.018); grain(c, rnd, 0.02); fillAll(h, '#fff') },

  // Floor boards: five rows of 0.12 m planks, each row split into two 0.6 m lengths at staggered joints.
  [Cell.wood]: (c, m, rnd, h) => {
    fillAll(m, '#fff'); fillAll(c, g(0.4)); fillAll(h, g(0.2))
    const rows = 5, rh = S / rows
    for (let r = 0; r < rows; r++) {
      const joint = rnd() * S
      for (const [x, w] of [[joint, S / 2], [joint + S / 2, S / 2]] as const) {
        const v = 0.7 + rnd() * 0.3
        wrapRect(c, x + 1, r * rh + 1, w - 2, rh - 2, g(v))
        wrapRect(h, x + 1, r * rh + 1, w - 2, rh - 2, '#fff')
        for (let k = 0; k < 7; k++) {
          wrapRect(c, x + rnd() * w, r * rh + 3 + rnd() * (rh - 6), 20 + rnd() * 60, 1, `rgba(0,0,0,${0.05 + rnd() * 0.07})`)
        }
      }
    }
    grain(c, rnd, 0.03)
  },

  [Cell.carpet]: (c, m, rnd, h) => { fillAll(c, g(0.9)); fillAll(m, '#fff'); grain(c, rnd, 0.1); blotches(c, rnd, 30, 0.04); fillAll(h, '#fff') },

  // Ceramic tile: a 4 by 4 grid (0.15 m tiles), lighter grout line, alternating tone.
  [Cell.tile]: (c, m, rnd, h) => {
    fillAll(c, 'rgb(205,205,200)'); fillAll(m, '#000'); fillAll(h, g(0.1))
    const n = 4, s = S / n
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = ((i + j) % 2 ? 0.9 : 0.98) - rnd() * 0.03
      c.fillStyle = g(v); c.fillRect(i * s + 3, j * s + 3, s - 6, s - 6)
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(i * s + 3, j * s + 3, s - 6, 3)
      m.fillStyle = '#fff'; m.fillRect(i * s + 3, j * s + 3, s - 6, s - 6)
      h.fillStyle = '#fff'; h.fillRect(i * s + 3, j * s + 3, s - 6, s - 6)
    }
    grain(c, rnd, 0.015)
  },

  // Asphalt shingles: courses of 0.15 m with three tabs each, offset every other course.
  [Cell.shingle]: (c, m, rnd, h) => {
    fillAll(m, '#fff'); fillAll(c, g(0.5)); fillAll(h, g(0.1))
    const rows = 4, rh = S / rows, tabs = 3, tw = S / tabs
    for (let r = 0; r < rows; r++) {
      for (let t = -1; t < tabs; t++) {
        const x = t * tw + (r % 2 ? tw / 2 : 0)
        const v = 0.72 + rnd() * 0.26
        const grad = c.createLinearGradient(0, r * rh, 0, (r + 1) * rh)
        grad.addColorStop(0, g(v * 1.05)); grad.addColorStop(1, g(v * 0.7))
        wrapRect(c, x + 2, r * rh, tw - 3, rh - 1, grad)
        wrapRect(c, x, r * rh, 2, rh, g(0.3))
        // Each tab thickens toward its exposed butt edge.
        const wedge = h.createLinearGradient(0, r * rh, 0, (r + 1) * rh)
        wedge.addColorStop(0, g(0.25)); wedge.addColorStop(0.95, g(1))
        wrapRect(h, x + 2, r * rh, tw - 3, rh - 1, wedge)
      }
      wrapRect(c, 0, r * rh + rh - 3, S, 3, 'rgba(0,0,0,0.5)')
    }
    grain(c, rnd, 0.09)
  },

  // Standing-seam metal roof: four 0.125 m ribs with a lit edge and a shadow edge.
  [Cell.metal]: (c, m, rnd, h) => {
    fillAll(m, '#fff'); fillAll(h, g(0.15))
    const n = 2, pw = S / n
    for (let i = 0; i < n; i++) {
      const grad = c.createLinearGradient(i * pw, 0, (i + 1) * pw, 0)
      grad.addColorStop(0, g(1)); grad.addColorStop(0.1, g(0.78)); grad.addColorStop(0.5, g(0.92)); grad.addColorStop(0.9, g(0.8)); grad.addColorStop(1, g(0.55))
      c.fillStyle = grad
      c.fillRect(i * pw, 0, pw, S)
      wrapRect(h, i * pw - 6, 0, 12, S, g(1))
    }
    grain(c, rnd, 0.025)
  },

  // Barrel clay tile: rows of overlapping half-round tiles.
  [Cell.clay]: (c, m, rnd, h) => {
    fillAll(m, '#fff'); fillAll(c, g(0.4)); fillAll(h, g(0))
    const rows = 4, rh = S / rows, cols = 4, cw = S / cols
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cw + (r % 2 ? cw / 2 : 0)
        const v = 0.8 + rnd() * 0.2
        for (const dx of [-S, 0]) {
          const grad = c.createLinearGradient(x + dx, 0, x + dx + cw, 0)
          grad.addColorStop(0, g(v * 0.6)); grad.addColorStop(0.35, g(v * 1.05)); grad.addColorStop(1, g(v * 0.65))
          c.fillStyle = grad
          c.fillRect(x + dx, r * rh, cw, rh + 8)
          // Half-round barrel across the tile.
          const barrel = h.createLinearGradient(x + dx, 0, x + dx + cw, 0)
          for (let k = 0; k <= 8; k++) barrel.addColorStop(k / 8, g(0.15 + 0.85 * Math.sin((Math.PI * k) / 8)))
          h.fillStyle = barrel
          h.fillRect(x + dx, r * rh, cw, rh + 8)
        }
      }
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, r * rh + rh - 2, S, 3)
    }
    grain(c, rnd, 0.05)
  },

  [Cell.membrane]: (c, m, rnd, h) => { fillAll(m, '#fff'); fillAll(c, g(0.8)); blotches(c, rnd, 50, 0.08); grain(c, rnd, 0.12); fillAll(h, '#fff') },
}

/** How deep each pattern's relief is, in metres (0 keeps it flat). */
const patternDepth: Record<CellId, number> = {
  [Cell.flat]: 0, [Cell.brick]: 0.012, [Cell.lap]: 0.02, [Cell.batten]: 0.02, [Cell.stucco]: 0.004,
  [Cell.stone]: 0.035, [Cell.stripe]: 0, [Cell.floral]: 0, [Cell.plaster]: 0, [Cell.wood]: 0.003, [Cell.carpet]: 0,
  [Cell.tile]: 0.004, [Cell.shingle]: 0.014, [Cell.metal]: 0.025, [Cell.clay]: 0.045, [Cell.membrane]: 0,
}

let atlas: DataArrayTexture | null = null
let heights: DataArrayTexture | null = null

/** Builds (once) the pattern array texture, and the matching height array. Needs a browser canvas. */
export function buildingAtlas(): DataArrayTexture {
  if (atlas) return atlas
  const data = new Uint8Array(S * S * 4 * LAYERS)
  const relief = new Uint8Array(S * S * LAYERS)
  const make = (size = S) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    return canvas.getContext('2d', { willReadFrequently: true })!
  }
  const color = make(), mask = make(), height = make()
  // Heights are softened so slopes have a few texels to light; tiling 3 by 3 first keeps the blur seamless.
  const tiled = make(S * 3), blurred = make(S * 3)
  blurred.filter = 'blur(1.6px)'
  for (let layer = 0; layer < LAYERS; layer++) {
    ;(paint[layer] ?? paint[Cell.flat])(color, mask, rng(0x9e3779b9 + layer * 7919), height)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) tiled.drawImage(height.canvas, i * S, j * S)
    blurred.clearRect(0, 0, S * 3, S * 3)
    blurred.drawImage(tiled.canvas, 0, 0)
    const h = blurred.getImageData(S, S, S, S).data
    const a = color.getImageData(0, 0, S, S).data, b = mask.getImageData(0, 0, S, S).data
    const base = layer * S * S * 4
    for (let i = 0; i < S * S; i++) {
      data[base + i * 4] = a[i * 4]; data[base + i * 4 + 1] = a[i * 4 + 1]; data[base + i * 4 + 2] = a[i * 4 + 2]
      data[base + i * 4 + 3] = b[i * 4]
      relief[layer * S * S + i] = h[i * 4]
    }
  }
  const configure = (texture: DataArrayTexture) => {
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 8
    texture.needsUpdate = true
    return texture
  }
  atlas = configure(new DataArrayTexture(data, S, S, LAYERS))
  heights = new DataArrayTexture(relief, S, S, LAYERS)
  heights.format = RedFormat
  configure(heights)
  return atlas
}

// Relief: parallax occlusion steps through the height map along the view ray so recesses look sunk in, then the
// normal is tilted by the height slope so edges catch light, and grooves are darkened a little. The tangent frame
// comes from screen-space derivatives, so meshes need nothing beyond `aUv`. Fades out where a texel is smaller than
// a pixel, where it would only shimmer.
const reliefGlsl = /* glsl */ `
  uniform sampler2DArray patternHeight;
  uniform float patternDepth[16];
  float patternReliefOn = 0.0;
  vec3 patternSlope = vec3(0.0);
`

const reliefFragment = /* glsl */ `
#ifdef USE_COLOR
  float patternLayer = floor(vPatternCell + 0.5);
  vec2 patternUv = vPatternUv;
  vec2 duvx = dFdx(vPatternUv);
  vec2 duvy = dFdy(vPatternUv);
  float reliefDepth = patternDepth[int(patternLayer)];
  float reliefHeight = 1.0;
  if (reliefDepth > 0.0) {
    vec3 p = -vViewPosition;
    vec3 dpx = dFdx(p);
    vec3 dpy = dFdy(p);
    vec3 n = normalize(cross(dpx, dpy));
    vec3 v = normalize(vViewPosition);
    if (dot(n, v) < 0.0) n = -n;
    vec3 perpY = cross(dpy, n);
    vec3 perpX = cross(n, dpx);
    float det = dot(dpx, perpY);
    // Gradients of u and v over the surface, in pattern units per metre.
    vec3 gradU = (perpY * duvx.x + perpX * duvy.x) / det;
    vec3 gradV = (perpY * duvx.y + perpX * duvy.y) / det;
    // Fade with distance: how many metres one pixel covers.
    float footprint = max(length(dpx), length(dpy));
    float fade = 1.0 - smoothstep(0.006, 0.03, footprint);
    if (fade > 0.0) {
      float nv = max(dot(n, v), 0.2);
      vec2 shift = vec2(dot(gradU, v), dot(gradV, v)) / nv * reliefDepth * fade;
      const int steps = 12;
      float layerStep = 1.0 / float(steps);
      float depthAt = 0.0;
      vec2 uv = vPatternUv;
      float surface = 1.0 - textureGrad(patternHeight, vec3(uv, patternLayer), duvx, duvy).r;
      vec2 previousUv = uv;
      float previousGap = surface - depthAt;
      for (int i = 0; i < steps; i++) {
        if (depthAt >= surface) break;
        previousUv = uv;
        previousGap = surface - depthAt;
        depthAt += layerStep;
        uv = vPatternUv - shift * depthAt;
        surface = 1.0 - textureGrad(patternHeight, vec3(uv, patternLayer), duvx, duvy).r;
      }
      // Interpolate between the last two steps for a smooth hit.
      float afterGap = depthAt - surface;
      float t = previousGap / max(previousGap + afterGap, 1e-4);
      patternUv = mix(previousUv, uv, t);
      reliefHeight = textureGrad(patternHeight, vec3(patternUv, patternLayer), duvx, duvy).r;
      // Height slope as a surface gradient in view space (metres of height per metre along the wall).
      vec2 e = vec2(1.0 / 256.0, 0.0);
      float hx = textureGrad(patternHeight, vec3(patternUv + e.xy, patternLayer), duvx, duvy).r;
      float hy = textureGrad(patternHeight, vec3(patternUv + e.yx, patternLayer), duvx, duvy).r;
      vec2 dh = vec2(hx - reliefHeight, hy - reliefHeight) * 256.0 * reliefDepth;
      patternSlope = (dh.x * gradU + dh.y * gradV) * fade;
      patternReliefOn = 1.0;
      reliefHeight = mix(1.0, reliefHeight, fade);
    }
  }
  vec4 patternTexel = textureGrad(patternAtlas, vec3(patternUv, patternLayer), duvx, duvy);
  diffuseColor.rgb *= patternTexel.rgb * mix(vec3(1.0), vColor.rgb, patternTexel.a);
  // Grooves and mortar joints catch less light.
  diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.7, reliefHeight));
#endif
`

/** Makes a vertex-coloured material read the pattern chosen by each vertex's `aCell` and `aUv`. Meshes without those
 * attributes read pattern 0 (plain white), so they look exactly as before. */
export function useBuildingPatterns(material: Material) {
  const map = buildingAtlas()
  const depths = Array.from({ length: LAYERS }, (_, cell) => patternDepth[cell as CellId] ?? 0)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.patternAtlas = { value: map }
    shader.uniforms.patternHeight = { value: heights }
    shader.uniforms.patternDepth = { value: depths }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aUv;\nattribute float aCell;\nvarying vec2 vPatternUv;\nvarying float vPatternCell;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPatternUv = aUv;\nvPatternCell = aCell;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2DArray patternAtlas;\nvarying vec2 vPatternUv;\nvarying float vPatternCell;\n${reliefGlsl}`)
      .replace('#include <color_fragment>', reliefFragment)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (patternReliefOn > 0.0) normal = normalize(normal - patternSlope);')
  }
  material.customProgramCacheKey = () => 'building-patterns-v2'
  material.needsUpdate = true
}
