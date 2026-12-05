export function readGamePalette() {
  const tokens = getComputedStyle(document.documentElement)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })!

  // Convert Zest's wide-gamut CSS colors to sRGB for the WebGL materials and the minimap.
  function color(token: string) {
    context.fillStyle = tokens.getPropertyValue(token)
    context.fillRect(0, 0, 1, 1)
    const channels = context.getImageData(0, 0, 1, 1).data.subarray(0, 3)
    return `#${Array.from(channels, (channel) => channel.toString(16).padStart(2, '0')).join('')}`
  }

  return {
    sky: color('--game-sky'),
    ground: color('--game-ground'),
    asphalt: color('--color-neutral-4'),
    building: color('--color-neutral-6'),
    landmark: color('--color-neutral-7'),
    metal: color('--color-neutral-6'),
    rubber: color('--surface-default'),
    motorcycle: color('--accent-secondary'),
    cassette: color('--accent-spark-4'),
    amber: color('--accent-spark-3'),
    waypoint: color('--accent-spark-5'),
    glow: color('--text-strong'),
    mapBackground: color('--surface-page'),
    mapBuilding: color('--surface-strong'),
    mapLocalRoad: color('--border-strong'),
    mapStreet: color('--text-secondary'),
    mapPlayer: color('--accent-spark-4'),
    mapLabel: color('--text-primary'),
    font: tokens.getPropertyValue('--font-sans').trim(),
  }
}

export type GamePalette = ReturnType<typeof readGamePalette>
