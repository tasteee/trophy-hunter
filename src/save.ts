const SAVE_KEY = 'reindeer-trophy-hunter:save'
const SAVE_VERSION = 1

export type GameSave = {
  version: typeof SAVE_VERSION
  memoryIds: string[]
}

export function loadSave(): GameSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    const save: unknown = raw ? JSON.parse(raw) : null
    if (
      save && typeof save === 'object' && 'version' in save && save.version === SAVE_VERSION &&
      'memoryIds' in save && Array.isArray(save.memoryIds) &&
      save.memoryIds.every((id): id is string => typeof id === 'string')
    ) {
      return { version: SAVE_VERSION, memoryIds: [...new Set(save.memoryIds)] }
    }
  } catch {
    // The game can run when storage is blocked or the save is unreadable.
  }
  return { version: SAVE_VERSION, memoryIds: [] }
}

export function writeSave(save: GameSave): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save))
    return true
  } catch {
    return false
  }
}
