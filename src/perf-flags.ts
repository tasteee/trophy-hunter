/**
 * Switches for the render-cost measures, so each can be compared with the old behaviour in one session. All are on in
 * production; in development `window.__flags.lod = false` (and so on) turns one off at runtime.
 *  - lod: size-based LOD levels. Off: every model uses its lowest-detail file, as the game did before LODs.
 *  - smallShadows: props whose bounding radius is under `smallRadius` do not cast shadows.
 *  - shadowRange: an instanced model draws only the instances near enough to reach the shadow map into it.
 */
export const flags = {
  lod: true,
  smallShadows: true,
  shadowRange: true,
  /** With smallShadows: the bounding-sphere radius, in metres, under which a prop is too small to cast a useful shadow. */
  smallRadius: 0.7,
}

const listeners = new Set<() => void>()
export function onFlagsChange(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

if (import.meta.env.DEV) {
  ;(window as unknown as { __flags: typeof flags }).__flags = new Proxy(flags, {
    set(target, key, value) {
      Reflect.set(target, key, value)
      listeners.forEach((listener) => listener())
      return true
    },
  })
}
