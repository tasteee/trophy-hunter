import { audioBank } from './audio-bank'

export type PlayerStance = 'stand' | 'crouch' | 'prone'

export function createPlayerAudio() {
  let disposed = false

  return {
    unlock() {
      if (disposed) return
      audioBank.unlock()
    },

    playFootstep(stance: PlayerStance, sprinting: boolean) {
      if (disposed) return

      // Stance multipliers applied on top of AUDIO_MANIFEST['player.footstep'].volume.
      let baseScale = 0.85
      let variance = 0.35
      if (stance === 'prone') {
        baseScale = 0.35
        variance = 0.18
      } else if (stance === 'crouch') {
        baseScale = 0.52
        variance = 0.24
      } else if (sprinting) {
        baseScale = 1.15
        variance = 0.4
      }
      const volumeScale = baseScale + Math.random() * variance
      const playbackRate =
        (stance === 'prone' ? 0.88 : stance === 'crouch' ? 0.94 : sprinting ? 1.04 : 0.96) +
        Math.random() * 0.12

      audioBank.play('player.footstep', { volumeScale, playbackRate })
    },

    playJumpLand(fallSpeed = 4) {
      if (disposed) return
      const intensity = Math.max(0, Math.min(1, (fallSpeed - 1.5) / 10))
      const volume = 0.2 + intensity * 0.22 + Math.random() * 0.04
      audioBank.play('player.jumpLand', { volume })
    },

    dispose() {
      disposed = true
    },
  }
}
