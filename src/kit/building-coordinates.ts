// GENERATED COPY of christmas-0/src/building-coordinates.ts. Edit the original and run tools/sync-kit.ts.
export type BuildingTicks = readonly [x: number, y: number, z: number];
type WorldMeters = [x: number, y: number, z: number];

const METERS_PER_TICK = 0.00635;

export function buildingTicksToWorldMeters([x, y, z]: BuildingTicks): WorldMeters {
  if (![x, y, z].every(Number.isSafeInteger)) {
    throw new RangeError('Building coordinates must be integer quarter-inch ticks.');
  }

  // Rotate −90° around X so +Z becomes +Y while preserving handedness.
  return [x * METERS_PER_TICK, z * METERS_PER_TICK, y === 0 ? 0 : -y * METERS_PER_TICK];
}
