import type { Scene, WebGLRenderer } from 'three'

/**
 * Dev-only frame probe. Totals renderer.info.render.calls / triangles (shadow pass and post-fx included) per displayed
 * frame, plus frame time and CPU time spent inside renderer.render. Read it with `window.__perf.report(seconds)`.
 */
export function installPerfProbe(renderer: WebGLRenderer, scene: Scene) {
  if (!import.meta.env.DEV) return () => {}
  const info = renderer.info
  info.autoReset = false
  const render = renderer.render.bind(renderer)
  let cpuMs = 0
  let renders = 0
  /** Draw calls and triangles of each renderer.render call in the latest frame, in order. */
  let lastDetail: { name: string; calls: number; triangles: number }[] = []
  let detail: typeof lastDetail = []
  renderer.render = (scene, camera) => {
    const start = performance.now()
    const calls = info.render.calls, triangles = info.render.triangles
    render(scene, camera)
    cpuMs += performance.now() - start
    renders++
    detail.push({ name: scene.name || scene.type, calls: info.render.calls - calls, triangles: info.render.triangles - triangles })
  }
  type Frame = { dt: number; calls: number; triangles: number; cpu: number; renders: number }
  let frames: Frame[] = []
  let last = performance.now()
  let raf = 0
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick)
    // Skip ticks in which nothing rendered; they carry no information about a frame.
    if (info.render.calls > 0) {
      frames.push({ dt: now - last, calls: info.render.calls, triangles: info.render.triangles, cpu: cpuMs, renders })
      if (frames.length > 2000) frames.shift()
    }
    if (detail.length) lastDetail = detail
    detail = []
    last = now
    info.reset()
    cpuMs = 0
    renders = 0
  }
  raf = requestAnimationFrame(tick)
  const median = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
  const percentile = (values: number[], p: number) => values.slice().sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] ?? 0
  const api = {
    frames: () => frames,
    detail: () => lastDetail,
    scene,
    renderer,
    clear: () => { frames = [] },
    /** Collect for `seconds`, then resolve with medians. */
    report: (seconds = 4) => new Promise((resolve) => {
      frames = []
      setTimeout(() => {
        const dt = frames.map((f) => f.dt)
        resolve({
          frames: frames.length,
          calls: median(frames.map((f) => f.calls)),
          trianglesK: Math.round(median(frames.map((f) => f.triangles)) / 100) / 10,
          renders: median(frames.map((f) => f.renders)),
          frameMsMedian: Math.round(median(dt) * 10) / 10,
          frameMsP95: Math.round(percentile(dt, 0.95) * 10) / 10,
          cpuRenderMsMedian: Math.round(median(frames.map((f) => f.cpu)) * 100) / 100,
          geometries: info.memory.geometries,
          textures: info.memory.textures,
          programs: info.programs?.length ?? 0,
        })
      }, seconds * 1000)
    }),
  }
  ;(window as unknown as { __perf: typeof api }).__perf = api
  return () => {
    cancelAnimationFrame(raf)
    renderer.render = render
    info.autoReset = true
  }
}
