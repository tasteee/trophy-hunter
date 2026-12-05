import { DataTexture, Group, Sprite, SpriteMaterial } from 'three'

export const tireSmokeLifetime = 2
const textureSize = 64

export function createTireSmoke() {
  const pixels = new Uint8Array(textureSize * textureSize * 4)
  for (let row = 0; row < textureSize; row++) {
    for (let column = 0; column < textureSize; column++) {
      const x = (column + 0.5) * 2 / textureSize - 1
      const y = (row + 0.5) * 2 / textureSize - 1
      const radius = Math.hypot(x, y)
      const variation = 0.88 + 0.12 * Math.sin(13 * x + 4 * y) * Math.cos(11 * y - 2 * x)
      const index = (row * textureSize + column) * 4
      pixels.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - radius) ** 1.65 * variation)], index)
    }
  }
  const texture = new DataTexture(pixels, textureSize, textureSize)
  texture.needsUpdate = true
  const root = new Group()
  const particles = Array.from({ length: 48 }, () => {
    const material = new SpriteMaterial({
      map: texture, color: 0xcac6bb, transparent: true, depthWrite: false, opacity: 0,
    })
    const sprite = new Sprite(material)
    sprite.visible = false
    root.add(sprite)
    return { sprite, material, age: 0, vx: 0, vz: 0 }
  })
  let cursor = 0

  return {
    root,
    emit(x: number, y: number, z: number, heading: number, strength: number) {
      const particle = particles[cursor]
      cursor = (cursor + 1) % particles.length
      particle.age = 0
      particle.vx = Math.sin(heading) * 0.55 + (Math.random() - 0.5) * 0.75
      particle.vz = Math.cos(heading) * 0.55 + (Math.random() - 0.5) * 0.75
      particle.sprite.position.set(x, y, z)
      particle.sprite.scale.setScalar(0.42)
      particle.sprite.visible = true
      particle.material.rotation = Math.random() * Math.PI * 2
      particle.material.opacity = strength
    },
    update(dt: number) {
      for (const particle of particles) {
        if (!particle.sprite.visible) continue
        const previous = particle.age
        particle.age = Math.min(tireSmokeLifetime, particle.age + dt)
        const fade = 1 - particle.age / tireSmokeLifetime
        particle.sprite.visible = fade > 0
        particle.material.opacity *= fade / (1 - previous / tireSmokeLifetime)
        particle.sprite.position.x += particle.vx * dt
        particle.sprite.position.y += (0.24 + 0.27 * fade) * dt
        particle.sprite.position.z += particle.vz * dt
        particle.sprite.scale.setScalar(0.42 + particle.age * 0.82)
      }
    },
    dispose() {
      for (const { material } of particles) material.dispose()
      texture.dispose()
    },
  }
}
