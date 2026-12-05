import { audioBank } from './audio-bank'
import type { AudioCueId, Vec3Like } from './audio-manifest'

export type RacistSoundCategory =
  | 'alerted'
  | 'damaged'
  | 'defeated'
  | 'witnessed'
  | 'engaged'
  | 'engaging'
  | 'idle'

const CATEGORY_TO_CUE: Record<RacistSoundCategory, AudioCueId> = {
  alerted: 'racist.alerted',
  damaged: 'racist.damaged',
  defeated: 'racist.defeated',
  witnessed: 'racist.witnessed',
  engaged: 'racist.engaged',
  engaging: 'racist.engaging',
  idle: 'racist.idle',
}

export function createRacistAudio() {
  let disposed = false

  return {
    unlock() {
      if (disposed) return
      audioBank.unlock()
    },

    /**
     * Plays a random clip from `category`, optionally avoiding `excludeIndex`
     * (used to guarantee no racist repeats the same "engaging" or "idle" sound twice in a row).
     * Returns the chosen clip index, or -1 if unavailable.
     */
    play(
      category: RacistSoundCategory,
      distance: number,
      options?: { excludeIndex?: number; delaySeconds?: number; volumeScale?: number; position?: Vec3Like },
    ): number {
      if (disposed) return -1
      const { clipIndex } = audioBank.play(CATEGORY_TO_CUE[category], {
        distance,
        position: options?.position,
        excludeIndex: options?.excludeIndex,
        delaySeconds: options?.delaySeconds,
        volumeScale: options?.volumeScale,
      })
      return clipIndex
    },

    dispose() {
      disposed = true
    },
  }
}
