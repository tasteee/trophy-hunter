import { Color, Mesh } from 'three'
import type { Material, Object3D } from 'three'

/**
 * Per-instance appearance for library models. One GLB, many looks: a placed model saves only explicit zone overrides,
 * and the game reapplies them to cloned materials after loading. The source GLB and its cached materials are never touched.
 */
export type ZoneId = string
export type ZoneOverride = { color: string }
export type Appearance = { zones: Record<ZoneId, ZoneOverride> }

/** How an asset exposes a zone: the names of its GLB materials, and the zone it inherits paint from when not overridden. */
export type ZoneSpec = { materials: string[]; inherits?: ZoneId }
export type AssetZones = Record<ZoneId, ZoneSpec>

/** Zones by stable asset ID (the library metadata UUID). Names are material names in the GLB, never indices. */
export const assetZones: Record<string, AssetZones> = {
  // Compact Sedan. `hood` waits on an art update: the GLB paints body and hood with one `paint` material.
  // When the GLB gains a `paint_hood` material this zone starts working with no code change.
  '5eadcfd6-ed77-509a-b898-fcee3c70578a': {
    'body-paint': { materials: ['paint'] },
    hood: { materials: ['paint_hood'], inherits: 'body-paint' },
  },
}

const hexColor = /^#[0-9a-f]{6}$/i

/** Canonical colour format is upper-case `#RRGGBB`. Anything else is invalid. */
export function normalizeColor(value: unknown): string | null {
  return typeof value === 'string' && hexColor.test(value.trim()) ? value.trim().toUpperCase() : null
}

/** Keeps every valid override and drops the rest. Unknown zones are dropped when `zones` is given. */
export function normalizeAppearance(value: unknown, zones?: AssetZones): Appearance | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = (value as { zones?: unknown }).zones
  if (!raw || typeof raw !== 'object') return undefined
  const out: Appearance['zones'] = {}
  for (const [zone, override] of Object.entries(raw)) {
    if (zones && !(zone in zones)) continue
    const color = normalizeColor((override as { color?: unknown } | null)?.color)
    if (color) out[zone] = { color }
  }
  return Object.keys(out).length ? { zones: out } : undefined
}

/** Resetting a zone removes its override so it inherits again. */
export function resetZone(appearance: Appearance | undefined, zone: ZoneId): Appearance | undefined {
  if (!appearance) return undefined
  const { [zone]: _removed, ...rest } = appearance.zones
  return Object.keys(rest).length ? { zones: rest } : undefined
}

/** The colour a zone shows: its own override, else its inherited zone's, else null (authored default). */
export function effectiveColor(zones: AssetZones, appearance: Appearance | undefined, zone: ZoneId): string | null {
  for (let id: ZoneId | undefined = zone, hops = 0; id && hops < 8; id = zones[id]?.inherits, hops++) {
    const color = appearance?.zones[id]?.color
    if (color) return color
  }
  return null
}

export type ApplyReport = { applied: ZoneId[]; skipped: { zone: ZoneId; reason: string }[] }

type Tagged = Material & { userData: { sourceMaterial?: Material; ownedClone?: boolean } }

function slots(root: Object3D): { mesh: Mesh; index: number }[] {
  const found: { mesh: Mesh; index: number }[] = []
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    const list = Array.isArray(object.material) ? object.material : [object.material]
    list.forEach((_, index) => found.push({ mesh: object, index }))
  })
  return found
}

function setSlot(mesh: Mesh, index: number, material: Material) {
  if (Array.isArray(mesh.material)) mesh.material[index] = material
  else mesh.material = material
}

function getSlot(mesh: Mesh, index: number): Tagged {
  return (Array.isArray(mesh.material) ? mesh.material[index] : mesh.material) as Tagged
}

/**
 * Applies `appearance` to one placed instance. The instance is restored to its authored materials first, so calling this
 * again (or with undefined) is also how a reset works. Only materials of overridden zones are cloned, one clone per
 * source material per instance; every other material stays shared with the cached model. Only `color` changes, so
 * roughness, metalness and clearcoat stay as authored, and the colour replaces rather than multiplies.
 */
export function applyAppearance(root: Object3D, assetId: string, appearance: Appearance | undefined): ApplyReport {
  const report: ApplyReport = { applied: [], skipped: [] }
  const all = slots(root)

  for (const { mesh, index } of all) {
    const current = getSlot(mesh, index)
    const source = current.userData.sourceMaterial
    if (!source) continue
    setSlot(mesh, index, source)
    current.dispose()
  }

  const zones = assetZones[assetId]
  if (!appearance) return report
  if (!zones) {
    for (const zone of Object.keys(appearance.zones)) report.skipped.push({ zone, reason: 'asset has no customizable zones' })
    return report
  }
  for (const zone of Object.keys(appearance.zones)) {
    if (!(zone in zones)) report.skipped.push({ zone, reason: 'unknown zone' })
  }

  const clones = new Map<Material, Tagged>()
  for (const [zone, spec] of Object.entries(zones)) {
    const color = effectiveColor(zones, appearance, zone)
    if (!color) continue
    let hit = false
    for (const { mesh, index } of all) {
      const material = getSlot(mesh, index)
      if (!spec.materials.includes(material.name) || !('color' in material)) continue
      let clone = clones.get(material)
      if (!clone) {
        clone = material.clone() as Tagged
        clone.userData = { ...material.userData, sourceMaterial: material, ownedClone: true }
        clones.set(material, clone)
      }
      ;(clone as unknown as { color: Color }).color.set(color)
      setSlot(mesh, index, clone)
      hit = true
    }
    if (hit) report.applied.push(zone)
    else if (zone in appearance.zones) report.skipped.push({ zone, reason: `model has no material named ${spec.materials.join(', ')}; needs an art update` })
  }
  return report
}
